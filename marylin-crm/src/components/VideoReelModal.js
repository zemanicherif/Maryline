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
  MARYLINE_BRAND_LOGO_URL,
  VIDEO_STYLE_PRESETS,
  buildSocialCampaignCaption,
  buildSocialVideoCaption,
  buildVideoCampaignPlan,
  buildVideoMarketingPlan,
  generateFallbackFashionCampaignHooks,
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
  catalogProducts = [],
  brand = {},
  onClose,
}) {
  const previewCanvasRef = useRef(null)
  const rafRef = useRef(null)
  const lastFrameTimeRef = useRef(0)
  const elapsedRef = useRef(0)

  const [styleId, setStyleId] = useState('editorial')
  const [selectedProductIds, setSelectedProductIds] = useState(
    product?.id == null ? [] : [String(product.id)]
  )
  const [hookText, setHookText] = useState('')
  const [hookSuggestions, setHookSuggestions] = useState([])
  const [loadingHooks, setLoadingHooks] = useState(false)
  const [hookError, setHookError] = useState('')
  const [playing, setPlaying] = useState(true)
  const [loadedImages, setLoadedImages] = useState({})
  const [imagesReady, setImagesReady] = useState(false)
  const [musicMode, setMusicMode] = useState('studio')
  const [musicFile, setMusicFile] = useState(null)
  const [musicFileUrl, setMusicFileUrl] = useState('')
  const [musicError, setMusicError] = useState('')

  const [exporting, setExporting] = useState(false)
  const [exportProgress, setExportProgress] = useState(0)
  const [exportError, setExportError] = useState('')
  const [exportedVideo, setExportedVideo] = useState(null) // { url, filename, extension }
  const [copiedCaption, setCopiedCaption] = useState(false)

  const availableProducts = useMemo(() => {
    const items = Array.isArray(catalogProducts) ? catalogProducts : []
    if (!product || items.some((item) => String(item.id) === String(product.id))) return items
    return [product, ...items]
  }, [catalogProducts, product])

  const selectedProducts = useMemo(
    () => availableProducts.filter((item) => selectedProductIds.includes(String(item.id))),
    [availableProducts, selectedProductIds]
  )
  const selectedProductKey = selectedProducts.map((item) => String(item.id)).join('|')
  const activeProduct = selectedProducts[0] || product
  const resolvedBrandLogoUrl =
    String(brand?.logoUrl || '').trim() ||
    (String(brand?.boutiqueName || 'MARYLINE').trim().toUpperCase() === 'MARYLINE'
      ? MARYLINE_BRAND_LOGO_URL
      : '')

  useEffect(() => {
    if (!product) return undefined
    const defaults = generateFallbackFashionHooks(product)
    setSelectedProductIds([String(product.id)])
    setHookSuggestions(defaults)
    setHookText(defaults[0] || '')
    setHookError('')
    setExportError('')
    setExportProgress(0)
    setPlaying(true)
    setMusicMode('studio')
    setMusicFile(null)
    setMusicError('')
    elapsedRef.current = 0
    setExportedVideo((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url)
      return null
    })
  }, [product?.id])

  useEffect(() => {
    if (selectedProducts.length === 0) {
      setLoadedImages({})
      setImagesReady(false)
      return undefined
    }

    let cancelled = false
    setImagesReady(false)
    const urls = Array.from(
      new Set([
        ...selectedProducts.flatMap((item) =>
          (Array.isArray(item.photos) ? item.photos : [])
            .map((photo) => String(photo?.url || '').trim())
            .filter(Boolean)
        ),
        ...(resolvedBrandLogoUrl ? [resolvedBrandLogoUrl] : []),
      ])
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
  }, [selectedProductKey, resolvedBrandLogoUrl])

  useEffect(() => {
    if (!musicFile) {
      setMusicFileUrl('')
      return undefined
    }

    const url = URL.createObjectURL(musicFile)
    setMusicFileUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [musicFile])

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
    () => {
      if (selectedProducts.length === 0) return null
      const options = {
        styleId,
        hookText,
        boutiqueName: brand?.boutiqueName || 'MARYLINE',
        boutiqueSubtitle: brand?.boutiqueSubtitle || 'FP ONLINE STORE',
        businessPhone: brand?.businessPhone || '',
        brandLogoUrl: resolvedBrandLogoUrl,
      }
      return selectedProducts.length > 1
        ? buildVideoCampaignPlan(selectedProducts, options)
        : buildVideoMarketingPlan(selectedProducts[0], options)
    },
    [selectedProducts, styleId, hookText, brand?.boutiqueName, brand?.boutiqueSubtitle, brand?.businessPhone, resolvedBrandLogoUrl]
  )

  const socialCaption = useMemo(
    () => (
      selectedProducts.length > 1
        ? buildSocialCampaignCaption(selectedProducts, brand, hookText)
        : activeProduct
          ? buildSocialVideoCaption(activeProduct, brand, hookText)
          : ''
    ),
    [selectedProducts, activeProduct, brand, hookText]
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
    if (!activeProduct || loadingHooks) return
    setLoadingHooks(true)
    setHookError('')
    try {
      const res = await authFetch('/api/ai/video-hook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(selectedProducts.length > 1
            ? {
                products: selectedProducts.map(({ name, category, price, description, variants }) => ({
                  name, category, price, description, variants,
                })),
              }
            : { product: activeProduct }),
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Impossible de créer une accroche.')
      const hooks = Array.isArray(data.hooks) ? data.hooks : []
      if (hooks.length > 0) {
        setHookSuggestions(hooks)
        const next = hooks.find((h) => h !== hookText) || hooks[0]
        setHookText(next)
      }
    } catch (error) {
      console.error('Video hook generation failed:', error)
      setHookError(error.message || 'Impossible de créer une accroche.')
    } finally {
      setLoadingHooks(false)
    }
  }

  function toggleProductSelection(productId) {
    const id = String(productId)
    const isSelected = selectedProductIds.includes(id)
    if (isSelected && selectedProductIds.length === 1) return

    const nextIds = isSelected
      ? selectedProductIds.filter((selectedId) => selectedId !== id)
      : [...selectedProductIds, id]
    const nextProducts = availableProducts.filter((item) => nextIds.includes(String(item.id)))
    const defaults = nextProducts.length > 1
      ? generateFallbackFashionCampaignHooks(nextProducts)
      : generateFallbackFashionHooks(nextProducts[0] || product || {})

    setSelectedProductIds(nextIds)
    setHookSuggestions(defaults)
    setHookText(defaults[0] || '')
    setHookError('')
    setExportError('')
    setExportedVideo((previous) => {
      if (previous?.url) URL.revokeObjectURL(previous.url)
      return null
    })
    setPlaying(true)
    elapsedRef.current = 0
  }

  function handleMusicFileChange(event) {
    const file = event.target.files?.[0] || null
    setMusicError('')
    if (!file) {
      setMusicFile(null)
      return
    }
    if (file.size > 25 * 1024 * 1024) {
      setMusicError('Le fichier audio doit faire moins de 25 Mo.')
      setMusicFile(null)
      return
    }
    if (!file.type.startsWith('audio/') && !/\.(mp3|wav|m4a|aac|ogg)$/i.test(file.name)) {
      setMusicError('Choisis un fichier audio MP3, WAV, M4A, AAC ou OGG.')
      setMusicFile(null)
      return
    }
    setMusicFile(file)
  }

  async function handleExportVideo() {
    if (!plan || exporting) return
    setExportError('')
    setMusicError('')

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

    const chunks = []
    let recorder
    let stream
    let videoStream
    let audioContext
    let audioSource
    let recordingFinished
    const hasAudio = musicMode !== 'none'

    if (musicMode === 'upload' && !musicFile) {
      setMusicError('Ajoute un fichier audio avant de créer la vidéo.')
      return
    }

    setExporting(true)
    setExportProgress(1)
    setExportedVideo((previous) => {
      if (previous?.url) URL.revokeObjectURL(previous.url)
      return null
    })
    try {
      videoStream = offscreen.captureStream(plan.fps)
      const audioTracks = []
      if (hasAudio) {
        const AudioContextConstructor = window.AudioContext || window.webkitAudioContext
        if (!AudioContextConstructor) {
          throw new Error('Ce navigateur ne permet pas de mélanger la musique à la vidéo.')
        }

        audioContext = new AudioContextConstructor()
        const audioDestination = audioContext.createMediaStreamDestination()
        const audioData = musicMode === 'studio'
          ? await fetch('/assets/studio-music-loop.wav').then(async (response) => {
              if (!response.ok) throw new Error('La musique du studio n’a pas pu être chargée.')
              return response.arrayBuffer()
            })
          : await musicFile.arrayBuffer()
        const audioBuffer = await audioContext.decodeAudioData(audioData)
        audioSource = audioContext.createBufferSource()
        audioSource.buffer = audioBuffer
        audioSource.loop = true
        const volume = audioContext.createGain()
        volume.gain.value = 0.72
        audioSource.connect(volume)
        volume.connect(audioDestination)
        await audioContext.resume()
        audioSource.start()
        audioTracks.push(...audioDestination.stream.getAudioTracks())
      }
      stream = new MediaStream([
        ...videoStream.getVideoTracks(),
        ...audioTracks,
      ])
      const { mimeType, extension } = pickSupportedVideoMimeType(MediaRecorder, hasAudio)
      const options = {
        videoBitsPerSecond: 6_500_000,
        ...(hasAudio ? { audioBitsPerSecond: 128_000 } : {}),
        ...(mimeType ? { mimeType } : {}),
      }
      recorder = new MediaRecorder(stream, options)
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) chunks.push(event.data)
      }

      recordingFinished = new Promise((resolve, reject) => {
        recorder.onstop = () => {
          const finalType = mimeType || recorder.mimeType || 'video/webm'
          resolve(new Blob(chunks, { type: finalType }))
        }
        recorder.onerror = (event) => {
          reject(event?.error || new Error('Erreur pendant l’encodage vidéo.'))
        }
      })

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
            window.setTimeout(resolve, 180)
          }
        }
        window.requestAnimationFrame(renderStep)
      })
      recorder.stop()
      const blob = await recordingFinished
      if (!blob.size) throw new Error('La vidéo créée est vide. Essaie un autre format audio.')
      const url = URL.createObjectURL(blob)
      const videoLabel = plan.isCampaign
        ? `${plan.campaignCount}-articles`
        : toSafeSlug(plan.productName)
      const filename = `${toSafeSlug(plan.boutiqueName)}-${videoLabel}-reel.${extension}`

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
      console.error('Video export failed:', err)
      setExportError(err?.message || 'L’export de la vidéo a échoué.')
    } finally {
      if (recorder && recorder.state !== 'inactive') {
        try {
          recorder.stop()
        } catch (error) {
          console.error('Unable to stop failed video export:', error)
        }
      }
      if (audioSource) {
        try {
          audioSource.stop()
        } catch (error) {
          console.error('Unable to stop video soundtrack:', error)
        }
      }
      if (stream) {
        stream.getTracks().forEach((track) => track.stop())
      } else {
        videoStream?.getTracks().forEach((track) => track.stop())
      }
      if (audioContext && audioContext.state !== 'closed') {
        try {
          await audioContext.close()
        } catch (error) {
          console.error('Unable to close video soundtrack context:', error)
        }
      }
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
      {activeProduct && plan && (
        <motion.div
          key="video-reel-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-5 bg-slate-950/65 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label={plan.isCampaign
            ? `Studio Vidéo 9:16 pour ${selectedProducts.length} produits`
            : `Studio Vidéo 9:16 pour ${activeProduct.name}`}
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
                  {plan.isCampaign
                    ? `${selectedProducts.length} produits sélectionnés`
                    : `${activeProduct.name} · ${formatCfa(activeProduct.price)}`}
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
                      data-testid="video-reel-preview-canvas"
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

              {/* Right: Campaign controls */}
              <div className="md:col-span-7 space-y-4">
                <div className="space-y-2">
                  <div className="text-[12.5px] font-semibold text-slate-900">
                    1. Choisis les produits à présenter
                  </div>
                  <p className="text-[11.5px] text-slate-500">
                    Une image principale et le prix du catalogue seront utilisés pour chaque produit.
                  </p>
                  <div className="max-h-36 overflow-y-auto rounded-xl border border-slate-200/80 bg-white/55 divide-y divide-slate-900/[0.05] accordee-scroll">
                    {availableProducts.map((item) => {
                      const checked = selectedProductIds.includes(String(item.id))
                      return (
                        <label
                          key={item.id}
                          className="flex items-center gap-2.5 px-3 py-2 cursor-pointer hover:bg-white/70"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={exporting || (checked && selectedProducts.length === 1)}
                            onChange={() => toggleProductSelection(item.id)}
                            className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                          />
                          <span className="min-w-0 flex-1 truncate text-[12px] font-medium text-slate-800">
                            {item.name}
                          </span>
                          <span className="shrink-0 text-[11px] font-mono-num text-slate-500">
                            {formatCfa(item.price)}
                          </span>
                        </label>
                      )
                    })}
                  </div>
                </div>

                {/* 2. Style Picker */}
                <div className="space-y-2">
                  <div className="text-[12.5px] font-semibold text-slate-900">
                    2. Choisis l’ambiance visuelle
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

                {/* 3. Marketing Hook */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="video-hook-input" className="text-[12.5px] font-semibold text-slate-900">
                      3. Accroche marketing affichée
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
                    placeholder={plan.isCampaign
                      ? 'Ex. Découvrez nos nouveautés du moment'
                      : 'Ex. Lin naturel respirant · Coupe atelier'}
                    className="w-full h-9 px-3 rounded-xl liquid-glass-input text-[13px] outline-none"
                  />
                  {hookError && (
                    <p role="status" className="text-[11.5px] text-rose-700">{hookError}</p>
                  )}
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

                <div className="space-y-2">
                  <div className="text-[12.5px] font-semibold text-slate-900">
                    4. Choisis la musique (sans voix off)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {[
                      { id: 'studio', label: 'Musique du studio' },
                      { id: 'none', label: 'Sans musique' },
                      { id: 'upload', label: 'Mon morceau' },
                    ].map((option) => (
                      <label
                        key={option.id}
                        className={`flex items-center gap-2 rounded-xl border p-2.5 text-[11.5px] font-medium cursor-pointer ${
                          musicMode === option.id
                            ? 'border-emerald-600 bg-emerald-50/80 text-emerald-900'
                            : 'border-slate-200/80 bg-white/55 text-slate-700'
                        }`}
                      >
                        <input
                          type="radio"
                          name="video-music-mode"
                          value={option.id}
                          checked={musicMode === option.id}
                          disabled={exporting}
                          onChange={() => {
                            setMusicMode(option.id)
                            setMusicError('')
                          }}
                          className="text-emerald-600 focus:ring-emerald-500"
                        />
                        {option.label}
                      </label>
                    ))}
                  </div>
                  {musicMode === 'studio' && (
                    <div className="space-y-1">
                      <p className="text-[11px] text-slate-500">
                        Instrumental original du studio. Écoute-le ici avant l’export.
                      </p>
                      <audio
                        controls
                        loop
                        preload="metadata"
                        src="/assets/studio-music-loop.wav"
                        className="h-9 w-full"
                      />
                    </div>
                  )}
                  {musicMode === 'upload' && (
                    <div className="space-y-1.5">
                      <input
                        type="file"
                        accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg"
                        disabled={exporting}
                        onChange={handleMusicFileChange}
                        aria-label="Importer une musique"
                        className="block w-full text-[11.5px] text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:px-3 file:py-1.5 file:font-medium file:text-emerald-800"
                      />
                      {musicFile && musicFileUrl && (
                        <div className="space-y-1">
                          <p className="text-[11px] text-slate-500">{musicFile.name}</p>
                          <audio
                            controls
                            loop
                            preload="metadata"
                            src={musicFileUrl}
                            className="h-9 w-full"
                          />
                        </div>
                      )}
                      <p className="text-[10.5px] text-slate-500">
                        MP3, WAV, M4A, AAC ou OGG · 25 Mo maximum · utilise un morceau autorisé pour la publicité.
                      </p>
                    </div>
                  )}
                  {musicError && (
                    <p role="status" className="text-[11.5px] text-rose-700">{musicError}</p>
                  )}
                </div>

                {/* 5. Export & Share */}
                <div className="p-4 rounded-2xl liquid-glass-card space-y-3">
                  <div className="text-[12.5px] font-semibold text-slate-900">
                    5. Créer la vidéo publicitaire
                  </div>
                  <p className="text-[12px] text-slate-600">
                    {plan.isCampaign
                      ? `Montage de ${plan.campaignCount} produits, avec leurs prix du catalogue et la signature ${plan.boutiqueName} · ${plan.boutiqueSubtitle}.`
                      : `Inclut automatiquement vos ${plan.slides.length} photo${plan.slides.length > 1 ? 's' : ''}/coloris, le tarif (${plan.priceText}), les tailles et la signature ${plan.boutiqueName} · ${plan.boutiqueSubtitle}.`}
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
                      disabled={exporting || !imagesReady || (musicMode === 'upload' && !musicFile)}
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
