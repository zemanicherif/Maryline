import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  CheckIcon,
  CloseIcon,
  DownloadIcon,
  PauseIcon,
  PlayIcon,
  SparklesIcon,
  VideoReelIcon,
  WhatsappIcon,
} from './Icons'
import {
  VIDEO_STYLE_PRESETS,
  buildSocialVideoCaption,
  buildVideoMarketingPlan,
  generateFallbackFashionHooks,
  pickSupportedVideoMimeType,
  renderVideoFrame,
} from '../lib/video-studio'
import { authFetch } from '../lib/client-auth'
import { buildWhatsappFollowUpUrl, formatCfa } from '../lib/crm-metrics'

function loadSafeImage(url) {
  return new Promise((resolve) => {
    const cleanUrl = String(url || '').trim()
    if (!cleanUrl) {
      resolve(null)
      return
    }

    const isSameOriginOrData =
      cleanUrl.startsWith('/') || cleanUrl.startsWith('data:') || cleanUrl.startsWith('blob:')

    const tryLoad = (src, useCors, onFail) => {
      const img = new Image()
      if (useCors) img.crossOrigin = 'anonymous'
      img.referrerPolicy = 'no-referrer'
      img.onload = () => resolve(img)
      img.onerror = () => onFail?.()
      img.src = src
    }

    if (isSameOriginOrData) {
      tryLoad(cleanUrl, false, () => resolve(null))
      return
    }

    // Try direct CORS first; if blocked, fallback cleanly through same-origin image proxy
    tryLoad(cleanUrl, true, () => {
      const proxyUrl = `/api/products/image-proxy?url=${encodeURIComponent(cleanUrl)}`
      tryLoad(proxyUrl, false, () => resolve(null))
    })
  })
}

function toSafeSlug(name = '') {
  return (
    String(name || 'produit')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'produit'
  )
}

