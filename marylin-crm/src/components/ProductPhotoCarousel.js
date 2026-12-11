import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronIcon, PlusIcon } from './Icons'
import { getNextCarouselIndex, normalizeProductPhotos } from '../lib/product-photos'

export const CAROUSEL_SLIDE_VARIANTS = {
  enter: (direction) => ({
    x: direction >= 0 ? '22%' : '-22%',
    opacity: 0,
    scale: 1.04,
  }),
  center: {
    x: '0%',
    opacity: 1,
    scale: 1,
    transition: {
      x: { type: 'spring', stiffness: 320, damping: 32 },
      opacity: { duration: 0.22 },
      scale: { duration: 0.36, ease: [0.16, 1, 0.3, 1] },
    },
  },
  exit: (direction) => ({
    x: direction >= 0 ? '-22%' : '22%',
    opacity: 0,
    scale: 0.97,
    transition: {
      duration: 0.22,
      ease: [0.16, 1, 0.3, 1],
    },
  }),
}

export function CategoryStudioSilhouette({
  category = 'Chemises',
  colorHex = '#D6C3A5',
  className = 'w-24 h-20',
}) {
  const cat = String(category || '').toLowerCase()
  if (cat.includes('chaussure') || cat.includes('mocassin') || cat.includes('sneaker')) {
    return (
      <svg viewBox="0 0 120 100" className={`${className} drop-shadow-sm`} fill="none" aria-hidden="true">
        <path
          d="M22 66C22 52 30 42 42 40L52 50C62 52 78 52 94 58C99 60 102 64 102 70V74H22V66Z"
          fill={colorHex}
          stroke="#1E293B"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <path d="M22 74H102V79H22V74Z" fill="#1E293B" fillOpacity="0.85" />
      </svg>
    )
  }
  if (cat.includes('pantalon') || cat.includes('jean')) {
    return (
      <svg viewBox="0 0 120 110" className={`${className} drop-shadow-sm`} fill="none" aria-hidden="true">
        <path
          d="M36 16H84L89 96H66L60 52L54 96H31L36 16Z"
          fill={colorHex}
          stroke="#1E293B"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <path d="M36 28H84M60 16V34" stroke="#1E293B" strokeWidth="1.8" strokeOpacity="0.55" />
      </svg>
    )
  }
  if (cat.includes('accessoire')) {
    return (
      <svg viewBox="0 0 120 100" className={`${className} drop-shadow-sm`} fill="none" aria-hidden="true">
        <circle cx="60" cy="50" r="22" fill={colorHex} stroke="#1E293B" strokeWidth="2.5" />
        <circle cx="60" cy="50" r="14" fill="#FFFFFF" fillOpacity="0.65" stroke="#1E293B" strokeWidth="1.8" />
        <path d="M60 41V50L66 54" stroke="#1E293B" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M48 16H72V28H48V16ZM48 72H72V84H48V72Z" fill="#1E293B" fillOpacity="0.8" />
      </svg>
    )
  }
  if (cat.includes('ensemble')) {
    return (
      <svg viewBox="0 0 120 110" className={`${className} drop-shadow-sm`} fill="none" aria-hidden="true">
        <path
          d="M36 16L48 12L60 20L72 12L84 16L94 38L82 44L78 32V56H42V32L38 44L26 38L36 16Z"
          fill={colorHex}
          stroke="#1E293B"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path
          d="M42 58H78L82 96H64L60 72L56 96H38L42 58Z"
          fill={colorHex}
          stroke="#1E293B"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
      </svg>
    )
  }
  if (cat.includes('t-shirt') || cat.includes('polo')) {
    return (
      <svg viewBox="0 0 120 110" className={`${className} drop-shadow-sm`} fill="none" aria-hidden="true">
        <path
          d="M36 20L48 16C52 22 68 22 72 16L84 20L98 40L84 48L78 38V90H42V38L36 48L22 40L36 20Z"
          fill={colorHex}
          stroke="#1E293B"
          strokeWidth="2.3"
          strokeLinejoin="round"
        />
        {cat.includes('polo') && (
          <path d="M48 16L60 28L72 16M60 28V42" stroke="#1E293B" strokeWidth="2" strokeLinecap="round" />
        )}
      </svg>
    )
  }
  // Chemises par défaut
  return (
    <svg viewBox="0 0 120 110" className={`${className} drop-shadow-sm`} fill="none" aria-hidden="true">
      <path
        d="M38 18L49 14L60 22L71 14L82 18L94 74L81 78L77 42V92H43V42L39 78L26 74L38 18Z"
        fill={colorHex}
        stroke="#1E293B"
        strokeWidth="2.3"
        strokeLinejoin="round"
      />
      <path d="M60 22V92" stroke="#1E293B" strokeWidth="1.6" strokeOpacity="0.45" />
    </svg>
  )
}

