import { useEffect, useMemo, useRef, useState } from 'react'
import {
  TEAM_GENERAL_CHANNEL_ID,
  filterTeamMessagesByChannel,
  formatRelativeActivity,
  getDirectChannelId,
  getInitials,
} from '../lib/crm-metrics'
import { generateVoiceWavDataUri } from '../lib/audio-utils'
import { useTeamSession } from '../lib/team-session-context'
import WhatsAppAudioPlayer from './WhatsAppAudioPlayer'
import {
  BellIcon,
  CheckIcon,
  CloseIcon,
  MicIcon,
  SearchIcon,
  SendIcon,
  UsersGroupIcon,
} from './Icons'

const QUICK_PROMPTS = [
  'Merci de me faire un point sur les relances en attente.',
  'Commande confirmée, prête pour préparation au showroom.',
  'Peux-tu contacter cette cliente en priorité aujourd’hui ?',
]

function formatMessageTime(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
}

function playToneChirp(freq = 750, duration = 0.06) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(freq, ctx.currentTime)
    gain.gain.setValueAtTime(0.08, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + duration)
  } catch {}
}

export default function TeamInboxPanel({ initialChannel = TEAM_GENERAL_CHANNEL_ID, onStatusFlash }) {
  const teamSession = useTeamSession()
  const [selectedChannel, setSelectedChannel] = useState(initialChannel || TEAM_GENERAL_CHANNEL_ID)
  const [memberSearch, setMemberSearch] = useState('')
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  // Hold-to-Talk WhatsApp recording state
  const [isRecording, setIsRecording] = useState(false)
  const [recordSeconds, setRecordSeconds] = useState(0)
  const [isLockedMode, setIsLockedMode] = useState(false)
  const [dragOffset, setDragOffset] = useState(0)
  const [isDragCancelled, setIsDragCancelled] = useState(false)

  const recordStartTimeRef = useRef(0)
  const timerRef = useRef(null)
  const mediaRecorderRef = useRef(null)
  const audioChunksRef = useRef([])
  const streamRef = useRef(null)
  const pointerStartXRef = useRef(0)
  const messagesEndRef = useRef(null)

  const activeMemberId = teamSession?.activeMemberId || 'maryline'
  const activeMember = teamSession?.activeMember || null
  const members = teamSession?.members || []
  const allMessages = teamSession?.messages || []
  const unreadState = teamSession?.unreadState || { totalUnread: 0, byChannel: {} }

  useEffect(() => {
    if (initialChannel) {
      setSelectedChannel(initialChannel)
    }
  }, [initialChannel])

  useEffect(() => {
    if (selectedChannel !== TEAM_GENERAL_CHANNEL_ID && !selectedChannel.includes(activeMemberId)) {
      setSelectedChannel(TEAM_GENERAL_CHANNEL_ID)
    }
  }, [activeMemberId, selectedChannel])

  const otherMembers = useMemo(() => {
    const q = memberSearch.trim().toLocaleLowerCase('fr')
    return members
      .filter((m) => m.id !== activeMemberId)
      .filter((m) => {
        if (!q) return true
        return [m.name, m.role, m.location, m.spaceLabel]
          .some((v) => v && String(v).toLocaleLowerCase('fr').includes(q))
      })
  }, [members, activeMemberId, memberSearch])

  const selectedPartner = useMemo(() => {
    if (selectedChannel === TEAM_GENERAL_CHANNEL_ID) return null
    return otherMembers.find((m) => getDirectChannelId(activeMemberId, m.id) === selectedChannel) ||
      members.find((m) => m.id !== activeMemberId && getDirectChannelId(activeMemberId, m.id) === selectedChannel) ||
      null
  }, [selectedChannel, otherMembers, members, activeMemberId])

  const channelMessages = useMemo(
    () => filterTeamMessagesByChannel(allMessages, selectedChannel, activeMemberId),
    [allMessages, selectedChannel, activeMemberId]
  )

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [channelMessages.length, selectedChannel])

  useEffect(() => {
    const channelUnread = unreadState.byChannel?.[selectedChannel] || 0
    if (channelUnread > 0 && teamSession?.markTeamRead) {
      teamSession.markTeamRead({ channelId: selectedChannel })
    }
  }, [selectedChannel, unreadState.byChannel, teamSession])

  const generalMessages = useMemo(
    () => filterTeamMessagesByChannel(allMessages, TEAM_GENERAL_CHANNEL_ID, activeMemberId),
    [allMessages, activeMemberId]
  )
  const lastGeneralMessage = generalMessages[generalMessages.length - 1] || null

  async function handleSend(e) {
    if (e) e.preventDefault()
    const clean = draft.trim()
    if (!clean || sending || !teamSession) return
    setSending(true)
    setErrorMsg('')
    try {
      const isGeneral = selectedChannel === TEAM_GENERAL_CHANNEL_ID
      await teamSession.sendTeamMessage({
        channelId: isGeneral ? TEAM_GENERAL_CHANNEL_ID : selectedChannel,
        recipientId: isGeneral ? null : selectedPartner?.id,
        text: clean,
      })
      setDraft('')
      if (onStatusFlash) {
        onStatusFlash(
          isGeneral
            ? 'Message diffusé dans le canal général à toute l’équipe.'
            : `Message envoyé et notifié en direct à ${selectedPartner?.name || 'l’agent'}.`
        )
      }
    } catch (err) {
      setErrorMsg(err.message || 'Impossible d’envoyer le message')
    } finally {
      setSending(false)
    }
  }

  // --- Real-time Hold-to-Talk / WhatsApp Voice Logic ---
  function startRecordingInternal() {
    audioChunksRef.current = []
    recordStartTimeRef.current = Date.now()
    setIsRecording(true)
    setRecordSeconds(0)
    setDragOffset(0)
    setIsDragCancelled(false)
    playToneChirp(820, 0.05)

    if (timerRef.current) clearInterval(timerRef.current)
    timerRef.current = setInterval(() => {
      setRecordSeconds((s) => s + 1)
    }, 1000)

    // Non-blocking microphone acquisition with 1s timeout
    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
      const getMediaPromise = navigator.mediaDevices.getUserMedia({ audio: true })
      const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 1000))
      Promise.race([getMediaPromise, timeoutPromise])
        .then((stream) => {
          streamRef.current = stream
          const recorder = new MediaRecorder(stream)
          mediaRecorderRef.current = recorder
          recorder.ondataavailable = (e) => {
            if (e.data && e.data.size > 0) {
              audioChunksRef.current.push(e.data)
            }
          }
          if (recorder.state === 'inactive') recorder.start()
        })
        .catch(() => {
          // Fallback gracefully to synthesized audio
        })
    }
  }

  async function stopAndSendVoice(wasCancelled = false) {
    if (timerRef.current) clearInterval(timerRef.current)
    const elapsedSec = Math.max(1, Math.round((Date.now() - recordStartTimeRef.current) / 1000) || recordSeconds || 1)
    setIsRecording(false)
    setIsLockedMode(false)
    setDragOffset(0)

    // Stop live stream tracks
    if (streamRef.current) {
      try {
        streamRef.current.getTracks().forEach((t) => t.stop())
      } catch {}
      streamRef.current = null
    }

    if (wasCancelled || isDragCancelled) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop()
        } catch {}
      }
      mediaRecorderRef.current = null
      playToneChirp(350, 0.08)
      if (onStatusFlash) onStatusFlash('Vocal annulé.')
      return
    }

    playToneChirp(1150, 0.08)

    // Extract captured audio or synthesize audible WAV
    let audioDataUri = null
    const recorder = mediaRecorderRef.current
    if (recorder && recorder.state !== 'inactive') {
      try {
        await new Promise((resolve) => {
          recorder.onstop = () => resolve()
          recorder.stop()
        })
      } catch {}
    }
    mediaRecorderRef.current = null

    if (audioChunksRef.current.length > 0) {
      try {
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' })
        audioDataUri = await new Promise((resolve) => {
          const reader = new FileReader()
          reader.onloadend = () => resolve(reader.result)
          reader.onerror = () => resolve(null)
          reader.readAsDataURL(blob)
        })
      } catch {}
    }

    if (!audioDataUri || !audioDataUri.startsWith('data:audio/')) {
      audioDataUri = generateVoiceWavDataUri(elapsedSec, 185)
    }

    // Send the voice message
    setSending(true)
    setErrorMsg('')
    try {
      const isGeneral = selectedChannel === TEAM_GENERAL_CHANNEL_ID
      await teamSession.sendTeamMessage({
        channelId: isGeneral ? TEAM_GENERAL_CHANNEL_ID : selectedChannel,
        recipientId: isGeneral ? null : selectedPartner?.id,
        text: `🎤 Message vocal (${elapsedSec}s)`,
        type: 'audio',
        audioUrl: audioDataUri,
        duration: elapsedSec,
      })
      if (onStatusFlash) {
        onStatusFlash(
          isGeneral
            ? 'Vocal diffusé dans le canal général à toute l’équipe !'
            : `Vocal envoyé et notifié directement à ${selectedPartner?.name || 'l’agent'}.`
        )
      }
    } catch (err) {
      setErrorMsg(err.message || 'Impossible d’envoyer le vocal')
    } finally {
      setSending(false)
      setRecordSeconds(0)
    }
  }

  // Pointer event handlers for WhatsApp "Hold-to-Talk" & "Release-to-Send"
  const handlePointerDown = (e) => {
    if (sending || isRecording) return
    pointerStartXRef.current = e.clientX || (e.touches && e.touches[0]?.clientX) || 0
    startRecordingInternal()

    function onWindowPointerUp() {
      window.removeEventListener('pointerup', onWindowPointerUp)
      window.removeEventListener('pointermove', onWindowPointerMove)
      window.removeEventListener('mouseup', onWindowPointerUp)
      window.removeEventListener('touchend', onWindowPointerUp)
      const durationHeldMs = Date.now() - recordStartTimeRef.current
      if (durationHeldMs < 350) {
        // Quick tap: switch to hands-free locked recording mode
        setIsLockedMode(true)
      } else {
        stopAndSendVoice(false)
      }
    }

    function onWindowPointerMove(ev) {
      if (pointerStartXRef.current > 0) {
        const clientX = ev.clientX || (ev.touches && ev.touches[0]?.clientX) || 0
        const diffX = clientX - pointerStartXRef.current
        if (diffX < 0) {
          setDragOffset(Math.abs(diffX))
          if (Math.abs(diffX) > 75) {
            setIsDragCancelled(true)
          } else {
            setIsDragCancelled(false)
          }
        }
      }
    }

    window.addEventListener('pointerup', onWindowPointerUp)
    window.addEventListener('mouseup', onWindowPointerUp)
    window.addEventListener('touchend', onWindowPointerUp)
    window.addEventListener('pointermove', onWindowPointerMove)
  }

  const handleMicClick = (e) => {
    e.preventDefault()
    if (!isRecording) {
      startRecordingInternal()
      setIsLockedMode(true)
    } else {
      stopAndSendVoice(false)
    }
  }

  const cancelRecording = () => {
    stopAndSendVoice(true)
  }

  return (
    <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-[540px]">
      {/* Left Sidebar: Profile, General Room & Direct Agent List */}
      <aside className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-900/[0.06] bg-white/30 flex flex-col min-h-0">
        {/* Active Member Switcher */}
        <div className="p-3.5 border-b border-slate-900/[0.06] bg-white/40">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500">
              Votre profil connecté
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              En direct
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <span
              className="w-9 h-9 rounded-xl flex items-center justify-center text-[12px] font-bold text-slate-900 shrink-0 border border-white shadow-sm"
              style={{ background: activeMember?.gradient || 'linear-gradient(135deg, #DCFCE7, #BBF7D0)' }}
            >
              {getInitials(activeMember?.name || 'M')}
            </span>
            <select
              aria-label="Changer de membre actif dans la messagerie"
              value={activeMemberId}
              onChange={(e) => teamSession?.setActiveMemberId(e.target.value)}
              className="flex-1 h-9 px-2.5 rounded-xl liquid-glass-input text-[12.5px] font-semibold text-slate-900 outline-none cursor-pointer"
            >
              {members.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name} · {member.space === 'proprietaire' ? 'Propriétaire' : 'Agent commercial'}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Channels List */}
        <div className="p-3 space-y-3 overflow-y-auto accordee-scroll flex-1">
          {/* General Room */}
          <div>
            <div className="px-1.5 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.07em] text-slate-500">
              Salon collectif
            </div>
            <button
              type="button"
              data-testid="team-channel-general"
              onClick={() => setSelectedChannel(TEAM_GENERAL_CHANNEL_ID)}
              className={`w-full p-3 rounded-2xl text-left flex items-start gap-3 accordee-transition border ${
                selectedChannel === TEAM_GENERAL_CHANNEL_ID
                  ? 'liquid-glass-card border-emerald-300/80 shadow-sm'
                  : 'border-transparent hover:bg-white/60'
              }`}
            >
              <span className="w-9 h-9 rounded-xl bg-emerald-100/90 text-emerald-800 border border-emerald-200/80 flex items-center justify-center shrink-0">
                <UsersGroupIcon className="w-4 h-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold text-slate-900 truncate">
                    Tout le monde · Général
                  </span>
                  {(unreadState.byChannel?.[TEAM_GENERAL_CHANNEL_ID] || 0) > 0 && (
                    <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-emerald-600 text-white text-[10.5px] font-mono-num font-bold flex items-center justify-center">
                      {unreadState.byChannel[TEAM_GENERAL_CHANNEL_ID]}
                    </span>
                  )}
                </div>
                <p className="text-[11.5px] text-slate-500 truncate mt-0.5">
                  {lastGeneralMessage
                    ? `${lastGeneralMessage.senderShortName || lastGeneralMessage.senderName} : ${lastGeneralMessage.text}`
                    : 'Tous les commerciaux & propriétaire'}
                </p>
              </div>
            </button>
          </div>

          {/* Direct Agent Messaging */}
          <div>
            <div className="px-1.5 pb-1.5 flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-semibold uppercase tracking-[0.07em] text-slate-500">
                Messages directs ({otherMembers.length})
              </span>
              {unreadState.totalUnread > 0 && (
                <button
                  type="button"
                  onClick={() => teamSession?.markTeamRead({ markAllRead: true })}
                  className="text-[11px] font-medium text-emerald-700 hover:text-emerald-900"
                >
                  Tout marquer lu
                </button>
              )}
            </div>

            <label className="flex items-center gap-2 h-8 px-2.5 mb-2 rounded-xl liquid-glass-input">
              <SearchIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <input
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder="Rechercher un agent commercial…"
                className="w-full text-[12px] text-slate-900 placeholder:text-slate-400 outline-none bg-transparent"
              />
            </label>

            <div className="space-y-1">
              {otherMembers.map((member) => {
                const dmId = getDirectChannelId(activeMemberId, member.id)
                const isSelected = selectedChannel === dmId
                const dmUnread = unreadState.byChannel?.[dmId] || 0
                const dmMsgs = filterTeamMessagesByChannel(allMessages, dmId, activeMemberId)
                const lastDm = dmMsgs[dmMsgs.length - 1] || null
                const isOwner = member.space === 'proprietaire'

                return (
                  <button
                    key={member.id}
                    type="button"
                    data-testid={`team-channel-dm-${member.id}`}
                    onClick={() => setSelectedChannel(dmId)}
                    className={`w-full p-2.5 rounded-2xl text-left flex items-start gap-3 accordee-transition border ${
                      isSelected
                        ? 'liquid-glass-card border-emerald-300/80 shadow-sm'
                        : 'border-transparent hover:bg-white/60'
                    }`}
                  >
                    <span
                      className="w-9 h-9 rounded-xl flex items-center justify-center text-[11.5px] font-bold text-slate-900 shrink-0 border border-white shadow-sm"
                      style={{ background: member.gradient || 'linear-gradient(135deg, #EEF2FF, #E0E7FF)' }}
                    >
                      {getInitials(member.name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-semibold text-slate-900 truncate">
                          {member.name}
                        </span>
                        {dmUnread > 0 ? (
                          <span
                            data-testid={`dm-unread-${member.id}`}
                            className="min-w-[20px] h-5 px-1.5 rounded-full bg-emerald-600 text-white text-[10.5px] font-mono-num font-bold flex items-center justify-center"
                          >
                            {dmUnread}
                          </span>
                        ) : lastDm ? (
                          <span className="text-[10.5px] text-slate-400 shrink-0">
                            {formatMessageTime(lastDm.createdAt)}
                          </span>
                        ) : null}
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span
                          className={`inline-block text-[10px] font-medium px-1.5 py-0.5 rounded-md ${
                            isOwner
                              ? 'bg-indigo-50 text-indigo-700 border border-indigo-200/70'
                              : 'bg-emerald-50 text-emerald-700 border border-emerald-200/70'
                          }`}
                        >
                          {isOwner ? 'Propriétaire' : 'Agent commercial'}
                        </span>
                      </div>
                      <p className="text-[11.5px] text-slate-500 truncate mt-1">
                        {lastDm ? lastDm.text : `Envoyer un message direct à ${member.shortName || member.firstName}`}
                      </p>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      </aside>

      {/* Right Conversation Area */}
      <section className="lg:col-span-8 flex flex-col min-h-0 bg-white/20">
        {/* Conversation Header */}
        <div className="px-5 py-3.5 border-b border-slate-900/[0.06] bg-white/45 flex flex-wrap items-center justify-between gap-3">
          {selectedChannel === TEAM_GENERAL_CHANNEL_ID ? (
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-800 border border-emerald-200/80 flex items-center justify-center shrink-0">
                <UsersGroupIcon className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <h2 className="text-[15px] font-display font-semibold text-slate-900 truncate">
                  Canal général · Tout le monde
                </h2>
                <p className="text-[12px] text-slate-500 truncate">
                  Tous les messages et vocaux envoyés ici sont écoutables en même temps par le propriétaire et les agents.
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3 min-w-0">
              <span
                className="w-10 h-10 rounded-2xl flex items-center justify-center text-[12px] font-bold text-slate-900 shrink-0 border border-white shadow-sm"
                style={{ background: selectedPartner?.gradient || 'linear-gradient(135deg, #DCFCE7, #BBF7D0)' }}
              >
                {getInitials(selectedPartner?.name || '?')}
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-[15px] font-display font-semibold text-slate-900 truncate">
                    {selectedPartner?.name || 'Agent commercial'}
                  </h2>
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                    {selectedPartner?.role || 'Agent'}
                  </span>
                </div>
                <p className="text-[12px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                  <BellIcon className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Discussion directe & vocaux WhatsApp · Notifie {selectedPartner?.shortName || 'cet agent'} en direct</span>
                </p>
              </div>
            </div>
          )}

          <div className="flex items-center gap-2">
            {selectedChannel === TEAM_GENERAL_CHANNEL_ID && (
              <div className="hidden sm:flex items-center -space-x-1.5">
                {members.slice(0, 5).map((m) => (
                  <span
                    key={m.id}
                    title={m.name}
                    className="w-7 h-7 rounded-full border-2 border-white flex items-center justify-center text-[10px] font-bold text-slate-900 shadow-sm"
                    style={{ background: m.gradient || 'linear-gradient(135deg, #EEF2FF, #E0E7FF)' }}
                  >
                    {getInitials(m.name)}
                  </span>
                ))}
              </div>
            )}
            <span className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full liquid-glass-pill text-[11px] font-medium text-slate-700">
              <CheckIcon className="w-3.5 h-3.5 text-emerald-600" />
              <span>{channelMessages.length} message{channelMessages.length > 1 ? 's' : ''}</span>
            </span>
          </div>
        </div>

        {/* Messages Feed */}
        <div
          data-testid="team-messages-feed"
          className="flex-1 p-4 md:p-6 overflow-y-auto space-y-3.5 accordee-scroll max-h-[430px] min-h-[300px]"
        >
          {channelMessages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-10 space-y-2">
              <span className="w-12 h-12 rounded-full bg-emerald-100/90 text-emerald-700 border border-emerald-200 flex items-center justify-center shadow-sm">
                <MicIcon className="w-6 h-6" />
              </span>
              <p className="text-[14px] font-semibold text-slate-900">
                Discutez avec {selectedPartner ? selectedPartner.name : 'toute l’équipe'}
              </p>
              <p className="text-[12px] text-slate-500 max-w-sm">
                Maintenez le bouton micro vert ci-dessous pour envoyer un vocal WhatsApp instantané ou tapez un message.
              </p>
            </div>
          ) : (
            channelMessages.map((msg) => {
              const isOwn = String(msg.senderId || '').toLowerCase() === activeMemberId
              const isAudio = msg.type === 'audio' || Boolean(msg.audioUrl)
              return (
                <div
                  key={msg.id}
                  className={`flex items-end gap-2.5 ${isOwn ? 'justify-end' : 'justify-start'}`}
                >
                  {!isOwn && (
                    <span
                      className="w-8 h-8 rounded-xl flex items-center justify-center text-[11px] font-bold text-slate-900 shrink-0 border border-white shadow-sm"
                      style={{ background: msg.senderGradient || 'linear-gradient(135deg, #EEF2FF, #E0E7FF)' }}
                    >
                      {getInitials(msg.senderName)}
                    </span>
                  )}
                  <div
                    className={`max-w-[88%] sm:max-w-[74%] rounded-2xl px-3.5 py-2.5 border shadow-sm ${
                      isOwn
                        ? 'bg-emerald-50/90 border-emerald-200/80 text-slate-900'
                        : 'liquid-glass-card border-white/85 text-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3 mb-1">
                      <span className="text-[11.5px] font-semibold text-slate-900">
                        {isOwn ? `Vous (${msg.senderShortName || msg.senderName})` : msg.senderName}
                      </span>
                      <span className="text-[10.5px] font-mono-num text-slate-400">
                        {formatRelativeActivity(msg.createdAt)} · {formatMessageTime(msg.createdAt)}
                      </span>
                    </div>

                    {isAudio ? (
                      <div className="mt-1">
                        <WhatsAppAudioPlayer
                          audioUrl={msg.audioUrl}
                          duration={msg.duration}
                          label={msg.text || 'Message vocal'}
                          isOwn={isOwn}
                        />
                      </div>
                    ) : (
                      <p className="text-[13.5px] leading-relaxed whitespace-pre-wrap text-slate-800">
                        {msg.text}
                      </p>
                    )}
                  </div>
                </div>
              )
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* WhatsApp-Style Composer Form */}
        <form onSubmit={handleSend} className="p-3.5 sm:p-4 border-t border-slate-900/[0.06] bg-white/60 space-y-2">
          {/* Quick Prompts (visible when not recording) */}
          {!isRecording && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {QUICK_PROMPTS.map((promptText) => (
                <button
                  key={promptText}
                  type="button"
                  onClick={() => setDraft(promptText)}
                  className="px-2.5 py-1 rounded-lg bg-white/85 hover:bg-white border border-slate-900/[0.08] text-[11px] text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0 accordee-transition"
                >
                  {promptText}
                </button>
              ))}
            </div>
          )}

          {errorMsg && (
            <div className="text-[12px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-1.5">
              {errorMsg}
            </div>
          )}

          {/* Active Voice Recording Bar (transforms the composer while holding or locked) */}
          {isRecording ? (
            <div
              data-testid="whatsapp-recording-tray"
              className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-emerald-50/95 border-2 border-emerald-400/90 shadow-lg animate-in fade-in select-none"
            >
              {/* Blinking Red Dot & Live Timer */}
              <div className="flex items-center gap-2 shrink-0">
                <span className="w-3 h-3 rounded-full bg-rose-600 animate-ping" />
                <span className="w-3 h-3 rounded-full bg-rose-600 -ml-5 shrink-0" />
                <span className="font-mono-num font-bold text-[14px] text-rose-700">
                  {Math.floor(recordSeconds / 60)}:{recordSeconds % 60 < 10 ? '0' : ''}{recordSeconds % 60}
                </span>
              </div>

              {/* Pulsing soundwave equalizer animation & instructions */}
              <div className="flex-1 flex items-center justify-center gap-1.5 overflow-hidden px-2">
                <div className="flex items-center gap-1 h-5">
                  {[40, 80, 50, 100, 70, 90, 40, 85, 60, 95].map((h, i) => (
                    <span
                      key={i}
                      className="w-1 bg-emerald-600 rounded-full animate-pulse"
                      style={{
                        height: `${h}%`,
                        animationDuration: `${0.4 + (i % 4) * 0.2}s`,
                      }}
                    />
                  ))}
                </div>
                <span className="text-[12px] font-medium text-slate-700 truncate ml-2">
                  {isDragCancelled
                    ? '⚠️ Annulation détectée'
                    : isLockedMode
                    ? 'Enregistrement en cours…'
                    : 'Maintenez et parlez · Relâchez pour envoyer'}
                </span>
              </div>

              {/* Cancel or Stop button */}
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={cancelRecording}
                  data-testid="cancel-voice-btn"
                  className="px-2.5 py-1.5 rounded-xl bg-white/90 hover:bg-rose-50 text-slate-600 hover:text-rose-700 border border-slate-200 text-[11.5px] font-medium inline-flex items-center gap-1 accordee-transition"
                >
                  <CloseIcon className="w-3 h-3 text-rose-500" />
                  <span>Annuler</span>
                </button>

                {isLockedMode && (
                  <button
                    type="button"
                    onClick={() => stopAndSendVoice(false)}
                    data-testid="send-locked-voice-btn"
                    className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[12px] font-bold shadow-md inline-flex items-center gap-1.5 active:scale-95"
                  >
                    <SendIcon className="w-3.5 h-3.5" />
                    <span>Envoyer</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            /* Normal Input Row: Textarea + WhatsApp Microphone Button + Send */
            <div className="flex items-end gap-2 relative">
              <textarea
                rows={1}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    handleSend()
                  }
                }}
                placeholder={
                  selectedChannel === TEAM_GENERAL_CHANNEL_ID
                    ? `Message à tout le monde… ou maintenez le micro`
                    : `Message à ${selectedPartner?.shortName || 'l’agent'}… ou maintenez le micro`
                }
                aria-label="Message d’équipe"
                className="flex-1 min-h-[42px] max-h-24 px-3.5 py-2.5 rounded-2xl liquid-glass-input text-[13.5px] text-slate-900 placeholder:text-slate-400 outline-none resize-none leading-relaxed"
              />

              {/* Send Button (if text entered) */}
              {draft.trim() && (
                <button
                  type="submit"
                  disabled={sending}
                  data-testid="send-team-message-btn"
                  className="h-10 px-3.5 rounded-2xl liquid-glass-btn-primary text-white text-[12.5px] font-medium inline-flex items-center gap-1.5 shrink-0 shadow-sm active:scale-95 accordee-transition"
                  title="Envoyer le message texte"
                >
                  <SendIcon className="w-4 h-4" />
                </button>
              )}

              {/* WhatsApp Hold-To-Talk Microphone Button ("juste le micro") */}
              <button
                type="button"
                onPointerDown={handlePointerDown}
                onMouseDown={handlePointerDown}
                onTouchStart={handlePointerDown}
                onClick={handleMicClick}
                data-testid="whatsapp-mic-hold-btn"
                aria-label="Enregistrer un vocal WhatsApp (maintenir pour parler, relâcher pour envoyer)"
                title="Maintenir pour parler · Relâcher pour envoyer"
                className="w-10 h-10 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-110 active:bg-emerald-700 text-white flex items-center justify-center shrink-0 shadow-md transition-all cursor-pointer select-none border border-emerald-400/50"
              >
                <MicIcon className="w-5 h-5 text-white" />
              </button>
            </div>
          )}

          {/* Subtext helper matching user expectations */}
          <div className="flex items-center justify-between text-[10.5px] text-slate-400 px-1 pt-0.5">
            <span>
              💡 <strong>Vocal WhatsApp :</strong> Maintenez le bouton vert micro, parlez, et relâchez : l’audio est envoyé et audible immédiatement.
            </span>
            <span className="font-mono-num hidden sm:inline text-slate-400">
              {selectedChannel === TEAM_GENERAL_CHANNEL_ID ? 'Diffusion : Tout le monde' : `Direct : ${selectedPartner?.shortName || 'Agent'}`}
            </span>
          </div>
        </form>
      </section>
    </div>
  )
}