export default function VideoReelModal({
  product,
  brand = {},
  onClose,
}) {
  const previewCanvasRef = useRef(null)
  const rafRef = useRef(null)
  const lastFrameTimeRef = useRef(0)
  const elapsedRef = useRef(0)

  const [styleId, setStyleId] = useState('editorial')
  const [hookText, setHookText] = useState('')
  const [hookSuggestions, setHookSuggestions] = useState([])
  const [loadingHooks, setLoadingHooks] = useState(false)
  const [playing, setPlaying] = useState(true)
  const [loadedImages, setLoadedImages] = useState({})
  const [imagesReady, setImagesReady] = useState(false)

  const [exporting, setExporting] = useState(false)
  const [exportProgress, setExportProgress] = useState(0)
  const [exportError, setExportError] = useState('')
  const [exportedVideo, setExportedVideo] = useState(null) // { url, filename, extension }
  const [copiedCaption, setCopiedCaption] = useState(false)

  useEffect(() => {
    if (!product) return undefined
    const defaults = generateFallbackFashionHooks(product)
    setHookSuggestions(defaults)
    setHookText(defaults[0] || '')
    setExportError('')
    setExportProgress(0)
    setPlaying(true)
    elapsedRef.current = 0
    setExportedVideo((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url)
      return null
    })

    let cancelled = false
    setImagesReady(false)
    const urls = Array.from(
      new Set(
        (Array.isArray(product.photos) ? product.photos : [])
          .map((p) => String(p?.url || '').trim())
          .filter(Boolean)
      )
    )

    Promise.all(urls.map(async (url) => [url, await loadSafeImage(url)])).then((entries) => {
      if (cancelled) return
      const map = {}
      for (const [url, img] of entries) {
        if (img) map[url] = img
      }
      setLoadedImages(map)
      setImagesReady(true)
    })

    return () => {
      cancelled = true
    }
  }, [product?.id])

  useEffect(() => {
    return () => {
      if (exportedVideo?.url) URL.revokeObjectURL(exportedVideo.url)
    }
  }, [exportedVideo?.url])

  useEffect(() => {
    if (!product) return undefined
    function handleKey(e) {
      if (e.key === 'Escape' && !exporting) {
        onClose?.()
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [product, exporting, onClose])

  const plan = useMemo(
    () =>
      product
        ? buildVideoMarketingPlan(product, {
            styleId,
            hookText,
            boutiqueName: brand?.boutiqueName || 'MARYLINE',
            boutiqueSubtitle: brand?.boutiqueSubtitle || 'FP ONLINE STORE',
            businessPhone: brand?.businessPhone || '',
          })
        : null,
    [product, styleId, hookText, brand?.boutiqueName, brand?.boutiqueSubtitle, brand?.businessPhone]
  )

  const socialCaption = useMemo(
    () => (product ? buildSocialVideoCaption(product, brand, hookText) : ''),
    [product, brand, hookText]
  )

  // Live 9:16 preview loop
  useEffect(() => {
    if (!plan || !previewCanvasRef.current) return undefined
    const canvas = previewCanvasRef.current
    const ctx = canvas.getContext('2d')
    if (!ctx) return undefined

    lastFrameTimeRef.current = performance.now()

    const tick = (now) => {
      const dt = Math.min(0.1, (now - lastFrameTimeRef.current) / 1000)
      lastFrameTimeRef.current = now

      if (playing) {
        elapsedRef.current = (elapsedRef.current + dt) % plan.totalDuration
      }

      renderVideoFrame(ctx, canvas.width, canvas.height, plan, elapsedRef.current, loadedImages)
      rafRef.current = window.requestAnimationFrame(tick)
    }

    rafRef.current = window.requestAnimationFrame(tick)
    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current)
    }
  }, [plan, playing, loadedImages])

  async function handleSuggestAiHook() {
    if (!product || loadingHooks) return
    setLoadingHooks(true)
    try {
      const res = await authFetch('/api/ai/video-hook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ product }),
      })
      if (res.ok) {
        const data = await res.json()
        const hooks = Array.isArray(data.hooks) ? data.hooks : []
        if (hooks.length > 0) {
          setHookSuggestions(hooks)
          const next = hooks.find((h) => h !== hookText) || hooks[0]
          setHookText(next)
        }
      }
    } finally {
      setLoadingHooks(false)
    }
  }

  async function handleExportVideo() {
    if (!plan || exporting) return
    setExportError('')

    const offscreen = document.createElement('canvas')
    offscreen.width = plan.width // 1080
    offscreen.height = plan.height // 1920
    const ctx = offscreen.getContext('2d')

    if (!ctx || typeof offscreen.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
      setExportError(
        'Votre navigateur ne supporte pas encore l’export vidéo direct. Utilisez Google Chrome ou Microsoft Edge à jour.'
      )
      return
    }

    const { mimeType, extension } = pickSupportedVideoMimeType(MediaRecorder)
    const chunks = []
    let recorder

    try {
      const stream = offscreen.captureStream(plan.fps)
      const options = {
        videoBitsPerSecond: 6_500_000,
        ...(mimeType ? { mimeType } : {}),
      }
      recorder = new MediaRecorder(stream, options)
    } catch (err) {
      setExportError(`Impossible de démarrer l’export vidéo : ${err?.message || 'erreur navigateur'}`)
      return
    }

    setExporting(true)
    setExportProgress(1)

    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        chunks.push(event.data)
      }
    }

    const recordingFinished = new Promise((resolve, reject) => {
      recorder.onstop = () => {
        const finalType = mimeType || 'video/webm'
        const blob = new Blob(chunks, { type: finalType })
        resolve(blob)
      }
      recorder.onerror = (event) => {
        reject(event?.error || new Error('Erreur pendant l’encodage vidéo.'))
      }
    })

    // Draw initial frame before starting recorder
    renderVideoFrame(ctx, offscreen.width, offscreen.height, plan, 0, loadedImages)
    recorder.start(250)

    const startTime = performance.now()
    const totalMs = plan.totalDuration * 1000

    await new Promise((resolve) => {
      const renderStep = (now) => {
        const elapsedMs = now - startTime
        const elapsedSec = Math.min(plan.totalDuration, elapsedMs / 1000)
        renderVideoFrame(ctx, offscreen.width, offscreen.height, plan, elapsedSec, loadedImages)
        setExportProgress(Math.min(99, Math.round((elapsedMs / totalMs) * 100)))

        if (elapsedMs < totalMs) {
          window.requestAnimationFrame(renderStep)
        } else {
          // Hold final CTA frame briefly for clean ending
          window.setTimeout(resolve, 180)
        }
      }
      window.requestAnimationFrame(renderStep)
    })

    try {
      recorder.stop()
      const blob = await recordingFinished
      const url = URL.createObjectURL(blob)
      const filename = `${toSafeSlug(plan.boutiqueName)}-${toSafeSlug(plan.productName)}-reel.${extension}`

      setExportedVideo((prev) => {
        if (prev?.url) URL.revokeObjectURL(prev.url)
        return { url, filename, extension }
      })
      setExportProgress(100)

      // Auto-trigger download so it takes zero extra clicks
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = filename
      document.body.appendChild(anchor)
      anchor.click()
      document.body.removeChild(anchor)
    } catch (err) {
      setExportError(err?.message || 'L’export de la vidéo a échoué.')
    } finally {
      setExporting(false)
    }
  }

  async function handleCopyCaption() {
    if (!socialCaption || typeof navigator === 'undefined' || !navigator.clipboard) return
    try {
      await navigator.clipboard.writeText(socialCaption)
      setCopiedCaption(true)
      window.setTimeout(() => setCopiedCaption(false), 2400)
    } catch {
      // Ignore clipboard failures
    }
  }

  if (typeof document === 'undefined') return null

  return createPortal(
    <AnimatePresence>
      {product && plan && (
        <motion.div
          key="video-reel-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-5 bg-slate-950/65 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label={`Studio Vidéo 9:16 pour ${product.name}`}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !exporting) onClose?.()
          }}
        >
          <motion.div
            key="video-reel-panel"
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            className="w-full max-w-4xl max-h-[92vh] overflow-y-auto accordee-scroll liquid-glass-modal rounded-2xl p-4 sm:p-6 space-y-5"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-emerald-700">
                  <VideoReelIcon className="w-3.5 h-3.5" />
                  <span>Studio Vidéo 9:16 · Reels, TikTok & Statut WhatsApp</span>
                </div>
                <h2 className="text-[17px] sm:text-[18px] font-semibold text-slate-900 truncate mt-0.5">
                  {product.name} · {formatCfa(product.price)}
                </h2>
              </div>

              <button
                type="button"
                disabled={exporting}
                onClick={() => onClose?.()}
                aria-label="Fermer le studio vidéo"
                className="w-8 h-8 rounded-lg liquid-glass-pill text-slate-700 hover:bg-white flex items-center justify-center shrink-0 disabled:opacity-50"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
              {/* Left: Live 9:16 Preview Phone Stage */}
              <div className="md:col-span-5 flex flex-col items-center gap-3">
                <div className="relative w-full max-w-[270px] aspect-[9/16] rounded-[28px] overflow-hidden border-[3px] border-white/80 shadow-2xl bg-slate-950">
                  {exportedVideo ? (
                    <video
                      src={exportedVideo.url}
                      controls
                      autoPlay
                      loop
                      playsInline
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <canvas
                      ref={previewCanvasRef}
                      width={540}
                      height={960}
                      className="w-full h-full object-cover"
                    />
                  )}

                  {!imagesReady && (
                    <div className="absolute inset-0 bg-slate-950/40 backdrop-blur-sm flex items-center justify-center text-[12px] font-medium text-white">
                      Préparation des photos…
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {!exportedVideo ? (
                    <button
                      type="button"
                      onClick={() => setPlaying((p) => !p)}
                      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg liquid-glass-pill text-[12px] font-medium text-slate-800"
                    >
                      {playing ? (
                        <>
                          <PauseIcon className="w-3.5 h-3.5" />
                          <span>Pause aperçu</span>
                        </>
                      ) : (
                        <>
                          <PlayIcon className="w-3.5 h-3.5" />
                          <span>Lire aperçu</span>
                        </>
                      )}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setExportedVideo((prev) => {
                          if (prev?.url) URL.revokeObjectURL(prev.url)
                          return null
                        })
                        setPlaying(true)
                      }}
                      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg liquid-glass-pill text-[12px] font-medium text-slate-800"
                    >
                      Revenir à l’éditeur
                    </button>
                  )}
                  <span className="text-[11.5px] font-mono-num text-slate-500">
                    {plan.totalDuration}s · 1080×1920
                  </span>
                </div>
              </div>

              {/* Right: Simple 3-step controls */}
              <div className="md:col-span-7 space-y-4">
                {/* 1. Style Picker */}
                <div className="space-y-2">
                  <div className="text-[12.5px] font-semibold text-slate-900">
                    1. Choisis l’ambiance visuelle
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {VIDEO_STYLE_PRESETS.map((preset) => {
                      const active = styleId === preset.id
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          disabled={exporting}
                          onClick={() => setStyleId(preset.id)}
                          className={`p-2.5 rounded-xl border text-left transition-all ${
                            active
                              ? 'border-emerald-600 bg-emerald-50/80 ring-2 ring-emerald-500/20'
                              : 'border-slate-200/80 bg-white/55 hover:bg-white/80'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className="w-4 h-4 rounded-full border border-white shadow-sm shrink-0"
                              style={{
                                background: `linear-gradient(135deg, ${preset.bgTop}, ${preset.accent})`,
                              }}
                            />
                            <span className="text-[12px] font-semibold text-slate-900 truncate">
                              {preset.name}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-1 line-clamp-2">
                            {preset.tagline}
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* 2. Marketing Hook */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="video-hook-input" className="text-[12.5px] font-semibold text-slate-900">
                      2. Accroche marketing affichée
                    </label>
                    <button
                      type="button"
                      disabled={loadingHooks || exporting}
                      onClick={handleSuggestAiHook}
                      className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg liquid-glass-pill text-[11.5px] font-medium text-emerald-700 hover:text-emerald-900 disabled:opacity-50"
                    >
                      <SparklesIcon className="w-3.5 h-3.5" />
                      <span>{loadingHooks ? 'Création…' : 'Idée d’accroche'}</span>
                    </button>
                  </div>
                  <input
                    id="video-hook-input"
                    value={hookText}
                    disabled={exporting}
                    maxLength={70}
                    onChange={(e) => setHookText(e.target.value)}
                    placeholder="Ex. Lin naturel respirant · Coupe atelier"
                    className="w-full h-9 px-3 rounded-xl liquid-glass-input text-[13px] outline-none"
                  />
                  {hookSuggestions.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {hookSuggestions.map((suggestion) => (
                        <button
                          key={suggestion}
                          type="button"
                          disabled={exporting}
                          onClick={() => setHookText(suggestion)}
                          className={`text-[11px] px-2.5 py-1 rounded-full border transition-colors ${
                            hookText === suggestion
                              ? 'border-emerald-600 bg-emerald-50/90 text-emerald-800 font-medium'
                              : 'border-slate-200 bg-white/55 text-slate-600 hover:bg-white'
                          }`}
                        >
                          {suggestion}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* 3. Export & Share */}
                <div className="p-4 rounded-2xl liquid-glass-card space-y-3">
                  <div className="text-[12.5px] font-semibold text-slate-900">
                    3. Exporter & publier en 1 clic
                  </div>
                  <p className="text-[12px] text-slate-600">
                    Inclut automatiquement vos {plan.slides.length} photo{plan.slides.length > 1 ? 's' : ''}/coloris, le tarif ({plan.priceText}), les tailles et la signature {plan.boutiqueName} · {plan.boutiqueSubtitle}.
                  </p>

                  {exporting && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11.5px] font-medium text-emerald-700">
                        <span>Création de la vidéo HD 9:16 en cours…</span>
                        <span className="font-mono-num">{exportProgress}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-200/70 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-150"
                          style={{ width: `${exportProgress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {exportError && (
                    <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-[12px] text-red-700">
                      {exportError}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={exporting}
                      onClick={handleExportVideo}
                      data-testid="video-reel-export-btn"
                      className="inline-flex items-center gap-2 h-10 px-4 rounded-xl liquid-glass-btn-primary text-white text-[13px] font-semibold disabled:opacity-60"
                    >
                      <DownloadIcon className="w-4 h-4" />
                      <span>
                        {exporting
                          ? `Rendu en cours (${exportProgress}%)…`
                          : exportedVideo
                            ? 'Télécharger à nouveau'
                            : 'Créer et télécharger la vidéo'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleCopyCaption}
                      className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl liquid-glass-pill text-[12.5px] font-medium text-slate-800"
                    >
                      {copiedCaption ? (
                        <>
                          <CheckIcon className="w-4 h-4 text-emerald-600" />
                          <span>Légende copiée !</span>
                        </>
                      ) : (
                        <span>Copier la légende</span>
                      )}
                    </button>

                    <a
                      href={buildWhatsappFollowUpUrl(brand?.businessPhone || '', socialCaption) || `https://wa.me/?text=${encodeURIComponent(socialCaption)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[12.5px] font-medium transition-colors"
                    >
                      <WhatsappIcon className="w-4 h-4" />
                      <span>WhatsApp</span>
                    </a>
                  </div>

                  {exportedVideo && (
                    <div className="text-[11.5px] font-medium text-emerald-700 flex items-center gap-1.5 pt-1">
                      <CheckIcon className="w-3.5 h-3.5" />
                      <span>
                        Vidéo prête ({exportedVideo.filename}) — téléchargée sur votre appareil !
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  )
}