export default function ProductPhotoCarousel({
  product,
  intervalMs = 3400,
  onOpenLightbox,
  onOpenPhotoManager,
}) {
  const slides = useMemo(
    () => normalizeProductPhotos(product?.photos, product?.variants),
    [product?.photos, product?.variants]
  )
  const [slideState, setSlideState] = useState({ index: 0, direction: 1 })
  const [paused, setPaused] = useState(false)
  const [failedUrls, setFailedUrls] = useState({})
  const touchStartRef = useRef(null)
  const ignoreClickUntilRef = useRef(0)

  const activeIndex = slides.length === 0 ? 0 : slideState.index % slides.length

  useEffect(() => {
    setSlideState((prev) => ({
      index: slides.length === 0 ? 0 : prev.index % slides.length,
      direction: prev.direction,
    }))
  }, [slides.length])

  useEffect(() => {
    if (slides.length <= 1 || paused) return undefined
    const timer = window.setInterval(() => {
      setSlideState((prev) => ({
        index: getNextCarouselIndex(prev.index, slides.length, 'next'),
        direction: 1,
      }))
    }, intervalMs)
    return () => window.clearInterval(timer)
  }, [slides.length, paused, intervalMs])

  const currentSlide = slides[activeIndex] || null
  const hasRealImage = Boolean(currentSlide?.url && !failedUrls[currentSlide.url])

  function stepSlide(direction, event) {
    event?.stopPropagation?.()
    setSlideState((prev) => ({
      index: getNextCarouselIndex(prev.index, slides.length, direction),
      direction: direction === 'prev' ? -1 : 1,
    }))
  }

  function jumpToSlide(targetIdx) {
    setSlideState((prev) => {
      if (targetIdx === prev.index) return prev
      return {
        index: targetIdx,
        direction: targetIdx > prev.index ? 1 : -1,
      }
    })
  }

  function handleTouchStart(event) {
    if (slides.length <= 1) return
    const touch = event.touches?.[0]
    if (!touch) return
    setPaused(true)
    touchStartRef.current = { x: touch.clientX, y: touch.clientY }
  }

  function handleTouchEnd(event) {
    const start = touchStartRef.current
    touchStartRef.current = null
    setPaused(false)
    if (!start || slides.length <= 1) return
    const touch = event.changedTouches?.[0]
    if (!touch) return
    const dx = touch.clientX - start.x
    const dy = touch.clientY - start.y
    if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.15) {
      ignoreClickUntilRef.current = Date.now() + 260
      stepSlide(dx < 0 ? 'next' : 'prev')
    }
  }

  return (
    <div
      className="space-y-2.5 min-w-0"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      data-testid={`product-carousel-${product?.id}`}
    >
      {/* Responsive Visual Stage */}
      <div
        className="relative aspect-[16/11] sm:aspect-[4/3] w-full rounded-xl overflow-hidden bg-[#ECEBE7] border border-slate-900/[0.06] shadow-inner group select-none"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {/* Autoplay Progress Strip */}
        {slides.length > 1 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 inset-x-0 z-20 h-[2.5px] bg-black/15 overflow-hidden"
          >
            <motion.div
              key={`progress-${activeIndex}-${paused ? 'paused' : 'playing'}`}
              className="h-full bg-gradient-to-r from-emerald-400 via-white to-emerald-200 origin-left"
              initial={{ scaleX: 0 }}
              animate={{ scaleX: paused ? 0 : 1 }}
              transition={
                paused
                  ? { duration: 0.15 }
                  : { duration: intervalMs / 1000, ease: 'linear' }
              }
            />
          </div>
        )}

        {slides.length === 0 ? (
          <button
            type="button"
            onClick={() => onOpenPhotoManager?.(product)}
            className="w-full h-full flex flex-col items-center justify-center gap-2 text-slate-500 hover:text-slate-900 hover:bg-white/40 transition-colors p-4"
            aria-label={`Ajouter des photos pour ${product?.name}`}
          >
            <PlusIcon className="w-6 h-6 text-slate-400 transition-transform duration-300 group-hover:scale-110" />
            <span className="text-[12.5px] font-medium text-center">Ajouter des photos du modèle</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              if (Date.now() < ignoreClickUntilRef.current) return
              onOpenLightbox?.(product, activeIndex)
            }}
            className="block w-full h-full text-left relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            aria-label={`Agrandir la galerie de ${product?.name} (${currentSlide?.colorName || 'Aperçu'})`}
          >
            <AnimatePresence initial={false} custom={slideState.direction} mode="popLayout">
              <motion.div
                key={`${currentSlide?.id || activeIndex}-${currentSlide?.url || 'studio'}`}
                custom={slideState.direction}
                variants={CAROUSEL_SLIDE_VARIANTS}
                initial="enter"
                animate="center"
                exit="exit"
                className="absolute inset-0 w-full h-full"
              >
                {hasRealImage ? (
                  <img
                    src={currentSlide.url}
                    alt={`${product?.name} · ${currentSlide.colorName}`}
                    referrerPolicy="no-referrer"
                    draggable={false}
                    onError={() =>
                      setFailedUrls((prev) => ({ ...prev, [currentSlide.url]: true }))
                    }
                    className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.06]"
                  />
                ) : (
                  <div
                    className="w-full h-full flex flex-col items-center justify-center gap-2 p-4 relative"
                    style={{
                      background: `radial-gradient(circle at 30% 25%, #FFFFFF 0%, ${currentSlide?.colorHex || '#E5E7EB'}33 60%, #E7E5E4 100%)`,
                    }}
                  >
                    <div className="transition-transform duration-500 ease-out group-hover:scale-110 group-hover:-translate-y-0.5">
                      <CategoryStudioSilhouette
                        category={product?.category}
                        colorHex={currentSlide?.colorHex || '#D6C3A5'}
                        className="w-20 h-16 sm:w-24 sm:h-20"
                      />
                    </div>
                    <span className="text-[11px] sm:text-[11.5px] font-medium text-slate-700 tracking-wide">
                      Teinte {currentSlide?.colorName}
                    </span>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>

            {/* Subtle specular light sweep on hover */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-transparent via-white/20 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-700 ease-out"
            />

            {/* Top-right Zoom Hint Pill on Desktop Hover */}
            <span
              aria-hidden="true"
              className="pointer-events-none hidden sm:inline-flex items-center gap-1 absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full bg-slate-950/55 backdrop-blur-md text-[10.5px] font-medium text-white/95 opacity-0 -translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-200"
            >
              Agrandir
            </span>

            {/* Measured contrast scrim at bottom */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/75 via-black/30 to-transparent"
            />

            {/* Active Color & Counter Readout */}
            <div className="pointer-events-none absolute inset-x-3 bottom-2.5 flex items-center justify-between gap-2 text-white">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className="w-3 h-3 rounded-full border border-white/90 shadow-sm shrink-0 transition-colors duration-300"
                  style={{ backgroundColor: currentSlide?.colorHex || '#E5E7EB' }}
                  aria-hidden="true"
                />
                <span className="text-[11.5px] sm:text-[12px] font-medium truncate drop-shadow-sm">
                  {currentSlide?.colorName}
                </span>
              </div>
              {slides.length > 1 && (
                <span className="text-[10.5px] sm:text-[11px] font-mono-num text-white/90 shrink-0 px-1.5 py-0.5 rounded-full bg-black/25 backdrop-blur-sm">
                  {activeIndex + 1} / {slides.length}
                </span>
              )}
            </div>
          </button>
        )}

        {/* Prev / Next Carousel Buttons */}
        {slides.length > 1 && (
          <>
            <button
              type="button"
              onClick={(e) => stepSlide('prev', e)}
              aria-label={`Photo précédente de ${product?.name}`}
              className="absolute left-1.5 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full bg-white/85 hover:bg-white text-slate-900 shadow-sm flex items-center justify-center opacity-90 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 transition-all duration-200 hover:scale-105 active:scale-90"
            >
              <ChevronIcon direction="left" className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={(e) => stepSlide('next', e)}
              aria-label={`Photo suivante de ${product?.name}`}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full bg-white/85 hover:bg-white text-slate-900 shadow-sm flex items-center justify-center opacity-90 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 transition-all duration-200 hover:scale-105 active:scale-90"
            >
              <ChevronIcon direction="right" className="w-3.5 h-3.5" />
            </button>
          </>
        )}
      </div>

      {/* Color Swatches + Photo Manager Trigger */}
      {slides.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 min-h-[26px]">
          <div className="flex items-center gap-1.5 flex-wrap" role="group" aria-label={`Coloris de ${product?.name}`}>
            {slides.map((slide, idx) => {
              const isCurrent = idx === activeIndex
              return (
                <motion.button
                  key={slide.id || idx}
                  type="button"
                  onClick={() => jumpToSlide(idx)}
                  aria-label={`Voir coloris ${slide.colorName}`}
                  aria-pressed={isCurrent}
                  title={slide.colorName}
                  whileHover={{ scale: 1.18 }}
                  whileTap={{ scale: 0.9 }}
                  className={`w-6 h-6 sm:w-5 sm:h-5 rounded-full border transition-shadow duration-200 ${
                    isCurrent
                      ? 'border-slate-900 ring-2 ring-emerald-500/45 shadow-sm scale-110'
                      : 'border-slate-300'
                  }`}
                  style={{ backgroundColor: slide.colorHex || '#E5E7EB' }}
                />
              )
            })}
          </div>

          <button
            type="button"
            onClick={() => onOpenPhotoManager?.(product)}
            className="text-[11.5px] font-medium text-emerald-700 hover:text-emerald-900 hover:underline whitespace-nowrap shrink-0 py-0.5 px-1 transition-colors"
          >
            + Photos ({slides.length})
          </button>
        </div>
      )}
    </div>
  )
}
