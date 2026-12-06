import { useEffect, useMemo, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { formatAudioSeconds } from '../lib/audio-utils'
import { authFetch } from '../lib/client-auth'
import { PauseIcon, PlayIcon } from './Icons'

// Realistic speech waveform pattern (32 bars)
const WAVEFORM_HEIGHTS = [
  30, 45, 75, 40, 60, 95, 80, 50, 35, 65, 85, 100, 70, 55, 40, 80,
  90, 65, 45, 85, 95, 70, 50, 60, 80, 45, 35, 65, 75, 50, 40, 30,
]

// Global tracker ensuring only one audio note plays at a time
let globalCurrentlyPlayingAudio = null

export default function WhatsAppAudioPlayer({
  audioUrl,
  duration = 0,
  label = 'Message vocal',
  isOwn = false,
}) {
  const audioRef = useRef(null)
  const waveformRef = useRef(null)
  const objectUrlRef = useRef('')
  const authFallbackAttemptedRef = useRef(false)
  const [resolvedSrc, setResolvedSrc] = useState(audioUrl)
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [audioDuration, setAudioDuration] = useState(duration || 0)
  const [playbackRate, setPlaybackRate] = useState(1)
  const [playbackError, setPlaybackError] = useState('')

  useEffect(() => {
    if (duration > 0) setAudioDuration(duration)
  }, [duration])

  useEffect(() => {
    authFallbackAttemptedRef.current = false
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current)
      objectUrlRef.current = ''
    }
    setResolvedSrc(audioUrl)
    setCurrentTime(0)
    setIsPlaying(false)
    setPlaybackError('')

    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current)
        objectUrlRef.current = ''
      }
    }
  }, [audioUrl])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    let cancelled = false
    setPlaybackError('')

    function onLoadedMetadata() {
      if (audio.duration && Number.isFinite(audio.duration) && audio.duration > 0) {
        setAudioDuration(Math.round(audio.duration))
      }
    }

    function onTimeUpdate() {
      setCurrentTime(audio.currentTime)
    }

    function onEnded() {
      setIsPlaying(false)
      setCurrentTime(0)
    }

    function onPause() {
      setIsPlaying(false)
    }

    async function onError() {
      setIsPlaying(false)
      const isApiAudio = typeof audioUrl === 'string' && audioUrl.startsWith('/api/')
      if (isApiAudio && !authFallbackAttemptedRef.current) {
        authFallbackAttemptedRef.current = true
        try {
          const response = await authFetch(audioUrl)
          if (!response.ok) {
            throw new Error('HTTP audio error')
          }
          const blob = await response.blob()
          if (cancelled || !blob || blob.size === 0) {
            throw new Error('Empty audio blob')
          }
          if (objectUrlRef.current) {
            URL.revokeObjectURL(objectUrlRef.current)
          }
          const blobUrl = URL.createObjectURL(blob)
          objectUrlRef.current = blobUrl
          setResolvedSrc(blobUrl)
          return
        } catch {
          // Fall through to standard playback error message
        }
      }
      if (!cancelled) {
        setPlaybackError('Impossible de lire ce vocal. Le fichier audio est peut-être incomplet ou incompatible.')
      }
    }

    function onPlay() {
      setIsPlaying(true)
      if (globalCurrentlyPlayingAudio && globalCurrentlyPlayingAudio !== audio) {
        try {
          globalCurrentlyPlayingAudio.pause()
        } catch {}
      }
      globalCurrentlyPlayingAudio = audio
    }

    audio.addEventListener('loadedmetadata', onLoadedMetadata)
    audio.addEventListener('timeupdate', onTimeUpdate)
    audio.addEventListener('ended', onEnded)
    audio.addEventListener('pause', onPause)
    audio.addEventListener('play', onPlay)
    audio.addEventListener('error', onError)

    return () => {
      cancelled = true
      audio.removeEventListener('loadedmetadata', onLoadedMetadata)
      audio.removeEventListener('timeupdate', onTimeUpdate)
      audio.removeEventListener('ended', onEnded)
      audio.removeEventListener('pause', onPause)
      audio.removeEventListener('play', onPlay)
      audio.removeEventListener('error', onError)
      if (globalCurrentlyPlayingAudio === audio) {
        globalCurrentlyPlayingAudio = null
      }
    }
  }, [audioUrl, resolvedSrc])

  const togglePlay = async () => {
    const audio = audioRef.current
    if (!audio) return
    try {
      if (isPlaying) {
        audio.pause()
      } else {
        await audio.play()
      }
    } catch {
      // Audio playback gesture catch
    }
  }

  const handleSeek = (index) => {
    const audio = audioRef.current
    if (!audio) return
    const total = audioDuration || audio.duration || 1
    const targetTime = (index / WAVEFORM_HEIGHTS.length) * total
    audio.currentTime = targetTime
    setCurrentTime(targetTime)
    if (!isPlaying) {
      audio.play().catch(() => {})
    }
  }

  // Mobile touch scrub along waveform
  const handleTouchSeek = (e) => {
    const el = waveformRef.current
    if (!el || !e.touches || !e.touches[0]) return
    const rect = el.getBoundingClientRect()
    const touchX = e.touches[0].clientX - rect.left
    const pct = Math.max(0, Math.min(1, touchX / rect.width))
    const audio = audioRef.current
    if (audio) {
      const total = audioDuration || audio.duration || 1
      const targetTime = pct * total
      audio.currentTime = targetTime
      setCurrentTime(targetTime)
    }
  }

  const cycleSpeed = (e) => {
    e.stopPropagation()
    const rates = [1, 1.5, 2]
    const nextIdx = (rates.indexOf(playbackRate) + 1) % rates.length
    const nextRate = rates[nextIdx]
    setPlaybackRate(nextRate)
    if (audioRef.current) {
      audioRef.current.playbackRate = nextRate
    }
  }

  const progressPct = useMemo(() => {
    const total = audioDuration || 1
    return Math.min(100, Math.max(0, (currentTime / total) * 100))
  }, [currentTime, audioDuration])

  const activeBarsCount = Math.round((progressPct / 100) * WAVEFORM_HEIGHTS.length)

  return (
    <div className="w-full select-none">
      <audio ref={audioRef} src={resolvedSrc} preload="auto" />

      <div
        className={`flex items-center gap-2.5 sm:gap-3 p-2.5 sm:p-3 rounded-2xl border shadow-sm transition-all duration-200 ${
          isOwn
            ? 'bg-emerald-500/10 border-emerald-300/80 text-emerald-950'
            : 'bg-white/85 border-slate-900/[0.08] text-slate-900'
        }`}
      >
        {/* Play/Pause Button (44px touch target on mobile) */}
        <motion.button
          type="button"
          whileHover={{ scale: 1.06 }}
          whileTap={{ scale: 0.92 }}
          onClick={togglePlay}
          data-testid="whatsapp-audio-play-btn"
          aria-label={isPlaying ? 'Mettre en pause' : 'Écouter le vocal'}
          className={`w-11 h-11 sm:w-10 sm:h-10 rounded-full flex items-center justify-center shrink-0 shadow-md transition-colors cursor-pointer ${
            isOwn
              ? 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-emerald-600/25'
              : 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-emerald-600/25'
          }`}
        >
          <AnimatePresence mode="wait" initial={false}>
            {isPlaying ? (
              <motion.span
                key="pause"
                initial={{ scale: 0.6, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.6, opacity: 0 }}
                transition={{ duration: 0.12 }}
              >
                <PauseIcon className="w-4 h-4" />
              </motion.span>
            ) : (
              <motion.span
                key="play"
                initial={{ scale: 0.6, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.6, opacity: 0 }}
                transition={{ duration: 0.12 }}
              >
                <PlayIcon className="w-4 h-4 translate-x-0.5" />
              </motion.span>
            )}
          </AnimatePresence>
        </motion.button>

        {/* Waveform and Progress */}
        <div className="flex-1 min-w-0">
          {/* Interactive Waveform Bar Container (Supports Click & Touch Scrub) */}
          <div
            ref={waveformRef}
            onTouchStart={handleTouchSeek}
            onTouchMove={handleTouchSeek}
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect()
              const clickX = e.clientX - rect.left
              const pct = Math.max(0, Math.min(1, clickX / rect.width))
              const audio = audioRef.current
              if (audio) {
                const total = audioDuration || audio.duration || 1
                audio.currentTime = pct * total
                setCurrentTime(pct * total)
                if (!isPlaying) audio.play().catch(() => {})
              }
            }}
            title="Touchez ou cliquez pour avancer ou reculer"
            className="flex items-center gap-[2.5px] sm:gap-[3px] h-7 cursor-pointer px-0.5 touch-none"
          >
            {WAVEFORM_HEIGHTS.map((height, idx) => {
              const isActive = idx < activeBarsCount
              return (
                <button
                  key={idx}
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.stopPropagation()
                    handleSeek(idx)
                  }}
                  className={`w-[2.5px] sm:w-[3px] rounded-full transition-colors ${
                    isActive
                      ? isOwn ? 'bg-emerald-700' : 'bg-emerald-600'
                      : isOwn ? 'bg-emerald-200' : 'bg-slate-300'
                  } ${isPlaying && isActive && idx % 3 === 0 ? 'animate-pulse' : ''}`}
                  style={{ height: `${height}%` }}
                />
              )
            })}
          </div>

          {/* Time display and Speed Pill */}
          <div className="flex items-center justify-between text-[11px] font-mono-num text-slate-500 mt-0.5 px-0.5">
            <span className="font-semibold text-slate-800">
              {isPlaying || currentTime > 0
                ? formatAudioSeconds(currentTime)
                : formatAudioSeconds(audioDuration || duration)}
            </span>

            <div className="flex items-center gap-2">
              <span className="text-[10px] text-slate-400 font-sans hidden sm:inline truncate max-w-[140px]">
                {label}
              </span>
              <motion.button
                type="button"
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.9 }}
                onClick={cycleSpeed}
                title="Vitesse de lecture"
                className="px-2 py-0.5 rounded-lg bg-white/95 border border-slate-200 text-[10px] font-bold text-slate-700 hover:text-slate-900 active:scale-95 shadow-xs"
              >
                {playbackRate}x
              </motion.button>
            </div>
          </div>
        </div>
      </div>
      {playbackError && (
        <p className="mt-1 text-[11px] text-rose-700" role="alert">
          {playbackError}
        </p>
      )}
    </div>
  )
}
