import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import CrmShell from '../components/CrmShell'
import { SkeletonBlock } from '../components/LiquidSkeleton'
import {
  CheckIcon,
  CloseIcon,
  CopyIcon,
  DownloadIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  SparklesIcon,
  StarIcon,
  TrashIcon,
  WhatsappIcon,
} from '../components/Icons'
import { authFetch } from '../lib/client-auth'
import { formatCfa, formatCompactCfa } from '../lib/crm-metrics'
import {
  ORGANIC_ANGLES,
  ORGANIC_PLATFORMS,
  ORGANIC_POST_STATUSES,
  buildOrganicScriptAndPack,
  extractAvailableProductStock,
  getOrganicAngleMeta,
  getOrganicPlatformMeta,
} from '../lib/organic-studio'
import {
  MARYLINE_BRAND_LOGO_URL,
  VIDEO_STYLE_PRESETS,
  buildVideoMarketingPlan,
  pickSupportedVideoMimeType,
  renderVideoFrame,
} from '../lib/video-studio'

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

    tryLoad(cleanUrl, true, () => {
      tryLoad(`/api/products/image-proxy?url=${encodeURIComponent(cleanUrl)}`, false, () => resolve(null))
    })
  })
}

function toSafeSlug(name = '') {
  return (
    String(name || 'contenu')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'contenu'
  )
}

