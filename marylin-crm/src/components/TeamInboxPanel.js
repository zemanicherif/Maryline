import { useEffect, useMemo, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  TEAM_GENERAL_CHANNEL_ID,
  filterTeamMessagesByChannel,
  formatRelativeActivity,
  getDirectChannelId,
  getInitials,
} from '../lib/crm-metrics'
import { encodePcmWav } from '../lib/audio-utils'
import { useTeamSession } from '../lib/team-session-context'
import WhatsAppAudioPlayer from './WhatsAppAudioPlayer'
import {
  BellIcon,
  CheckIcon,
  ChevronIcon,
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
const MAX_RECORDING_SECONDS = 90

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

function validateRecordedAudio(blob) {
  return new Promise((resolve, reject) => {
    const audio = new Audio()
    const objectUrl = URL.createObjectURL(blob)
    let settled = false
    const timeout = window.setTimeout(() => {
      finish(new Error('Le navigateur ne reconnaît pas le format du vocal. Vérifie le micro et réessaie.'))
    }, 10000)

    function finish(error) {
      if (settled) return
      settled = true
      window.clearTimeout(timeout)
      audio.removeEventListener('loadedmetadata', onLoadedMetadata)
      audio.removeEventListener('error', onError)
      audio.removeAttribute('src')
      audio.load()
      URL.revokeObjectURL(objectUrl)
      if (error) reject(error)
      else resolve()
    }

    function onLoadedMetadata() {
      finish()
    }

    function onError() {
      const code = audio.error?.code
      const messages = {
        2: 'La lecture du vocal a été interrompue. Réessaie.',
        3: 'Le navigateur n’a pas pu décoder le vocal. Réessaie.',
        4: `Format audio non pris en charge (${blob.type || 'inconnu'}). Essaie un autre navigateur.`,
      }
      finish(new Error(messages[code] || 'Le vocal n’a pas pu être vérifié. Réessaie.'))
    }

    audio.preload = 'metadata'
    audio.addEventListener('loadedmetadata', onLoadedMetadata, { once: true })
    audio.addEventListener('error', onError, { once: true })
    audio.src = objectUrl
    audio.load()
  })
}

export default function TeamInboxPanel({ initialChannel = TEAM_GENERAL_CHANNEL_ID, onStatusFlash }) {
  const teamSession = useTeamSession()
  const [selectedChannel, setSelectedChannel] = useState(initialChannel || TEAM_GENERAL_CHANNEL_ID)
  // Mobile-first navigation: 'list' shows discussions on mobile, 'chat' shows active thread
  const [mobileView, setMobileView] = useState('chat')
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
  const audioCaptureRef = useRef(null)
  const streamRef = useRef(null)
  const recordingAttemptRef = useRef(0)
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
      setMobileView('chat')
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

  const handleSelectChannel = (channelId) => {
    setSelectedChannel(channelId)
    setMobileView('chat')
  }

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
    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorMsg('L’enregistrement audio n’est pas disponible dans ce navigateur.')
      return
    }

    setErrorMsg('')
    recordStartTimeRef.current = Date.now()
    setIsRecording(true)
    setRecordSeconds(0)
    setDragOffset(0)
    setIsDragCancelled(false)
    playToneChirp(820, 0.05)

    if (timerRef.current) clearInterval(timerRef.current)
    timerRef.current = setInterval(() => {
      setRecordSeconds((seconds) => seconds + 1)
      if (Date.now() - recordStartTimeRef.current >= MAX_RECORDING_SECONDS * 1000) {
        stopAndSendVoice(false)
      }
    }, 1000)

    const attempt = ++recordingAttemptRef.current
    const AudioContext = window.AudioContext || window.webkitAudioContext
    let audioContext
    try {
      try {
        audioContext = new AudioContext({ sampleRate: 16000 })
      } catch {
        audioContext = new AudioContext()
      }
    } catch {
      if (timerRef.current) clearInterval(timerRef.current)
      setIsRecording(false)
      setErrorMsg('Le navigateur ne peut pas démarrer la capture audio. Essaie un autre navigateur.')
      return
    }
    const resumePromise = audioContext.resume()
    const capture = { audioContext, chunks: [], sampleCount: 0, source: null, processor: null, silentGain: null }
    audioCaptureRef.current = capture
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      .then(async (stream) => {
        if (attempt !== recordingAttemptRef.current) {
          stream.getTracks().forEach((track) => track.stop())
          if (audioContext.state !== 'closed') await audioContext.close()
          return
        }

        streamRef.current = stream
        await resumePromise
        const source = audioContext.createMediaStreamSource(stream)
        const processor = audioContext.createScriptProcessor(4096, 1, 1)
        const silentGain = audioContext.createGain()
        silentGain.gain.value = 0
        processor.onaudioprocess = (event) => {
          const input = event.inputBuffer.getChannelData(0)
          capture.chunks.push(input.slice())
          capture.sampleCount += input.length
        }
        source.connect(processor)
        processor.connect(silentGain)
        silentGain.connect(audioContext.destination)
        capture.source = source
        capture.processor = processor
        capture.silentGain = silentGain
      })
      .catch(async () => {
        if (attempt !== recordingAttemptRef.current) return
        streamRef.current?.getTracks().forEach((track) => track.stop())
        streamRef.current = null
        audioCaptureRef.current = null
        if (audioContext.state !== 'closed') await audioContext.close()
        if (timerRef.current) clearInterval(timerRef.current)
        setIsRecording(false)
        setIsLockedMode(false)
        setRecordSeconds(0)
        setErrorMsg('Le micro est inaccessible ou la capture audio a échoué. Vérifie son autorisation puis réessaie.')
      })
  }

  async function stopAndSendVoice(wasCancelled = false) {
    if (timerRef.current) clearInterval(timerRef.current)
    const elapsedSec = Math.max(1, Math.round((Date.now() - recordStartTimeRef.current) / 1000) || recordSeconds || 1)
    recordingAttemptRef.current += 1
    setIsRecording(false)
    setIsLockedMode(false)
    setDragOffset(0)

    if (wasCancelled || isDragCancelled) {
      recordingAttemptRef.current += 1
      const capture = audioCaptureRef.current
      audioCaptureRef.current = null
      if (capture) {
        if (capture.processor) capture.processor.onaudioprocess = null
        capture.source?.disconnect()
        capture.processor?.disconnect()
        capture.silentGain?.disconnect()
        if (capture.audioContext.state !== 'closed') await capture.audioContext.close()
      }
      streamRef.current?.getTracks().forEach((track) => track.stop())
      streamRef.current = null
      playToneChirp(350, 0.08)
      if (onStatusFlash) onStatusFlash('Vocal annulé.')
      return
    }

    playToneChirp(1150, 0.08)

    // Encode the captured microphone samples as a broadly supported WAV file.
    let audioDataUri = null
    const capture = audioCaptureRef.current
    audioCaptureRef.current = null
    if (capture) {
      if (capture.processor) capture.processor.onaudioprocess = null
      capture.source?.disconnect()
      capture.processor?.disconnect()
      capture.silentGain?.disconnect()
      if (capture.audioContext.state !== 'closed') await capture.audioContext.close()
    }
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null

    if (capture?.sampleCount > 0) {
      try {
        const blob = encodePcmWav(capture.chunks, capture.audioContext.sampleRate)
        if (blob.size > 44) {
          if (blob.size > 3 * 1024 * 1024) {
            throw new Error('Le vocal dépasse la limite de taille. Enregistre un message plus court.')
          }
          await validateRecordedAudio(blob)
          audioDataUri = await new Promise((resolve, reject) => {
            const reader = new FileReader()
            reader.onload = () => resolve(reader.result)
            reader.onerror = () => reject(new Error('Impossible de lire le vocal enregistré.'))
            reader.readAsDataURL(blob)
          })
        }
      } catch (error) {
        setErrorMsg(error.message || 'Impossible de lire le vocal enregistré.')
        setRecordSeconds(0)
        return
      }
    }

    if (!audioDataUri || !audioDataUri.startsWith('data:audio/')) {
      recordingAttemptRef.current += 1
      setErrorMsg('Aucun audio du micro n’a été capturé. Vérifie l’autorisation du micro et réessaie.')
      setRecordSeconds(0)
      return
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
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      startRecordingInternal()
      return
    }
    pointerStartXRef.current = e.clientX || (e.touches && e.touches[0]?.clientX) || 0
    startRecordingInternal()

    function onWindowPointerUp() {
      window.removeEventListener('pointerup', onWindowPointerUp)
      window.removeEventListener('pointercancel', onWindowPointerCancel)
      window.removeEventListener('pointermove', onWindowPointerMove)
      const durationHeldMs = Date.now() - recordStartTimeRef.current
      if (durationHeldMs < 350) {
        // Quick tap: switch to hands-free locked recording mode
        setIsLockedMode(true)
      } else {
        stopAndSendVoice(false)
      }
    }

    function onWindowPointerCancel() {
      window.removeEventListener('pointerup', onWindowPointerUp)
      window.removeEventListener('pointermove', onWindowPointerMove)
      stopAndSendVoice(true)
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

    window.addEventListener('pointerup', onWindowPointerUp, { once: true })
    window.addEventListener('pointercancel', onWindowPointerCancel, { once: true })
    window.addEventListener('pointermove', onWindowPointerMove)
  }

  const cancelRecording = () => {
    stopAndSendVoice(true)
  }

  return (
    <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-[560px] relative">
      {/* Left Sidebar: Profile, General Room & Direct Agent List (Mobile First Switch) */}
      <aside
        className={`lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-900/[0.06] bg-white/35 flex flex-col min-h-0 ${
          mobileView === 'chat' ? 'hidden lg:flex' : 'flex'
        }`}
      >
        {/* Active Member Switcher */}
        <div className="p-3 sm:p-3.5 border-b border-slate-900/[0.06] bg-white/45">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-slate-500">
              Votre profil connecté
            </span>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-700">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              En direct
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <span
              className="w-10 h-10 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center text-[12px] font-bold text-slate-900 shrink-0 border border-white shadow-sm"
              style={{ background: activeMember?.gradient || 'linear-gradient(135deg, #DCFCE7, #BBF7D0)' }}
            >
              {getInitials(activeMember?.name || 'M')}
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-semibold text-slate-900 truncate">
                {activeMember?.name || 'Mon profil'}
              </div>
              <div className="text-[11.5px] text-slate-600 truncate">
                {activeMember?.space === 'proprietaire' ? 'Propriétaire' : activeMember?.role || 'Agent commercial'}
              </div>
            </div>
          </div>
        </div>

        {/* Channels List */}
        <div className="p-3 space-y-3 overflow-y-auto accordee-scroll flex-1">
          {/* General Room */}
          <div>
            <div className="px-1.5 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.07em] text-slate-500">
              Salon collectif
            </div>
            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              data-testid="team-channel-general"
              onClick={() => handleSelectChannel(TEAM_GENERAL_CHANNEL_ID)}
              className={`w-full p-3 rounded-2xl text-left flex items-start gap-3 transition-all duration-150 border ${
                selectedChannel === TEAM_GENERAL_CHANNEL_ID
                  ? 'liquid-glass-card border-emerald-300/80 shadow-sm bg-emerald-50/40'
                  : 'border-transparent hover:bg-white/60 active:bg-white/75'
              }`}
            >
              <span className="w-10 h-10 rounded-xl bg-emerald-100/90 text-emerald-800 border border-emerald-200/80 flex items-center justify-center shrink-0 shadow-2xs">
                <UsersGroupIcon className="w-5 h-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold text-slate-900 truncate">
                    Tout le monde · Général
                  </span>
                  {(unreadState.byChannel?.[TEAM_GENERAL_CHANNEL_ID] || 0) > 0 && (
                    <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-emerald-600 text-white text-[10.5px] font-mono-num font-bold flex items-center justify-center animate-bounce">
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
            </motion.button>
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
                  className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 active:scale-95"
                >
                  Tout marquer lu
                </button>
              )}
            </div>

            <label className="flex items-center gap-2 h-9 px-2.5 mb-2 rounded-xl liquid-glass-input">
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
                  <motion.button
                    key={member.id}
                    type="button"
                    whileTap={{ scale: 0.98 }}
                    data-testid={`team-channel-dm-${member.id}`}
                    onClick={() => handleSelectChannel(dmId)}
                    className={`w-full p-2.5 sm:p-3 rounded-2xl text-left flex items-start gap-3 transition-all duration-150 border ${
                      isSelected
                        ? 'liquid-glass-card border-emerald-300/80 shadow-sm bg-emerald-50/40'
                        : 'border-transparent hover:bg-white/60 active:bg-white/75'
                    }`}
                  >
                    <div className="relative shrink-0">
                      <span
                        className="w-10 h-10 rounded-xl flex items-center justify-center text-[12px] font-bold text-slate-900 border border-white shadow-sm"
                        style={{ background: member.gradient || 'linear-gradient(135deg, #EEF2FF, #E0E7FF)' }}
                      >
                        {getInitials(member.name)}
                      </span>
                      <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-white" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-semibold text-slate-900 truncate">
                          {member.name}
                        </span>
                        {dmUnread > 0 ? (
                          <span
                            data-testid={`dm-unread-${member.id}`}
                            className="min-w-[20px] h-5 px-1.5 rounded-full bg-emerald-600 text-white text-[10.5px] font-mono-num font-bold flex items-center justify-center animate-pulse"
                          >
                            {dmUnread}
                          </span>
                        ) : lastDm ? (
                          <span className="text-[10px] font-mono-num text-slate-400">
                            {formatMessageTime(lastDm.createdAt)}
                          </span>
                        ) : null}
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span
                          className={`inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded-md ${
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
                  </motion.button>
                )
              })}
            </div>
          </div>
        </div>
      </aside>

      {/* Right Conversation Area (Mobile-First Switch) */}
      <section
        className={`lg:col-span-8 flex flex-col min-h-0 bg-white/20 ${
          mobileView === 'list' ? 'hidden lg:flex' : 'flex'
        }`}
      >
        {/* Sticky Conversation Header with Mobile Back Button */}
        <div className="px-3.5 sm:px-5 py-3 border-b border-slate-900/[0.06] bg-white/50 backdrop-blur-md flex items-center justify-between gap-2.5 sticky top-0 z-10">
          <div className="flex items-center gap-2.5 min-w-0">
            {/* Mobile Back Button (WhatsApp-style) */}
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              data-testid="mobile-back-to-list"
              onClick={() => setMobileView('list')}
              className="lg:hidden p-2 -ml-1 rounded-xl bg-white/80 hover:bg-white text-emerald-800 border border-emerald-200/70 shadow-2xs flex items-center gap-1 shrink-0"
              aria-label="Retour à la liste des discussions"
            >
              <ChevronIcon className="w-4 h-4 text-emerald-700" direction="left" />
              <span className="text-[12px] font-bold text-emerald-900 hidden xs:inline">Discussions</span>
              {unreadState.totalUnread > 0 && (
                <span className="min-w-[17px] h-[17px] px-1 rounded-full bg-emerald-600 text-white text-[10px] font-bold font-mono-num flex items-center justify-center">
                  {unreadState.totalUnread}
                </span>
              )}
            </motion.button>

            {selectedChannel === TEAM_GENERAL_CHANNEL_ID ? (
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-800 border border-emerald-200/80 flex items-center justify-center shrink-0 shadow-2xs">
                  <UsersGroupIcon className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-[14px] sm:text-[15px] font-display font-bold text-slate-900 truncate">
                      Canal général
                    </h2>
                    <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      Tout le monde
                    </span>
                  </div>
                  <p className="text-[11px] sm:text-[12px] text-slate-500 truncate">
                    Vocaux et messages audibles en même temps par l’équipe
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="relative shrink-0">
                  <span
                    className="w-10 h-10 rounded-2xl flex items-center justify-center text-[12px] font-bold text-slate-900 border border-white shadow-sm"
                    style={{ background: selectedPartner?.gradient || 'linear-gradient(135deg, #DCFCE7, #BBF7D0)' }}
                  >
                    {getInitials(selectedPartner?.name || '?')}
                  </span>
                  <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-white" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h2 className="text-[14px] sm:text-[15px] font-display font-bold text-slate-900 truncate">
                      {selectedPartner?.name || 'Agent commercial'}
                    </h2>
                    <span className="text-[10px] sm:text-[11px] font-semibold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/80 hidden xs:inline">
                      {selectedPartner?.role || 'Agent'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5 truncate">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block shrink-0" />
                    <span className="truncate">En direct · Notifie {selectedPartner?.shortName || 'cet agent'}</span>
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {selectedChannel === TEAM_GENERAL_CHANNEL_ID && (
              <div className="hidden sm:flex items-center -space-x-1.5">
                {members.slice(0, 4).map((m) => (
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
            <span className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full liquid-glass-pill text-[11px] font-semibold text-slate-700">
              <CheckIcon className="w-3.5 h-3.5 text-emerald-600" />
              <span>{channelMessages.length} msg{channelMessages.length > 1 ? 's' : ''}</span>
            </span>
          </div>
        </div>

        {/* Messages Feed with Framer Motion Entrance */}
        <div
          data-testid="team-messages-feed"
          className="flex-1 p-3.5 sm:p-5 overflow-y-auto space-y-3 accordee-scroll max-h-[460px] min-h-[320px]"
        >
          {channelMessages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12 px-4 space-y-2.5">
              <motion.span
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 border border-emerald-200 flex items-center justify-center shadow-sm"
              >
                <MicIcon className="w-7 h-7" />
              </motion.span>
              <p className="text-[14px] font-bold text-slate-900">
                Discutez avec {selectedPartner ? selectedPartner.name : 'toute l’équipe'}
              </p>
              <p className="text-[12px] text-slate-500 max-w-sm leading-relaxed">
                Maintenez le bouton micro vert ci-dessous pour envoyer un vocal WhatsApp instantané ou tapez un message.
              </p>
            </div>
          ) : (
            channelMessages.map((msg) => {
              const isOwn = String(msg.senderId || '').toLowerCase() === activeMemberId
              const isAudio = msg.type === 'audio' || Boolean(msg.audioUrl)
              return (
                <motion.div
                  key={msg.id}
                  initial={{ opacity: 0, y: 12, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                  className={`flex items-end gap-2.5 ${isOwn ? 'justify-end' : 'justify-start'}`}
                >
                  {!isOwn && (
                    <span
                      className="w-8 h-8 rounded-xl flex items-center justify-center text-[11px] font-bold text-slate-900 shrink-0 border border-white shadow-sm mb-1"
                      style={{ background: msg.senderGradient || 'linear-gradient(135deg, #EEF2FF, #E0E7FF)' }}
                    >
                      {getInitials(msg.senderName)}
                    </span>
                  )}
                  <div
                    className={`max-w-[92%] sm:max-w-[76%] rounded-2xl px-3.5 py-2.5 border shadow-sm transition-all ${
                      isOwn
                        ? 'bg-emerald-50/90 border-emerald-200/80 text-slate-900'
                        : 'liquid-glass-card border-white/85 text-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3 mb-1">
                      <span className="text-[11.5px] font-bold text-slate-900">
                        {isOwn ? `Vous (${msg.senderShortName || msg.senderName})` : msg.senderName}
                      </span>
                      <span className="text-[10px] font-mono-num text-slate-400">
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
                </motion.div>
              )
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* WhatsApp Mobile-First Composer (Sticky & Animated) */}
        <form
          onSubmit={handleSend}
          className="p-3 sm:p-4 border-t border-slate-900/[0.06] bg-white/70 backdrop-blur-md space-y-2 sticky bottom-0 z-10"
        >
          {/* Quick Prompts (visible when not recording) */}
          {!isRecording && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none touch-pan-x">
              {QUICK_PROMPTS.map((promptText) => (
                <motion.button
                  key={promptText}
                  type="button"
                  whileTap={{ scale: 0.95 }}
                  onClick={() => setDraft(promptText)}
                  className="px-2.5 py-1 rounded-xl bg-white/90 hover:bg-white border border-slate-900/[0.08] text-[11px] text-slate-700 hover:text-slate-950 whitespace-nowrap shrink-0 shadow-2xs active:bg-slate-50 transition-colors"
                >
                  {promptText}
                </motion.button>
              ))}
            </div>
          )}

          {errorMsg && (
            <div className="text-[11.5px] text-rose-600 bg-rose-50 border border-rose-200 px-3 py-1.5 rounded-xl">
              {errorMsg}
            </div>
          )}

          {/* Dynamic Switch: Recording Tray vs Text Input + WhatsApp Mic */}
          <AnimatePresence mode="wait">
            {isRecording ? (
              /* WhatsApp Live Voice Recording Tray with Animations */
              <motion.div
                key="recording-tray"
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 14 }}
                transition={{ duration: 0.18 }}
                data-testid="whatsapp-recording-tray"
                className={`p-3 sm:p-3.5 rounded-2xl border flex items-center justify-between gap-3 shadow-sm transition-colors ${
                  isDragCancelled
                    ? 'bg-rose-100/90 border-rose-300 text-rose-950'
                    : 'bg-emerald-50/95 border-emerald-300 text-emerald-950'
                }`}
              >
                {/* Live Blink Red Recording Indicator & Timer */}
                <div className="flex items-center gap-2 shrink-0">
                  <span className="w-3 h-3 rounded-full bg-rose-600 animate-ping" />
                  <span className="w-3 h-3 rounded-full bg-rose-600 -ml-5 shrink-0" />
                  <span className="font-mono-num font-bold text-[14px] text-rose-700">
                    {Math.floor(recordSeconds / 60)}:{recordSeconds % 60 < 10 ? '0' : ''}{recordSeconds % 60}
                  </span>
                </div>

                {/* Animated Dancing Equalizer Soundwave */}
                <div className="flex-1 flex items-center justify-center gap-1 overflow-hidden px-2">
                  <div className="flex items-center gap-1 h-5">
                    {[40, 80, 50, 100, 70, 90, 40, 85, 60, 95].map((h, i) => (
                      <motion.span
                        key={i}
                        animate={{ height: ['25%', `${h}%`, '20%'] }}
                        transition={{
                          repeat: Infinity,
                          duration: 0.45 + (i % 4) * 0.15,
                          ease: 'easeInOut',
                          delay: i * 0.04,
                        }}
                        className="w-1 bg-emerald-600 rounded-full"
                      />
                    ))}
                  </div>
                  <motion.span
                    animate={{ x: [0, -4, 0] }}
                    transition={{ repeat: Infinity, duration: 1.5, ease: 'easeInOut' }}
                    className="text-[11.5px] sm:text-[12px] font-semibold text-slate-700 truncate ml-2"
                  >
                    {isDragCancelled
                      ? '⚠️ Annulation détectée'
                      : isLockedMode
                      ? 'Enregistrement en cours…'
                      : 'Maintenez et parlez · Relâchez pour envoyer'}
                  </motion.span>
                </div>

                {/* Cancel or Locked-Send Button */}
                <div className="flex items-center gap-2 shrink-0">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.92 }}
                    onClick={cancelRecording}
                    data-testid="cancel-voice-btn"
                    className="px-3 py-1.5 rounded-xl bg-white/95 hover:bg-rose-50 text-slate-700 hover:text-rose-700 border border-slate-200 text-[11.5px] font-bold inline-flex items-center gap-1.5 transition-colors shadow-2xs"
                  >
                    <CloseIcon className="w-3 h-3 text-rose-500" />
                    <span>Annuler</span>
                  </motion.button>

                  {isLockedMode && (
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.92 }}
                      onClick={() => stopAndSendVoice(false)}
                      data-testid="send-locked-voice-btn"
                      className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[12px] font-bold shadow-md inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <SendIcon className="w-3.5 h-3.5" />
                      <span>Envoyer</span>
                    </motion.button>
                  )}
                </div>
              </motion.div>
            ) : (
              /* Normal Input Row: Textarea + WhatsApp Microphone Button */
              <motion.div
                key="normal-composer"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex items-end gap-2 relative"
              >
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
                  className="flex-1 min-h-[44px] max-h-24 px-3.5 py-2.5 rounded-2xl liquid-glass-input text-[13.5px] text-slate-900 placeholder:text-slate-400 outline-none resize-none leading-relaxed"
                />

                {/* Send Button (if text entered) */}
                {draft.trim() && (
                  <motion.button
                    type="submit"
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.92 }}
                    disabled={sending}
                    data-testid="send-team-message-btn"
                    className="h-11 px-3.5 rounded-2xl liquid-glass-btn-primary text-white text-[12.5px] font-medium inline-flex items-center gap-1.5 shrink-0 shadow-sm transition-all"
                    title="Envoyer le message texte"
                  >
                    <SendIcon className="w-4 h-4" />
                  </motion.button>
                )}

                {/* WhatsApp Hold-To-Talk Microphone Button with Radar Animation ("juste le micro") */}
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.94 }}
                  onPointerDown={handlePointerDown}
                  data-testid="whatsapp-mic-hold-btn"
                  aria-label="Enregistrer un vocal WhatsApp (maintenir pour parler, relâcher pour envoyer)"
                  title="Maintenir pour parler · Relâcher pour envoyer"
                  className="relative w-12 h-12 sm:w-11 sm:h-11 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-700 text-white flex items-center justify-center shrink-0 shadow-md transition-all cursor-pointer select-none border border-emerald-400/50"
                >
                  <MicIcon className="w-5 h-5 text-white relative z-10" />
                </motion.button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Subtext helper matching user expectations */}
          <div className="flex items-center justify-between text-[10.5px] text-slate-400 px-1 pt-0.5">
            <span className="truncate">
              💡 <strong>Vocal WhatsApp :</strong> Maintenez le bouton micro vert, parlez, et relâchez : l’audio part instantanément.
            </span>
            <span className="font-mono-num hidden sm:inline text-slate-400 shrink-0 ml-2">
              {selectedChannel === TEAM_GENERAL_CHANNEL_ID
                ? 'Diffusion : Tout le monde'
                : `Direct : ${selectedPartner?.shortName || 'Agent'}`}
            </span>
          </div>
        </form>
      </section>
    </div>
  )
}
