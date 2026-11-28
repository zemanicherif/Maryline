import { useEffect, useMemo, useRef, useState } from 'react'
import { formatAudioSeconds } from '../lib/audio-utils'
import { PauseIcon, PlayIcon } from './Icons'

// Fixed realistic speech waveform pattern (32 bars)
const WAVEFORM_HEIGHTS = [
  30, 45, 75, 40, 60, 95, 80, 50, 35, 65, 85, 100, 70, 55, 40, 80,
  90, 65, 45, 85, 95, 70, 50, 60, 80, 45, 35, 65, 75, 50, 40, 30,
]

// Global tracker to ensure only one audio note plays at a time
let globalCurrentlyPlayingAudio = null

export default function WhatsAppAudioPlayer({
  audioUrl,
  duration = 0,
  label = 'Message vocal',
  isOwn = false,
}) {
  const audioRef = useRef(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [audioDuration, setAudioDuration] = useState(duration || 0)
  const [playbackRate, setPlaybackRate] = useState(1)

  useEffect(() => {
    if (duration > 0) setAudioDuration(duration)
  }, [duration])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return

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

    return () => {
      audio.removeEventListener('loadedmetadata', onLoadedMetadata)
      audio.removeEventListener('timeupdate', onTimeUpdate)
      audio.removeEventListener('ended', onEnded)
      audio.removeEventListener('pause', onPause)
      audio.removeEventListener('play', onPlay)
      if (globalCurrentlyPlayingAudio === audio) {
        globalCurrentlyPlayingAudio = null
      }
    }
  }, [audioUrl])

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
  };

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
      <audio ref={audioRef} src={audioUrl} preload="auto" />

      <div
        className={`flex items-center gap-2.5 sm:gap-3 p-2.5 sm:p-3 rounded-2xl border shadow-sm ${
          isOwn
            ? 'bg-emerald-500/10 border-emerald-300/80 text-emerald-950'
            : 'bg-white/85 border-slate-900/[0.08] text-slate-900'
        }`}
      >
        {/* Play/Pause Button */}
        <button
          type="button"
          onClick={togglePlay}
          data-testid="whatsapp-audio-play-btn"
          aria-label={isPlaying ? 'Mettre en pause' : 'Écouter le vocal'}
          className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 shadow-md transition-all active:scale-95 ${
            isOwn
              ? 'bg-emerald-600 text-white hover:bg-emerald-700'
              : 'bg-emerald-600 text-white hover:bg-emerald-700'
          }`}
        >
          {isPlaying ? (
            <PauseIcon className="w-4 h-4" />
          ) : (
            <PlayIcon className="w-4 h-4 translate-x-0.5" />
          )}
        </button>

        {/* Waveform and Progress */}
        <div className="flex-1 min-w-0">
          {/* Interactive Waveform Bar Container */}
          <div
            className="flex items-center gap-[2.5px] sm:gap-[3px] h-7 cursor-pointer px-0.5"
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
            title="Cliquez pour avancer ou reculer"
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
                  }`}
                  style={{ height: `${height}%` }}
                />
              )
            })}
          </div>

          {/* Time display and Speed Pill */}
          <div className="flex items-center justify-between text-[11px] font-mono-num text-slate-500 mt-0.5 px-0.5">
            <span className="font-medium text-slate-700">
              {isPlaying || currentTime > 0
                ? formatAudioSeconds(currentTime)
                : formatAudioSeconds(audioDuration || duration)}
            </span>

            <div className="flex items-center gap-2">
              <span className="text-[10px] text-slate-400 font-sans hidden sm:inline">
                {label}
              </span>
              <button
                type="button"
                onClick={cycleSpeed}
                title="Vitesse de lecture"
                className="px-1.5 py-0.5 rounded-md bg-white/90 border border-slate-200/80 text-[10px] font-bold text-slate-700 hover:bg-white active:scale-95 shadow-2xs"
              >
                {playbackRate}x
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