export default function OrganicContentPage() {
  const previewCanvasRef = useRef(null)
  const rafRef = useRef(null)
  const lastFrameTimeRef = useRef(0)
  const elapsedRef = useRef(0)

  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState('')
  const [flashMsg, setFlashMsg] = useState('')

  const [products, setProducts] = useState([])
  const [posts, setPosts] = useState([])
  const [testimonials, setTestimonials] = useState([])
  const [workers, setWorkers] = useState([])
  const [brand, setBrand] = useState({ boutiqueName: 'MARYLINE', boutiqueSubtitle: 'FP ONLINE STORE', businessPhone: '' })
  const [benchmark, setBenchmark] = useState({ metaSpendCfa: 0, metaAvgCpaCfa: 12500, pausedChannels: [] })
  const [impact, setImpact] = useState(null)
  const [weeklyBrief, setWeeklyBrief] = useState(null)

  // Weekly Mentor IA brief state
  const [weeklyAiAnalysis, setWeeklyAiAnalysis] = useState(null)
  const [generatingWeeklyAi, setGeneratingWeeklyAi] = useState(false)
  const [weeklyAiError, setWeeklyAiError] = useState('')
  const [pausingTargetId, setPausingTargetId] = useState('')

  // Studio generator state
  const [platformId, setPlatformId] = useState('tiktok')
  const [angleId, setAngleId] = useState('testimonial_proof')
  const [selectedProductId, setSelectedProductId] = useState('')
  const [selectedTestimonialId, setSelectedTestimonialId] = useState('')
  const [styleId, setStyleId] = useState('drop')
  const [hookText, setHookText] = useState('')
  const [scriptBeats, setScriptBeats] = useState([])
  const [captionText, setCaptionText] = useState('')
  const [hashtags, setHashtags] = useState([])
  const [trackingCode, setTrackingCode] = useState('')
  const [assignedTo, setAssignedTo] = useState('Aïcha')
  const [scheduledDate, setScheduledDate] = useState(() => new Date().toISOString().slice(0, 10))

  // Preview & export state
  const [playing, setPlaying] = useState(true)
  const [loadedImages, setLoadedImages] = useState({})
  const [imagesReady, setImagesReady] = useState(false)
  const [musicMode, setMusicMode] = useState('studio')
  const [exporting, setExporting] = useState(false)
  const [exportProgress, setExportProgress] = useState(0)
  const [exportError, setExportError] = useState('')
  const [exportedVideo, setExportedVideo] = useState(null)

  // AI & Save state
  const [generatingAi, setGeneratingAi] = useState(false)
  const [aiError, setAiError] = useState('')
  const [savingPost, setSavingPost] = useState(false)
  const [copiedCaption, setCopiedCaption] = useState(false)

  // Bottom tabs & filters
  const [bottomTab, setBottomTab] = useState('weekly') // weekly | library | testimonials | roi
  const [libraryPlatformFilter, setLibraryPlatformFilter] = useState('all')

  // Testimonial quick modal
  const [testimonialModalOpen, setTestimonialModalOpen] = useState(false)
  const [tForm, setTForm] = useState({
    customerName: '',
    city: 'Ouagadougou',
    productId: '',
    rating: 5,
    quote: '',
    sourceChannel: 'whatsapp',
  })
  const [savingTestimonial, setSavingTestimonial] = useState(false)

  // Meta Ads benchmark editor
  const [editingBenchmark, setEditingBenchmark] = useState(false)
  const [metaSpendInput, setMetaSpendInput] = useState('45000')
  const [metaCpaInput, setMetaCpaInput] = useState('12500')

  const flash = useCallback((msg) => {
    setFlashMsg(msg)
    window.setTimeout(() => setFlashMsg(''), 4500)
  }, [])

  const applyStudioPack = useCallback((prod, platId, angId, testItem, brandObj, keepHook = false) => {
    if (!prod) return
    const pack = buildOrganicScriptAndPack({
      product: prod,
      platformId: platId,
      angleId: angId,
      testimonial: testItem || null,
      brand: brandObj,
    })
    setStyleId(pack.styleId)
    if (!keepHook) setHookText(pack.hook)
    setScriptBeats(pack.scriptBeats)
    setCaptionText(pack.caption)
    setHashtags(pack.hashtags)
    setTrackingCode(pack.trackingCode)
    setAiError('')
  }, [])

  const loadOrganicData = useCallback(async () => {
    setLoading(true)
    setErrorMsg('')
    try {
      const res = await authFetch('/api/organic')
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Impossible de charger le studio organique.')

      const nextProducts = Array.isArray(data.products) ? data.products : []
      const nextTestimonials = Array.isArray(data.testimonials) ? data.testimonials : []
      const nextPosts = Array.isArray(data.posts) ? data.posts : []
      const nextBrand = data.brand || { boutiqueName: 'MARYLINE', boutiqueSubtitle: 'FP ONLINE STORE', businessPhone: '' }
      const nextBenchmark = data.benchmark || { metaSpendCfa: 0, metaAvgCpaCfa: 12500 }

      setProducts(nextProducts)
      setTestimonials(nextTestimonials)
      setPosts(nextPosts)
      setWorkers(Array.isArray(data.workers) ? data.workers : [])
      setBrand(nextBrand)
      setBenchmark(nextBenchmark)
      setMetaSpendInput(String(nextBenchmark.metaSpendCfa || 0))
      setMetaCpaInput(String(nextBenchmark.metaAvgCpaCfa || 12500))
      setImpact(data.impact || null)
      setWeeklyBrief(data.weeklyBrief || null)

      if (nextProducts.length > 0) {
        const firstProd = nextProducts[0]
        const matchingTestimonial =
          nextTestimonials.find((t) => String(t.productId) === String(firstProd.id)) || nextTestimonials[0] || null
        setSelectedProductId((prev) => prev || String(firstProd.id))
        setSelectedTestimonialId((prev) => prev || (matchingTestimonial ? String(matchingTestimonial.id) : ''))
        setTForm((prev) => ({ ...prev, productId: prev.productId || String(firstProd.id) }))
        applyStudioPack(firstProd, 'tiktok', 'testimonial_proof', matchingTestimonial, nextBrand)
      }
    } catch (err) {
      setErrorMsg(err.message || 'Erreur lors du chargement.')
    } finally {
      setLoading(false)
    }
  }, [applyStudioPack])

  useEffect(() => {
    loadOrganicData()
  }, [loadOrganicData])

  const activeProduct = useMemo(
    () => products.find((p) => String(p.id) === String(selectedProductId)) || products[0] || null,
    [products, selectedProductId]
  )

  const activeTestimonial = useMemo(
    () => testimonials.find((t) => String(t.id) === String(selectedTestimonialId)) || null,
    [testimonials, selectedTestimonialId]
  )

  const activePlatform = useMemo(() => getOrganicPlatformMeta(platformId), [platformId])
  const activeAngle = useMemo(() => getOrganicAngleMeta(angleId), [angleId])

  const whatsappPreviewPack = useMemo(() => {
    if (!activeProduct) return null
    return buildOrganicScriptAndPack({
      product: activeProduct,
      platformId,
      angleId,
      testimonial: activeTestimonial,
      brand,
      customHook: hookText,
    })
  }, [activeProduct, platformId, angleId, activeTestimonial, brand, hookText])

  function handleSelectPlatform(nextPlatId) {
    setPlatformId(nextPlatId)
    applyStudioPack(activeProduct, nextPlatId, angleId, activeTestimonial, brand)
  }

  function handleSelectAngle(nextAngleId) {
    setAngleId(nextAngleId)
    applyStudioPack(activeProduct, platformId, nextAngleId, activeTestimonial, brand)
  }

  function handleSelectProduct(nextProdId) {
    setSelectedProductId(nextProdId)
    const nextProd = products.find((p) => String(p.id) === String(nextProdId)) || null
    const matchingTest = testimonials.find((t) => String(t.productId) === String(nextProdId)) || null
    setSelectedTestimonialId(matchingTest ? String(matchingTest.id) : '')
    applyStudioPack(nextProd, platformId, angleId, matchingTest, brand)
  }

  function handleSelectTestimonial(nextTestId) {
    setSelectedTestimonialId(nextTestId)
    const nextTest = testimonials.find((t) => String(t.id) === String(nextTestId)) || null
    applyStudioPack(activeProduct, platformId, angleId, nextTest, brand)
  }

  // Load images for live 9:16 preview & export
  const resolvedBrandLogoUrl =
    String(brand?.boutiqueName || 'MARYLINE').trim().toUpperCase() === 'MARYLINE'
      ? MARYLINE_BRAND_LOGO_URL
      : ''

  useEffect(() => {
    if (!activeProduct) {
      setLoadedImages({})
      setImagesReady(false)
      return undefined
    }
    let cancelled = false
    setImagesReady(false)
    const urls = Array.from(
      new Set([
        ...(Array.isArray(activeProduct.photos) ? activeProduct.photos : [])
          .map((p) => String(p?.url || '').trim())
          .filter(Boolean),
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
  }, [activeProduct, resolvedBrandLogoUrl])

  const videoPlan = useMemo(() => {
    if (!activeProduct) return null
    return buildVideoMarketingPlan(activeProduct, {
      styleId,
      hookText: hookText || whatsappPreviewPack?.hook || '',
      boutiqueName: brand?.boutiqueName || 'MARYLINE',
      boutiqueSubtitle: brand?.boutiqueSubtitle || 'FP ONLINE STORE',
      businessPhone: brand?.businessPhone || '',
      brandLogoUrl: resolvedBrandLogoUrl,
      trackingCode: trackingCode || whatsappPreviewPack?.trackingCode || '',
      testimonial: activeTestimonial
        ? {
            quote: activeTestimonial.quote,
            customerName: activeTestimonial.customerName,
            city: activeTestimonial.city,
            rating: activeTestimonial.rating,
          }
        : null,
    })
  }, [
    activeProduct,
    styleId,
    hookText,
    whatsappPreviewPack?.hook,
    whatsappPreviewPack?.trackingCode,
    brand,
    resolvedBrandLogoUrl,
    trackingCode,
    activeTestimonial,
  ])

  useEffect(() => {
    if (!videoPlan || !previewCanvasRef.current) return undefined
    const canvas = previewCanvasRef.current
    const ctx = canvas.getContext('2d')
    if (!ctx) return undefined

    // Render current frame immediately
    renderVideoFrame(ctx, canvas.width, canvas.height, videoPlan, elapsedRef.current, loadedImages)
    if (!playing) return undefined

    const frameIntervalMs = 1000 / 24
    lastFrameTimeRef.current = performance.now()
    let lastDrawTime = lastFrameTimeRef.current

    const tick = (now) => {
      if (!document.hidden && now - lastDrawTime >= frameIntervalMs) {
        const dt = Math.min(0.15, (now - lastDrawTime) / 1000)
        lastDrawTime = now
        elapsedRef.current = (elapsedRef.current + dt) % videoPlan.totalDuration
        renderVideoFrame(ctx, canvas.width, canvas.height, videoPlan, elapsedRef.current, loadedImages)
      }
      rafRef.current = window.requestAnimationFrame(tick)
    }

    rafRef.current = window.requestAnimationFrame(tick)
    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current)
    }
  }, [videoPlan, playing, loadedImages])

  useEffect(() => {
    return () => {
      if (exportedVideo?.url) URL.revokeObjectURL(exportedVideo.url)
    }
  }, [exportedVideo?.url])

  async function handleGenerateWithGemini() {
    if (!activeProduct || generatingAi) return
    setGeneratingAi(true)
    setAiError('')
    try {
      const res = await authFetch('/api/ai/organic-content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product: activeProduct,
          platformId,
          angleId,
          testimonial: activeTestimonial,
          trackingCode,
          boutiqueName: brand?.boutiqueName || 'MARYLINE',
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Génération Gemini indisponible.')
      if (data.generated) {
        setHookText(data.generated.hook || hookText)
        if (Array.isArray(data.generated.scriptBeats) && data.generated.scriptBeats.length > 0) {
          setScriptBeats(data.generated.scriptBeats)
        }
        if (data.generated.caption) setCaptionText(data.generated.caption)
        if (Array.isArray(data.generated.hashtags)) setHashtags(data.generated.hashtags)
        flash('Script et légende affinés par Gemini IA.')
      }
    } catch (err) {
      setAiError(err.message || 'Impossible de contacter Gemini IA.')
    } finally {
      setGeneratingAi(false)
    }
  }

  async function handleSavePost(status = 'pret') {
    if (!activeProduct || savingPost) return
    setSavingPost(true)
    try {
      const res = await authFetch('/api/organic', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: `${activePlatform.label} · ${activeProduct.name}`,
          platform: platformId,
          angle: angleId,
          productId: activeProduct.id,
          productName: activeProduct.name,
          productPrice: activeProduct.price,
          testimonialId: activeTestimonial?.id || null,
          testimonialQuote: activeTestimonial?.quote || '',
          testimonialAuthor: activeTestimonial
            ? `${activeTestimonial.customerName} · ${activeTestimonial.city}`
            : '',
          hook: hookText,
          scriptBeats,
          caption: captionText,
          hashtags,
          trackingCode,
          styleId,
          status,
          assignedTo,
          scheduledDate,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Enregistrement impossible.')
      setPosts(data.posts || [])
      setImpact(data.impact || impact)
      setWeeklyBrief(data.weeklyBrief || weeklyBrief)
      flash(`Contenu enregistré dans la bibliothèque (${trackingCode}).`)
    } catch (err) {
      setErrorMsg(err.message || 'Erreur lors de la sauvegarde.')
    } finally {
      setSavingPost(false)
    }
  }

  async function handleCreateTestimonial(e) {
    e.preventDefault()
    if (savingTestimonial) return
    setSavingTestimonial(true)
    try {
      const res = await authFetch('/api/organic', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_testimonial',
          ...tForm,
          productId: tForm.productId ? Number(tForm.productId) : activeProduct?.id || null,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Impossible d’ajouter le témoignage.')
      setTestimonials(data.testimonials || [])
      setImpact(data.impact || impact)
      setWeeklyBrief(data.weeklyBrief || weeklyBrief)
      if (data.testimonial) {
        setSelectedTestimonialId(String(data.testimonial.id))
        const targetProd = products.find((p) => String(p.id) === String(data.testimonial.productId)) || activeProduct
        if (targetProd) {
          setSelectedProductId(String(targetProd.id))
          applyStudioPack(targetProd, platformId, 'testimonial_proof', data.testimonial, brand)
          setAngleId('testimonial_proof')
        }
      }
      setTestimonialModalOpen(false)
      setTForm({
        customerName: '',
        city: 'Ouagadougou',
        productId: String(activeProduct?.id || ''),
        rating: 5,
        quote: '',
        sourceChannel: 'whatsapp',
      })
      flash('Témoignage client vérifié ajouté et injecté dans la vidéo.')
    } catch (err) {
      setErrorMsg(err.message || 'Erreur lors de l’ajout du témoignage.')
    } finally {
      setSavingTestimonial(false)
    }
  }

  async function handleUpdatePost(id, updates) {
    try {
      const res = await authFetch('/api/organic', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, ...updates }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Mise à jour impossible.')
      setPosts(data.posts || [])
      setImpact(data.impact || impact)
      setWeeklyBrief(data.weeklyBrief || weeklyBrief)
    } catch (err) {
      setErrorMsg(err.message || 'Erreur lors de la mise à jour.')
    }
  }

  async function handleDeletePost(id) {
    try {
      const res = await authFetch('/api/organic', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Suppression impossible.')
      setPosts(data.posts || [])
      setImpact(data.impact || impact)
      setWeeklyBrief(data.weeklyBrief || weeklyBrief)
      flash('Contenu supprimé.')
    } catch (err) {
      setErrorMsg(err.message || 'Erreur lors de la suppression.')
    }
  }

  async function handleDeleteTestimonial(id) {
    try {
      const res = await authFetch('/api/organic', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete_testimonial', id }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Suppression impossible.')
      setTestimonials(data.testimonials || [])
      setImpact(data.impact || impact)
      setWeeklyBrief(data.weeklyBrief || weeklyBrief)
      if (String(selectedTestimonialId) === String(id)) {
        setSelectedTestimonialId('')
      }
      flash('Témoignage supprimé.')
    } catch (err) {
      setErrorMsg(err.message || 'Erreur lors de la suppression.')
    }
  }

  async function handleSaveBenchmark(e) {
    e.preventDefault()
    try {
      const res = await authFetch('/api/organic', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_benchmark',
          metaSpendCfa: Number(metaSpendInput) || 0,
          metaAvgCpaCfa: Number(metaCpaInput) || 12500,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Mise à jour impossible.')
      setBenchmark(data.benchmark || benchmark)
      setImpact(data.impact || impact)
      setWeeklyBrief(data.weeklyBrief || weeklyBrief)
      setEditingBenchmark(false)
      flash('Référentiel Meta Ads mis à jour.')
    } catch (err) {
      setErrorMsg(err.message || 'Erreur lors de la mise à jour.')
    }
  }

  function handleClonePresetInStudio(preset, label = 'Format gagnant') {
    if (!preset) return
    const targetProd = products.find((p) => String(p.id) === String(preset.productId)) || activeProduct
    const targetPlatform = preset.platformId || platformId
    const targetAngle = preset.angleId || angleId
    const matchingTest =
      testimonials.find((t) => targetProd && String(t.productId) === String(targetProd.id)) ||
      activeTestimonial ||
      testimonials[0] ||
      null

    if (targetProd) setSelectedProductId(String(targetProd.id))
    setPlatformId(targetPlatform)
    setAngleId(targetAngle)
    if (matchingTest) setSelectedTestimonialId(String(matchingTest.id))
    applyStudioPack(targetProd, targetPlatform, targetAngle, matchingTest, brand)
    if (preset.hook) {
      setHookText(preset.hook)
    }
    elapsedRef.current = 0
    window.scrollTo({ top: 0, behavior: 'smooth' })
    flash(`« ${label} » cloné dans le studio — prêt à tourner ou exporter.`)
  }

  async function handleToggleBlockerPause(blocker) {
    if (!blocker?.pauseTarget || pausingTargetId) return
    setPausingTargetId(blocker.id)
    try {
      const payloadBody =
        blocker.pauseTarget.type === 'channel'
          ? { action: 'toggle_pause_channel', channelKey: blocker.pauseTarget.channelKey }
          : { id: blocker.pauseTarget.postId, status: blocker.isPaused ? 'publie' : 'en_pause' }
      const res = await authFetch('/api/organic', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payloadBody),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Action impossible.')
      if (data.posts) setPosts(data.posts)
      if (data.benchmark) setBenchmark(data.benchmark)
      if (data.impact) setImpact(data.impact)
      if (data.weeklyBrief) setWeeklyBrief(data.weeklyBrief)
      flash(blocker.isPaused ? `« ${blocker.title} » réactivé.` : `« ${blocker.title} » mis en pause.`)
    } catch (err) {
      setErrorMsg(err.message || 'Impossible de modifier le statut.')
    } finally {
      setPausingTargetId('')
    }
  }

  async function handleAnalyzeWeeklyWithMentor() {
    if (generatingWeeklyAi) return
    setGeneratingWeeklyAi(true)
    setWeeklyAiError('')
    try {
      const res = await authFetch('/api/ai/organic-weekly-brief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Analyse Mentor IA indisponible.')
      setWeeklyAiAnalysis(data.analysis || null)
      flash('Bilan hebdomadaire analysé par le Mentor IA.')
    } catch (err) {
      setWeeklyAiError(err.message || 'Impossible de joindre le Mentor IA.')
    } finally {
      setGeneratingWeeklyAi(false)
    }
  }

  function handleLoadPostInStudio(post) {
    if (!post) return
    const prod = products.find((p) => String(p.id) === String(post.productId)) || activeProduct
    if (prod) setSelectedProductId(String(prod.id))
    setPlatformId(post.platform || 'tiktok')
    setAngleId(post.angle || 'testimonial_proof')
    setSelectedTestimonialId(post.testimonialId ? String(post.testimonialId) : '')
    setStyleId(post.styleId || 'editorial')
    setHookText(post.hook || '')
    setScriptBeats(Array.isArray(post.scriptBeats) ? post.scriptBeats : [])
    setCaptionText(post.caption || '')
    setHashtags(Array.isArray(post.hashtags) ? post.hashtags : [])
    setTrackingCode(post.trackingCode || '')
    setAssignedTo(post.assignedTo || 'Aïcha')
    setScheduledDate(post.scheduledDate || new Date().toISOString().slice(0, 10))
    elapsedRef.current = 0
    setPlaying(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
    flash(`Contenu « ${post.trackingCode || post.title} » chargé dans le studio.`)
  }

  async function handleCopyPack() {
    const text = [captionText, '', whatsappPreviewPack?.whatsappUrl ? `Lien WhatsApp direct : ${whatsappPreviewPack.whatsappUrl}` : '']
      .filter(Boolean)
      .join('\n')
    try {
      await navigator.clipboard.writeText(text)
      setCopiedCaption(true)
      window.setTimeout(() => setCopiedCaption(false), 2400)
    } catch {
      setCopiedCaption(false)
    }
  }

  async function handleExportVideo() {
    if (!videoPlan || exporting) return
    setExportError('')

    const offscreen = document.createElement('canvas')
    offscreen.width = videoPlan.width
    offscreen.height = videoPlan.height
    const ctx = offscreen.getContext('2d')

    if (!ctx || typeof offscreen.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
      setExportError('Votre navigateur ne supporte pas l’export vidéo direct. Utilisez Chrome ou Edge à jour.')
      return
    }

    const chunks = []
    let recorder
    let stream
    let videoStream
    let audioContext
    let audioSource
    const hasAudio = musicMode === 'studio'

    setExporting(true)
    setExportProgress(1)
    setExportedVideo((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url)
      return null
    })

    try {
      videoStream = offscreen.captureStream(videoPlan.fps)
      const audioTracks = []
      if (hasAudio) {
        const AudioContextCtor = window.AudioContext || window.webkitAudioContext
        if (AudioContextCtor) {
          audioContext = new AudioContextCtor()
          const audioDestination = audioContext.createMediaStreamDestination()
          const audioData = await fetch('/assets/studio-music-loop.wav').then(async (r) => {
            if (!r.ok) throw new Error('Audio studio indisponible.')
            return r.arrayBuffer()
          })
          const audioBuffer = await audioContext.decodeAudioData(audioData)
          audioSource = audioContext.createBufferSource()
          audioSource.buffer = audioBuffer
          audioSource.loop = true
          const gain = audioContext.createGain()
          gain.gain.value = 0.72
          audioSource.connect(gain)
          gain.connect(audioDestination)
          await audioContext.resume()
          audioSource.start()
          audioTracks.push(...audioDestination.stream.getAudioTracks())
        }
      }

      stream = new MediaStream([...videoStream.getVideoTracks(), ...audioTracks])
      const { mimeType, extension } = pickSupportedVideoMimeType(MediaRecorder, audioTracks.length > 0)
      recorder = new MediaRecorder(stream, {
        videoBitsPerSecond: 6_500_000,
        ...(audioTracks.length > 0 ? { audioBitsPerSecond: 128_000 } : {}),
        ...(mimeType ? { mimeType } : {}),
      })
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data)
      }

      const recordingFinished = new Promise((resolve) => {
        recorder.onstop = () => {
          const blob = new Blob(chunks, { type: mimeType || 'video/webm' })
          const url = URL.createObjectURL(blob)
          const filename = `maryline-${platformId}-${toSafeSlug(activeProduct?.name)}.${extension}`
          setExportedVideo({ url, filename, extension })
          const a = document.createElement('a')
          a.href = url
          a.download = filename
          document.body.appendChild(a)
          a.click()
          document.body.removeChild(a)
          resolve()
        }
      })

      recorder.start(200)
      const totalMs = videoPlan.totalDuration * 1000
      const frameInterval = 1000 / videoPlan.fps
      const startedAt = performance.now()
      let nextFrameAt = startedAt

      await new Promise((resolve) => {
        const step = () => {
          const now = performance.now()
          const elapsedMs = now - startedAt
          if (now >= nextFrameAt || elapsedMs >= totalMs) {
            renderVideoFrame(
              ctx,
              videoPlan.width,
              videoPlan.height,
              videoPlan,
              Math.min(videoPlan.totalDuration, elapsedMs / 1000),
              loadedImages
            )
            nextFrameAt = now + frameInterval
            setExportProgress(Math.min(99, Math.max(1, Math.round((elapsedMs / totalMs) * 100))))
          }
          if (elapsedMs >= totalMs) {
            resolve()
            return
          }
          window.setTimeout(step, 16)
        }
        step()
      })

      if (recorder.state !== 'inactive') recorder.stop()
      await recordingFinished
      setExportProgress(100)
    } catch (err) {
      setExportError(err.message || 'Impossible d’exporter la vidéo.')
    } finally {
      try { audioSource?.stop() } catch {}
      try { await audioContext?.close() } catch {}
      try { stream?.getTracks().forEach((t) => t.stop()) } catch {}
      setExporting(false)
    }
  }

  const filteredPosts = useMemo(() => {
    if (libraryPlatformFilter === 'all') return posts
    return posts.filter((p) => p.platform === libraryPlatformFilter)
  }, [posts, libraryPlatformFilter])

  const inputClass =
    'w-full h-9 px-3 rounded-xl liquid-glass-input text-[13px] text-slate-900 dark:text-slate-100 outline-none'

  return (
    <CrmShell active="organic" breadcrumb="Contenus Organiques">
      <div className="space-y-5 pb-10">
        {/* Top Context Header + Flash Feedback */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-[20px] font-bold tracking-tight text-slate-950 dark:text-white text-balance">
              Studio Organique · TikTok, Reels Instagram & Facebook
            </h1>
            <p className="text-[13px] text-slate-600 dark:text-slate-300 mt-0.5">
              Créez des vidéos courtes orientées conversion avec vrais témoignages clients et liens WhatsApp traçables pour réduire les dépenses Meta Ads.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setTestimonialModalOpen(true)}
              data-testid="add-testimonial-btn"
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl liquid-glass-pill text-[12.5px] font-semibold text-slate-800 dark:text-slate-100 hover:bg-white/90 whitespace-nowrap shrink-0"
            >
              <PlusIcon className="w-4 h-4" />
              <span>Ajouter un avis client</span>
            </button>
          </div>
        </div>

        {flashMsg && (
          <div
            role="status"
            className="px-4 py-2.5 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-[12.5px] font-medium text-emerald-800 dark:text-emerald-200 flex items-center gap-2"
          >
            <CheckIcon className="w-4 h-4 shrink-0" />
            <span>{flashMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="px-4 py-2.5 rounded-xl bg-rose-50/90 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-[12.5px] font-medium text-rose-800 dark:text-rose-200 flex items-center justify-between gap-3"
          >
            <span>{errorMsg}</span>
            <button type="button" onClick={() => setErrorMsg('')} className="text-rose-700 dark:text-rose-300">
              <CloseIcon className="w-4 h-4" />
            </button>
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
            {[1, 2, 3, 4].map((n) => (
              <SkeletonBlock key={n} className="h-24 rounded-2xl" />
            ))}
          </div>
        ) : (
          <>
            {/* 4-Column Impact KPI Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
              <div className="p-4 rounded-2xl liquid-glass-card">
                <div className="text-[12px] font-medium text-slate-600 dark:text-slate-300">
                  Économie Pub Meta estimée
                </div>
                <div className="mt-1 font-display text-[22px] font-bold text-emerald-700 dark:text-emerald-400 font-mono-num tabular-nums">
                  {formatCfa(impact?.estimatedAdSavingsCfa || 0)}
                </div>
                <div className="mt-1 text-[11.5px] text-slate-700 dark:text-slate-300 font-mono-num tabular-nums">
                  Base CPA Meta : {formatCompactCfa(impact?.effectivePaidCpaCfa || benchmark.metaAvgCpaCfa)} / vente
                </div>
              </div>

              <div className="p-4 rounded-2xl liquid-glass-card">
                <div className="text-[12px] font-medium text-slate-600 dark:text-slate-300">
                  CA Organique (Reels & TikTok)
                </div>
                <div className="mt-1 font-display text-[22px] font-bold text-slate-950 dark:text-white font-mono-num tabular-nums">
                  {formatCfa(impact?.organicRevenueCfa || 0)}
                </div>
                <div className="mt-1 text-[11.5px] text-slate-700 dark:text-slate-300 font-mono-num tabular-nums">
                  {impact?.organicWonCount || 0} ventes gagnées · 0 CFA de budget pub
                </div>
              </div>

              <div className="p-4 rounded-2xl liquid-glass-card">
                <div className="text-[12px] font-medium text-slate-600 dark:text-slate-300">
                  Conversion Organique vs Pub Meta
                </div>
                <div className="mt-1 font-display text-[22px] font-bold text-slate-950 dark:text-white font-mono-num tabular-nums">
                  {impact?.organicConversionRate || 0}% <span className="text-[13px] font-medium text-slate-700 dark:text-slate-300">vs {impact?.paidConversionRate || 0}% Meta</span>
                </div>
                <div className="mt-1 text-[11.5px] text-slate-700 dark:text-slate-300 font-mono-num tabular-nums">
                  {impact?.organicLeadsCount || 0} prospects organiques · {impact?.paidLeadsCount || 0} Meta Ads
                </div>
              </div>

              <div className="p-4 rounded-2xl liquid-glass-card">
                <div className="text-[12px] font-medium text-slate-600 dark:text-slate-300">
                  Bibliothèque & Preuves clients
                </div>
                <div className="mt-1 font-display text-[22px] font-bold text-slate-950 dark:text-white font-mono-num tabular-nums">
                  {(impact?.readyPostsCount || 0) + (impact?.publishedPostsCount || 0)} vidéos · {impact?.verifiedTestimonialsCount || 0} avis
                </div>
                <div className="mt-1 text-[11.5px] text-slate-700 dark:text-slate-300">
                  Canal leader : {impact?.topPlatform?.label || 'Reels TikTok'}
                </div>
              </div>
            </div>

            {/* Primary 2-Column Creation Studio */}
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_350px] gap-5 items-start">
              {/* Left Column: Script, Testimonial Injection & Trackable WhatsApp Pack */}
              <div className="p-5 rounded-2xl liquid-glass-card space-y-5">
                {/* 1. Target Platform + Product */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <span className="block text-[12px] font-semibold text-slate-800 dark:text-slate-200">
                      1. Réseau organique cible
                    </span>
                    <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-900/5 dark:bg-white/5 border border-slate-200/80 dark:border-white/10">
                      {ORGANIC_PLATFORMS.map((plat) => {
                        const active = platformId === plat.id
                        return (
                          <button
                            key={plat.id}
                            type="button"
                            onClick={() => handleSelectPlatform(plat.id)}
                            data-testid={`organic-platform-${plat.id}`}
                            className={`h-8 px-2 rounded-lg text-[12px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                              active
                                ? 'bg-white dark:bg-emerald-600 text-slate-950 dark:text-white shadow-sm'
                                : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                            }`}
                          >
                            {plat.shortLabel}
                          </button>
                        )
                      })}
                    </div>
                    <p className="text-[11.5px] text-slate-500 dark:text-slate-400">
                      {activePlatform.recommendedDuration} · {activePlatform.pacingNote}
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="organic-product-select" className="block text-[12px] font-semibold text-slate-800 dark:text-slate-200">
                      2. Produit à convertir
                    </label>
                    <select
                      id="organic-product-select"
                      value={selectedProductId}
                      onChange={(e) => handleSelectProduct(e.target.value)}
                      className={inputClass}
                    >
                      {products.map((p) => (
                        <option key={p.id} value={String(p.id)}>
                          {p.name} — {formatCfa(p.price)} ({extractAvailableProductStock(p)} dispo)
                        </option>
                      ))}
                    </select>
                    {activeProduct && (
                      <p className="text-[11.5px] text-slate-500 dark:text-slate-400 font-mono-num tabular-nums">
                        {activeProduct.sku || 'Boutique'} · {formatCfa(activeProduct.price)} · {extractAvailableProductStock(activeProduct)} en stock
                      </p>
                    )}
                  </div>
                </div>

                {/* 2. Conversion Angle + Verified Client Testimonial */}
                <div className="pt-4 border-t border-slate-200/70 dark:border-white/10 space-y-4">
                  <div className="space-y-1.5">
                    <span className="block text-[12px] font-semibold text-slate-800 dark:text-slate-200">
                      3. Angle de conversion
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {ORGANIC_ANGLES.map((ang) => {
                        const active = angleId === ang.id
                        return (
                          <button
                            key={ang.id}
                            type="button"
                            onClick={() => handleSelectAngle(ang.id)}
                            className={`text-left p-2.5 rounded-xl border transition-colors ${
                              active
                                ? 'border-emerald-600 bg-emerald-50/80 dark:bg-emerald-950/50 text-slate-950 dark:text-white'
                                : 'border-slate-200/80 dark:border-white/10 bg-white/50 dark:bg-white/[0.03] text-slate-700 dark:text-slate-300 hover:bg-white/80'
                            }`}
                          >
                            <div className="text-[12px] font-semibold whitespace-nowrap truncate">{ang.shortLabel}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                              {ang.description}
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_auto] gap-3 items-end">
                    <div className="space-y-1.5">
                      <label htmlFor="organic-testimonial-select" className="block text-[12px] font-semibold text-slate-800 dark:text-slate-200">
                        4. Témoignage client incrusté sur la vidéo
                      </label>
                      <select
                        id="organic-testimonial-select"
                        value={selectedTestimonialId}
                        onChange={(e) => handleSelectTestimonial(e.target.value)}
                        className={inputClass}
                      >
                        <option value="">Sans incrustation d’avis (focus produit seul)</option>
                        {testimonials.map((t) => (
                          <option key={t.id} value={String(t.id)}>
                            {t.customerName} ({t.city}) · {t.rating}/5 — « {t.quote.slice(0, 48)}… »
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={handleGenerateWithGemini}
                      disabled={generatingAi || !activeProduct}
                      data-testid="organic-gemini-btn"
                      className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-xl liquid-glass-btn-primary text-white text-[12.5px] font-semibold disabled:opacity-60 whitespace-nowrap shrink-0"
                    >
                      <SparklesIcon className="w-4 h-4" />
                      <span>{generatingAi ? 'Rédaction IA…' : 'Optimiser avec Gemini IA'}</span>
                    </button>
                  </div>

                  {aiError && (
                    <p role="status" className="text-[12px] text-amber-700 dark:text-amber-300">
                      {aiError}
                    </p>
                  )}
                </div>

                {/* 3. Hook & 4-Beat Short-Video Storyboard */}
                <div className="pt-4 border-t border-slate-200/70 dark:border-white/10 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label htmlFor="organic-hook-input" className="text-[12px] font-semibold text-slate-800 dark:text-slate-200">
                      5. Accroche d’ouverture (affichée sur la vidéo) · Code suivi {trackingCode || 'AUTO'}
                    </label>
                    <button
                      type="button"
                      onClick={() => applyStudioPack(activeProduct, platformId, angleId, activeTestimonial, brand)}
                      className="text-[11.5px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0"
                    >
                      Réinitialiser le modèle
                    </button>
                  </div>

                  <input
                    id="organic-hook-input"
                    value={hookText}
                    maxLength={68}
                    onChange={(e) => setHookText(e.target.value)}
                    placeholder="Ex. Avis client vérifié · Coupe fraîche Ouaga 2000"
                    className={inputClass}
                  />

                  {/* 4-Beat Storyboard Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    {scriptBeats.map((beat, index) => (
                      <div
                        key={`${beat.time}-${index}`}
                        className="p-3 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/55 dark:bg-white/[0.03] space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11.5px] font-semibold text-slate-900 dark:text-white">
                          <span>{beat.label}</span>
                          <span className="font-mono-num tabular-nums text-emerald-700 dark:text-emerald-400">
                            {beat.time}
                          </span>
                        </div>
                        <p className="text-[11.5px] text-slate-600 dark:text-slate-300 leading-snug">
                          Visuel : {beat.visual}
                        </p>
                        <p className="text-[11.5px] text-slate-800 dark:text-slate-100 leading-snug">
                          {beat.voiceover}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 4. Caption, Assignment & Save */}
                <div className="pt-4 border-t border-slate-200/70 dark:border-white/10 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label htmlFor="organic-assigned-select" className="block text-[11.5px] font-semibold text-slate-700 dark:text-slate-300">
                        Responsable publication
                      </label>
                      <select
                        id="organic-assigned-select"
                        value={assignedTo}
                        onChange={(e) => setAssignedTo(e.target.value)}
                        className={inputClass}
                      >
                        {(workers.length > 0 ? workers : [{ shortName: 'MARYLINE' }, { shortName: 'Fatou' }, { shortName: 'Aïcha' }, { shortName: 'Moussa' }]).map((w) => (
                          <option key={w.shortName || w.name} value={w.shortName || w.name}>
                            {w.shortName || w.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="organic-date-input" className="block text-[11.5px] font-semibold text-slate-700 dark:text-slate-300">
                        Date prévue de publication
                      </label>
                      <input
                        id="organic-date-input"
                        type="date"
                        value={scheduledDate}
                        onChange={(e) => setScheduledDate(e.target.value)}
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="organic-caption-textarea" className="block text-[11.5px] font-semibold text-slate-700 dark:text-slate-300">
                      Légende prête à poster & code d’attribution WhatsApp
                    </label>
                    <textarea
                      id="organic-caption-textarea"
                      rows={4}
                      value={captionText}
                      onChange={(e) => setCaptionText(e.target.value)}
                      className="w-full p-3 rounded-xl liquid-glass-input text-[12.5px] text-slate-900 dark:text-slate-100 outline-none leading-relaxed"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={savingPost || !activeProduct}
                      onClick={() => handleSavePost('pret')}
                      data-testid="save-organic-post-btn"
                      className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl liquid-glass-btn-primary text-white text-[12.5px] font-semibold disabled:opacity-60 whitespace-nowrap shrink-0"
                    >
                      <CheckIcon className="w-4 h-4" />
                      <span>{savingPost ? 'Enregistrement…' : 'Enregistrer prêt à poster'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleCopyPack}
                      className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl liquid-glass-pill text-[12.5px] font-medium text-slate-800 dark:text-slate-100 whitespace-nowrap shrink-0"
                    >
                      {copiedCaption ? <CheckIcon className="w-4 h-4 text-emerald-600" /> : <CopyIcon className="w-4 h-4" />}
                      <span>{copiedCaption ? 'Légende & lien copiés' : 'Copier légende + lien'}</span>
                    </button>

                    {whatsappPreviewPack?.whatsappUrl && (
                      <a
                        href={whatsappPreviewPack.whatsappUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[12.5px] font-medium transition-colors whitespace-nowrap shrink-0"
                      >
                        <WhatsappIcon className="w-4 h-4" />
                        <span>Tester lien WhatsApp ({trackingCode})</span>
                      </a>
                    )}
                  </div>
                </div>
              </div>

              {/* Right Column: Live 9:16 Video Preview & Direct Export */}
              <div className="p-4 rounded-2xl liquid-glass-card space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[13px] font-semibold text-slate-950 dark:text-white">
                      Aperçu Vidéo 9:16
                    </div>
                    <div className="text-[11.5px] text-slate-500 dark:text-slate-400">
                      {activePlatform.label} · {activeAngle.shortLabel}
                    </div>
                  </div>
                  <span className="text-[11.5px] font-mono-num tabular-nums text-slate-500 dark:text-slate-400">
                    {videoPlan ? `${videoPlan.totalDuration}s · 1080×1920` : '—'}
                  </span>
                </div>

                <div className="mx-auto w-full max-w-[270px] aspect-[9/16] rounded-[24px] overflow-hidden border border-white/70 dark:border-white/15 bg-slate-950 shadow-xl">
                  <canvas
                    ref={previewCanvasRef}
                    width={540}
                    height={960}
                    data-testid="organic-preview-canvas"
                    className="w-full h-full block"
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setPlaying((p) => !p)}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl liquid-glass-pill text-[12px] font-medium text-slate-800 dark:text-slate-100 whitespace-nowrap shrink-0"
                  >
                    {playing ? <PauseIcon className="w-3.5 h-3.5" /> : <PlayIcon className="w-3.5 h-3.5" />}
                    <span>{playing ? 'Pause' : 'Lire'}</span>
                  </button>

                  <select
                    aria-label="Ambiance visuelle vidéo"
                    value={styleId}
                    onChange={(e) => setStyleId(e.target.value)}
                    className="h-8 px-2.5 rounded-xl liquid-glass-input text-[12px] text-slate-800 dark:text-slate-100 outline-none"
                  >
                    {VIDEO_STYLE_PRESETS.map((preset) => (
                      <option key={preset.id} value={preset.id}>
                        {preset.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center justify-between gap-2 text-[12px] text-slate-600 dark:text-slate-300">
                  <span>Audio</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setMusicMode('studio')}
                      className={`px-2.5 py-1 rounded-lg text-[11.5px] font-medium ${
                        musicMode === 'studio'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-900/5 dark:bg-white/5 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Musique studio
                    </button>
                    <button
                      type="button"
                      onClick={() => setMusicMode('none')}
                      className={`px-2.5 py-1 rounded-lg text-[11.5px] font-medium ${
                        musicMode === 'none'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-900/5 dark:bg-white/5 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Sans son
                    </button>
                  </div>
                </div>

                {exporting && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11.5px] font-medium text-emerald-700 dark:text-emerald-400 font-mono-num tabular-nums">
                      <span>Export vidéo 9:16…</span>
                      <span>{exportProgress}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 transition-all duration-150"
                        style={{ width: `${exportProgress}%` }}
                      />
                    </div>
                  </div>
                )}

                {exportError && (
                  <p className="text-[11.5px] text-rose-700 dark:text-rose-300">{exportError}</p>
                )}

                <button
                  type="button"
                  disabled={exporting || !imagesReady || !videoPlan}
                  onClick={handleExportVideo}
                  data-testid="organic-export-video-btn"
                  className="w-full inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl liquid-glass-btn-primary text-white text-[13px] font-semibold disabled:opacity-60 whitespace-nowrap"
                >
                  <DownloadIcon className="w-4 h-4" />
                  <span>{exporting ? `Export (${exportProgress}%)…` : 'Télécharger la vidéo 9:16'}</span>
                </button>

                {exportedVideo && (
                  <p className="text-[11.5px] text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                    <CheckIcon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{exportedVideo.filename} téléchargée</span>
                  </p>
                )}
              </div>
            </div>

            {/* Bottom Workspace: Weekly Adaptation Brief, Library, Client Testimonials & Organic vs Meta ROI */}
            <div className="p-5 rounded-2xl liquid-glass-card space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 dark:border-white/10 pb-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { id: 'weekly', label: 'Ce qui marche vs bloque' },
                    { id: 'library', label: `Contenus créés (${posts.length})` },
                    { id: 'testimonials', label: `Témoignages clients (${testimonials.length})` },
                    { id: 'roi', label: 'Comparateur Organique vs Pub Meta' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setBottomTab(tab.id)}
                      data-testid={`organic-tab-${tab.id}`}
                      className={`h-8 px-3.5 rounded-lg text-[12.5px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        bottomTab === tab.id
                          ? 'bg-slate-900 dark:bg-emerald-600 text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/5'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {bottomTab === 'library' && (
                  <div className="flex items-center gap-1.5">
                    {[
                      { id: 'all', label: 'Tous' },
                      { id: 'tiktok', label: 'TikTok' },
                      { id: 'instagram_reels', label: 'Reels IG' },
                      { id: 'facebook_reels', label: 'Reels FB' },
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setLibraryPlatformFilter(f.id)}
                        className={`h-7 px-2.5 rounded-lg text-[11.5px] font-medium whitespace-nowrap shrink-0 ${
                          libraryPlatformFilter === f.id
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-900/5 dark:bg-white/5 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                )}

                {bottomTab === 'weekly' && (
                  <button
                    type="button"
                    disabled={generatingWeeklyAi}
                    onClick={handleAnalyzeWeeklyWithMentor}
                    data-testid="weekly-mentor-analyze-btn"
                    className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-xl liquid-glass-btn-primary text-white text-[12px] font-semibold disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    <SparklesIcon className="w-3.5 h-3.5" />
                    <span>{generatingWeeklyAi ? 'Analyse Mentor IA…' : 'Analyser avec le Mentor IA'}</span>
                  </button>
                )}
              </div>

              {bottomTab === 'weekly' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
                    <div className="text-slate-700 dark:text-slate-200 font-medium">
                      {weeklyBrief?.summarySentence || 'Analyse hebdomadaire en cours…'}
                    </div>
                    <span className="text-[11.5px] font-mono-num text-slate-500 dark:text-slate-400">
                      {weeklyBrief?.periodLabel || '7 derniers jours'}
                    </span>
                  </div>

                  {weeklyAiError && (
                    <p role="status" className="text-[12px] text-amber-700 dark:text-amber-300">
                      {weeklyAiError}
                    </p>
                  )}

                  {weeklyAiAnalysis && (
                    <div
                      data-testid="weekly-mentor-result"
                      className="p-4 rounded-xl border border-emerald-200/80 dark:border-emerald-700/50 bg-emerald-50/70 dark:bg-emerald-950/35 space-y-2.5"
                    >
                      <div className="flex items-center gap-2 text-[12.5px] font-semibold text-emerald-900 dark:text-emerald-200">
                        <SparklesIcon className="w-4 h-4 shrink-0" />
                        <span>Décision du Mentor IA · {weeklyAiAnalysis.headline}</span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[12.5px]">
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-white">À cloner sans attendre</div>
                          <p className="text-slate-700 dark:text-slate-300 mt-0.5 leading-relaxed">
                            {weeklyAiAnalysis.cloneAdvice}
                          </p>
                        </div>
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-white">À couper / mettre en pause</div>
                          <p className="text-slate-700 dark:text-slate-300 mt-0.5 leading-relaxed">
                            {weeklyAiAnalysis.pauseAdvice}
                          </p>
                        </div>
                      </div>
                      {Array.isArray(weeklyAiAnalysis.weeklyPlan) && weeklyAiAnalysis.weeklyPlan.length > 0 && (
                        <ul className="pt-1 space-y-1 text-[12px] text-slate-800 dark:text-slate-200 list-disc pl-4">
                          {weeklyAiAnalysis.weeklyPlan.map((step, idx) => (
                            <li key={idx}>{step}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {/* Left Column: Ce qui cartonne -> Cloner */}
                    <div className="p-4 rounded-xl border border-emerald-200/80 dark:border-emerald-800/60 bg-white/55 dark:bg-white/[0.02] space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h3 className="text-[14px] font-bold text-emerald-800 dark:text-emerald-300">
                            Ce qui cartonne · À cloner / refaire
                          </h3>
                          <p className="text-[11.5px] text-slate-600 dark:text-slate-400">
                            Produits, accroches et réseaux qui ramènent des commandes
                          </p>
                        </div>
                        <span className="text-[11.5px] font-mono-num font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0">
                          {weeklyBrief?.winners?.length || 0} levier(s)
                        </span>
                      </div>

                      <div className="space-y-2.5">
                        {(weeklyBrief?.winners || []).map((item) => (
                          <div
                            key={item.id}
                            className="p-3 rounded-xl border border-slate-200/70 dark:border-white/10 bg-white/75 dark:bg-white/[0.03] space-y-2"
                          >
                            <div className="space-y-0.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                                  {item.kindLabel}
                                </span>
                                <span className="text-[11.5px] font-mono-num tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                                  {item.metricSummary}
                                </span>
                              </div>
                              <div className="text-[13.5px] font-bold text-slate-950 dark:text-white">
                                {item.title}
                              </div>
                            </div>
                            <p className="text-[12px] text-slate-600 dark:text-slate-300 leading-snug">
                              {item.reason}
                            </p>
                            <div>
                              <button
                                type="button"
                                onClick={() => handleClonePresetInStudio(item.clonePreset, item.title)}
                                data-testid={`clone-winner-${item.id}`}
                                className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[12px] font-semibold transition-colors whitespace-nowrap"
                              >
                                {item.actionLabel}
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Right Column: Ce qui bloque -> Mettre en pause */}
                    <div className="p-4 rounded-xl border border-amber-200/80 dark:border-amber-800/50 bg-white/55 dark:bg-white/[0.02] space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h3 className="text-[14px] font-bold text-amber-800 dark:text-amber-300">
                            Ce qui bloque · À mettre en pause
                          </h3>
                          <p className="text-[11.5px] text-slate-600 dark:text-slate-400">
                            Pubs coûteuses ou formats qui consomment du temps sans convertir
                          </p>
                        </div>
                        <span className="text-[11.5px] font-mono-num font-semibold text-amber-700 dark:text-amber-300 whitespace-nowrap shrink-0">
                          {weeklyBrief?.blockers?.length || 0} alerte(s)
                        </span>
                      </div>

                      {(weeklyBrief?.blockers || []).length === 0 ? (
                        <div className="p-4 rounded-xl border border-slate-200/70 dark:border-white/10 text-[12.5px] text-slate-600 dark:text-slate-300">
                          Aucun format ou canal bloquant détecté cette semaine. Continuez sur votre format gagnant.
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          {(weeklyBrief?.blockers || []).map((item) => (
                            <div
                              key={item.id}
                              className="p-3 rounded-xl border border-slate-200/70 dark:border-white/10 bg-white/75 dark:bg-white/[0.03] space-y-2"
                            >
                              <div className="space-y-0.5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="text-[11px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">
                                    {item.kindLabel}
                                  </span>
                                  <span className="text-[11.5px] font-mono-num tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                                    {item.metricSummary}
                                  </span>
                                </div>
                                <div className="text-[13.5px] font-bold text-slate-950 dark:text-white">
                                  {item.title}
                                </div>
                              </div>
                              <p className="text-[12px] text-slate-600 dark:text-slate-300 leading-snug">
                                {item.reason}
                              </p>
                              <div>
                                {item.pauseTarget ? (
                                  <button
                                    type="button"
                                    disabled={pausingTargetId === item.id}
                                    onClick={() => handleToggleBlockerPause(item)}
                                    data-testid={`pause-blocker-${item.id}`}
                                    className={`h-8 px-3 rounded-lg text-[12px] font-semibold transition-colors whitespace-nowrap ${
                                      item.isPaused
                                        ? 'bg-slate-200 dark:bg-white/15 text-slate-800 dark:text-slate-100'
                                        : 'bg-amber-600 hover:bg-amber-700 text-white'
                                    }`}
                                  >
                                    {pausingTargetId === item.id
                                      ? 'Mise à jour…'
                                      : item.isPaused
                                        ? `${item.actionLabel} (Réactiver)`
                                        : item.actionLabel}
                                  </button>
                                ) : item.fixPreset ? (
                                  <button
                                    type="button"
                                    onClick={() => handleClonePresetInStudio(item.fixPreset, item.title)}
                                    className="h-8 px-3 rounded-lg liquid-glass-pill text-[12px] font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap"
                                  >
                                    {item.actionLabel}
                                  </button>
                                ) : null}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {bottomTab === 'library' && (
                filteredPosts.length === 0 ? (
                  <div className="py-8 text-center space-y-2">
                    <p className="text-[13.5px] font-medium text-slate-700 dark:text-slate-200">
                      Aucun contenu court enregistré pour ce filtre.
                    </p>
                    <p className="text-[12px] text-slate-500 dark:text-slate-400">
                      Préparez un script ci-dessus et cliquez sur « Enregistrer prêt à poster » pour suivre vos vidéos TikTok et Reels.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200/70 dark:divide-white/10">
                    {filteredPosts.map((post) => {
                      const plat = getOrganicPlatformMeta(post.platform)
                      return (
                        <div key={post.id} className="py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                          <div className="space-y-1 min-w-0">
                            <div className="text-[12px] text-slate-500 dark:text-slate-400">
                              <span>{plat.label}</span>
                              <span aria-hidden="true"> · </span>
                              <span className="font-mono-num">{post.trackingCode || 'Sans code'}</span>
                              <span aria-hidden="true"> · </span>
                              <span>{post.assignedTo || 'Équipe'}</span>
                              <span aria-hidden="true"> · </span>
                              <span className="font-mono-num tabular-nums">{post.scheduledDate}</span>
                            </div>
                            <div className="text-[14px] font-semibold text-slate-950 dark:text-white truncate">
                              {post.title}
                            </div>
                            {post.hook && (
                              <p className="text-[12.5px] text-slate-600 dark:text-slate-300 truncate">
                                Accroche : « {post.hook} »
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <select
                              aria-label={`Statut de ${post.title}`}
                              value={post.status}
                              onChange={(e) => handleUpdatePost(post.id, { status: e.target.value })}
                              className="h-8 px-2.5 rounded-lg liquid-glass-input text-[12px] font-medium text-slate-800 dark:text-slate-100"
                            >
                              {ORGANIC_POST_STATUSES.map((st) => (
                                <option key={st.id} value={st.id}>
                                  {st.label}
                                </option>
                              ))}
                            </select>

                            <label className="flex items-center gap-1 text-[11.5px] text-slate-500 dark:text-slate-400">
                              <span>Vues</span>
                              <input
                                type="number"
                                min="0"
                                defaultValue={post.viewsCount || 0}
                                onBlur={(e) => handleUpdatePost(post.id, { viewsCount: Number(e.target.value) || 0 })}
                                className="w-16 h-8 px-2 rounded-lg liquid-glass-input text-[12px] font-mono-num tabular-nums text-right"
                              />
                            </label>

                            <label className="flex items-center gap-1 text-[11.5px] text-slate-500 dark:text-slate-400">
                              <span>DM</span>
                              <input
                                type="number"
                                min="0"
                                defaultValue={post.dmCount || 0}
                                onBlur={(e) => handleUpdatePost(post.id, { dmCount: Number(e.target.value) || 0 })}
                                className="w-14 h-8 px-2 rounded-lg liquid-glass-input text-[12px] font-mono-num tabular-nums text-right"
                              />
                            </label>

                            <label className="flex items-center gap-1 text-[11.5px] text-slate-500 dark:text-slate-400">
                              <span>Ventes</span>
                              <input
                                type="number"
                                min="0"
                                defaultValue={post.ordersCount || 0}
                                onBlur={(e) => {
                                  const count = Math.max(0, Number(e.target.value) || 0)
                                  const estRevenue = count * (Number(post.productPrice) || 0)
                                  handleUpdatePost(post.id, { ordersCount: count, revenueCfa: estRevenue })
                                }}
                                className="w-14 h-8 px-2 rounded-lg liquid-glass-input text-[12px] font-mono-num tabular-nums text-right"
                              />
                            </label>

                            <button
                              type="button"
                              onClick={() => handleLoadPostInStudio(post)}
                              className="h-8 px-3 rounded-lg liquid-glass-pill text-[12px] font-medium text-slate-800 dark:text-slate-100 whitespace-nowrap"
                            >
                              Charger dans le studio
                            </button>

                            <button
                              type="button"
                              aria-label={`Supprimer ${post.title}`}
                              onClick={() => handleDeletePost(post.id)}
                              className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600"
                            >
                              <TrashIcon className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )
              )}

              {bottomTab === 'testimonials' && (
                testimonials.length === 0 ? (
                  <div className="py-8 text-center space-y-3">
                    <p className="text-[13.5px] font-medium text-slate-700 dark:text-slate-200">
                      Aucun témoignage client enregistré pour l’instant.
                    </p>
                    <button
                      type="button"
                      onClick={() => setTestimonialModalOpen(true)}
                      className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl liquid-glass-btn-primary text-white text-[12.5px] font-semibold"
                    >
                      <PlusIcon className="w-4 h-4" />
                      <span>Ajouter un premier avis client</span>
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200/70 dark:divide-white/10">
                    {testimonials.map((t) => (
                      <div key={t.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 text-[12px] text-slate-500 dark:text-slate-400">
                            <span className="text-amber-500 font-semibold inline-flex items-center gap-0.5">
                              <StarIcon className="w-3.5 h-3.5" filled />
                              <span className="font-mono-num">{t.rating}/5</span>
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-slate-800 dark:text-slate-200">{t.customerName}</span>
                            <span aria-hidden="true">·</span>
                            <span>{t.city}</span>
                            <span aria-hidden="true">·</span>
                            <span>{t.productName}</span>
                          </div>
                          <p className="text-[13.5px] text-slate-900 dark:text-white">
                            « {t.quote} »
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              const prod = products.find((p) => String(p.id) === String(t.productId)) || activeProduct
                              if (prod) setSelectedProductId(String(prod.id))
                              setSelectedTestimonialId(String(t.id))
                              setAngleId('testimonial_proof')
                              applyStudioPack(prod, platformId, 'testimonial_proof', t, brand)
                              window.scrollTo({ top: 0, behavior: 'smooth' })
                            }}
                            className="h-8 px-3 rounded-lg liquid-glass-pill text-[12px] font-medium text-emerald-700 dark:text-emerald-300 whitespace-nowrap"
                          >
                            Utiliser dans une vidéo
                          </button>
                          <button
                            type="button"
                            aria-label={`Supprimer l'avis de ${t.customerName}`}
                            onClick={() => handleDeleteTestimonial(t.id)}
                            className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600"
                          >
                            <TrashIcon className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              )}

              {bottomTab === 'roi' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-[12.5px] text-slate-600 dark:text-slate-300">
                      Comparez vos canaux organiques (0 CFA de pub) face aux dépenses Publicité Facebook pour arbitrer vos efforts.
                    </p>
                    <button
                      type="button"
                      onClick={() => setEditingBenchmark((v) => !v)}
                      className="h-8 px-3 rounded-lg liquid-glass-pill text-[12px] font-medium text-slate-800 dark:text-slate-100 whitespace-nowrap shrink-0"
                    >
                      {editingBenchmark ? 'Fermer réglage Meta Ads' : 'Régler dépenses Meta Ads'}
                    </button>
                  </div>

                  {editingBenchmark && (
                    <form onSubmit={handleSaveBenchmark} className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/50 dark:bg-white/[0.03] items-end">
                      <div className="space-y-1">
                        <label htmlFor="meta-spend-input" className="block text-[11.5px] font-semibold text-slate-700 dark:text-slate-300">
                          Dépenses Pub Meta du mois (CFA)
                        </label>
                        <input
                          id="meta-spend-input"
                          type="number"
                          min="0"
                          value={metaSpendInput}
                          onChange={(e) => setMetaSpendInput(e.target.value)}
                          className={inputClass}
                        />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="meta-cpa-input" className="block text-[11.5px] font-semibold text-slate-700 dark:text-slate-300">
                          Coût moyen par client Meta (CFA)
                        </label>
                        <input
                          id="meta-cpa-input"
                          type="number"
                          min="1000"
                          value={metaCpaInput}
                          onChange={(e) => setMetaCpaInput(e.target.value)}
                          className={inputClass}
                        />
                      </div>
                      <button
                        type="submit"
                        className="h-9 px-4 rounded-xl liquid-glass-btn-primary text-white text-[12.5px] font-semibold whitespace-nowrap"
                      >
                        Mettre à jour le comparateur
                      </button>
                    </form>
                  )}

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-[12.5px]">
                      <thead>
                        <tr className="border-b border-slate-200/80 dark:border-white/10 text-[11.5px] text-slate-500 dark:text-slate-400">
                          <th className="py-2.5 pr-4 font-semibold">Canal d’acquisition</th>
                          <th className="py-2.5 px-3 font-semibold text-right">Prospects</th>
                          <th className="py-2.5 px-3 font-semibold text-right">Ventes</th>
                          <th className="py-2.5 px-3 font-semibold text-right">Taux conv.</th>
                          <th className="py-2.5 px-3 font-semibold text-right">CA généré</th>
                          <th className="py-2.5 px-3 font-semibold text-right">Coût / vente</th>
                          <th className="py-2.5 pl-4 font-semibold">Décision conseillée</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/60 dark:divide-white/10">
                        {(impact?.channelBreakdown || []).map((row) => (
                          <tr key={row.key} className="hover:bg-slate-900/[0.02] dark:hover:bg-white/[0.02]">
                            <td className="py-2.5 pr-4 font-medium text-slate-900 dark:text-white whitespace-nowrap">
                              {row.label}
                              <span className="ml-2 text-[11px] font-normal text-slate-500 dark:text-slate-400">
                                · {row.type === 'payant' ? 'Payant' : row.type === 'organique' ? 'Organique' : 'Direct'}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono-num tabular-nums">{row.leadsCount}</td>
                            <td className="py-2.5 px-3 text-right font-mono-num tabular-nums">{row.wonCount}</td>
                            <td className="py-2.5 px-3 text-right font-mono-num tabular-nums">{row.conversionRate}%</td>
                            <td className="py-2.5 px-3 text-right font-mono-num tabular-nums font-semibold text-slate-900 dark:text-white">
                              {formatCfa(row.revenueCfa)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono-num tabular-nums">
                              {row.spendCfa > 0 ? formatCfa(row.cpaCfa) : '0 CFA'}
                            </td>
                            <td className={`py-2.5 pl-4 font-medium whitespace-nowrap ${
                              row.type === 'payant'
                                ? 'text-amber-700 dark:text-amber-300'
                                : 'text-emerald-700 dark:text-emerald-400'
                            }`}>
                              {row.recommendation}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {/* Quick Modal to Record Verified Client Testimonial */}
        {testimonialModalOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Ajouter un témoignage client"
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-sm"
          >
            <div className="w-full max-w-md rounded-2xl liquid-glass-card p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-[17px] font-bold text-slate-950 dark:text-white">
                  Enregistrer un avis client vérifié
                </h2>
                <button
                  type="button"
                  onClick={() => setTestimonialModalOpen(false)}
                  aria-label="Fermer"
                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white"
                >
                  <CloseIcon className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleCreateTestimonial} className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="testi-name" className="block text-[12px] font-semibold text-slate-700 dark:text-slate-300">
                      Prénom & nom
                    </label>
                    <input
                      id="testi-name"
                      required
                      value={tForm.customerName}
                      onChange={(e) => setTForm((prev) => ({ ...prev, customerName: e.target.value }))}
                      placeholder="Ex. Issa Ouédraogo"
                      className={inputClass}
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="testi-city" className="block text-[12px] font-semibold text-slate-700 dark:text-slate-300">
                      Ville
                    </label>
                    <input
                      id="testi-city"
                      value={tForm.city}
                      onChange={(e) => setTForm((prev) => ({ ...prev, city: e.target.value }))}
                      placeholder="Ouagadougou"
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="testi-product" className="block text-[12px] font-semibold text-slate-700 dark:text-slate-300">
                      Article acheté
                    </label>
                    <select
                      id="testi-product"
                      value={tForm.productId}
                      onChange={(e) => setTForm((prev) => ({ ...prev, productId: e.target.value }))}
                      className={inputClass}
                    >
                      {products.map((p) => (
                        <option key={p.id} value={String(p.id)}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="testi-rating" className="block text-[12px] font-semibold text-slate-700 dark:text-slate-300">
                      Note
                    </label>
                    <select
                      id="testi-rating"
                      value={tForm.rating}
                      onChange={(e) => setTForm((prev) => ({ ...prev, rating: Number(e.target.value) }))}
                      className={inputClass}
                    >
                      <option value={5}>5 / 5 — Excellent</option>
                      <option value={4}>4 / 5 — Très satisfait</option>
                      <option value={3}>3 / 5 — Correct</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label htmlFor="testi-quote" className="block text-[12px] font-semibold text-slate-700 dark:text-slate-300">
                    Message / retour exact du client
                  </label>
                  <textarea
                    id="testi-quote"
                    required
                    rows={3}
                    value={tForm.quote}
                    onChange={(e) => setTForm((prev) => ({ ...prev, quote: e.target.value }))}
                    placeholder="Ex. Tissu très léger pour le bureau à Ouaga, livraison dans l’heure."
                    className="w-full p-3 rounded-xl liquid-glass-input text-[12.5px] text-slate-900 dark:text-slate-100 outline-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setTestimonialModalOpen(false)}
                    className="h-9 px-3.5 rounded-xl liquid-glass-pill text-[12.5px] font-medium text-slate-700 dark:text-slate-200"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={savingTestimonial}
                    data-testid="submit-testimonial-btn"
                    className="h-9 px-4 rounded-xl liquid-glass-btn-primary text-white text-[12.5px] font-semibold disabled:opacity-60"
                  >
                    {savingTestimonial ? 'Enregistrement…' : 'Enregistrer et utiliser'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </CrmShell>
  )
}
