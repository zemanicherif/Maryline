import { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { ChevronIcon, PlusIcon } from './Icons'
import { getNextCarouselIndex, normalizeProductPhotos } from '../lib/product-photos'

function CategoryStudioSilhouette({ category = 'Chemises', colorHex = '#D6C3A5' }) {
  const cat = String(category || '').toLowerCase()
  if (cat.includes('chaussure') || cat.includes('mocassin') || cat.includes('sneaker')) {
    return (
      <svg viewBox="0 0 120 100" className="w-24 h-20 drop-shadow-sm" fill="none" aria-hidden="true">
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
      <svg viewBox="0 0 120 110" className="w-24 h-22 drop-shadow-sm" fill="none" aria-hidden="true">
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
      <svg viewBox="0 0 120 100" className="w-24 h-20 drop-shadow-sm" fill="none" aria-hidden="true">
        <circle cx="60" cy="50" r="22" fill={colorHex} stroke="#1E293B" strokeWidth="2.5" />
        <circle cx="60" cy="50" r="14" fill="#FFFFFF" fillOpacity="0.65" stroke="#1E293B" strokeWidth="1.8" />
        <path d="M60 41V50L66 54" stroke="#1E293B" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M48 16H72V28H48V16ZM48 72H72V84H48V72Z" fill="#1E293B" fillOpacity="0.8" />
      </svg>
    )
  }
  if (cat.includes('ensemble')) {
    return (
      <svg viewBox="0 0 120 110" className="w-24 h-22 drop-shadow-sm" fill="none" aria-hidden="true">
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
      <svg viewBox="0 0 120 110" className="w-24 h-22 drop-shadow-sm" fill="none" aria-hidden="true">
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
    <svg viewBox="0 0 120 110" className="w-24 h-22 drop-shadow-sm" fill="none" aria-hidden="true">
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
  intervalMs = 3200,
  onOpenLightbox,
  onOpenPhotoManager,
}) {
  const slides = useMemo(
    () => normalizeProductPhotos(product?.photos, product?.variants),
    [product?.photos, product?.variants]
  )
  const [activeIndex, setActiveIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const [failedUrls, setFailedUrls] = useState({})

  useEffect(() => {
    setActiveIndex((prev) => (slides.length === 0 ? 0 : prev % slides.length))
  }, [slides.length])

  useEffect(() => {
    if (slides.length <= 1 || paused) return undefined
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => getNextCarouselIndex(prev, slides.length, 'next'))
    }, intervalMs)
    return () => window.clearInterval(timer)
  }, [slides.length, paused, intervalMs])

  const currentSlide = slides[activeIndex] || null
  const hasRealImage = Boolean(currentSlide?.url && !failedUrls[currentSlide.url])

  function stepSlide(direction, event) {
    event.stopPropagation()
    setActiveIndex((prev) => getNextCarouselIndex(prev, slides.length, direction))
  }

  return (
    <div
      className="space-y-2.5"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      data-testid={`product-carousel-${product?.id}`}
    >
      {/* Visual 4:3 Stage */}
      <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-[#ECEBE7] border border-slate-900/[0.06] group">
        {slides.length === 0 ? (
          <button
            type="button"
            onClick={() => onOpenPhotoManager?.(product)}
            className="w-full h-full flex flex-col items-center justify-center gap-2 text-slate-500 hover:text-slate-900 hover:bg-white/40 transition-colors p-4"
            aria-label={`Ajouter des photos pour ${product?.name}`}
          >
            <PlusIcon className="w-6 h-6 text-slate-400" />
            <span className="text-[12.5px] font-medium">Ajouter des photos du modèle</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onOpenLightbox?.(product, activeIndex)}
            className="block w-full h-full text-left relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            aria-label={`Agrandir la galerie de ${product?.name} (${currentSlide?.colorName || 'Aperçu'})`}
          >
            <motion.div
              key={`${currentSlide?.id || activeIndex}-${currentSlide?.url || 'studio'}`}
              initial={{ opacity: 0.45 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="w-full h-full"
            >
              {hasRealImage ? (
                <img
                  src={currentSlide.url}
                  alt={`${product?.name} · ${currentSlide.colorName}`}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setFailedUrls((prev) => ({ ...prev, [currentSlide.url]: true }))
                  }
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                />
              ) : (
                <div
                  className="w-full h-full flex flex-col items-center justify-center gap-2 p-4 relative"
                  style={{
                    background: `radial-gradient(circle at 30% 25%, #FFFFFF 0%, ${currentSlide?.colorHex || '#E5E7EB'}33 60%, #E7E5E4 100%)`,
                  }}
                >
                  <CategoryStudioSilhouette
                    category={product?.category}
                    colorHex={currentSlide?.colorHex || '#D6C3A5'}
                  />
                  <span className="text-[11.5px] font-medium text-slate-700 tracking-wide">
                    Teinte {currentSlide?.colorName}
                  </span>
                </div>
              )}
            </motion.div>

            {/* Measured contrast scrim at bottom */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/70 via-black/30 to-transparent"
            />

            {/* Active Color & Counter Readout */}
            <div className="pointer-events-none absolute inset-x-3 bottom-2.5 flex items-center justify-between gap-2 text-white">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className="w-3 h-3 rounded-full border border-white/90 shadow-sm shrink-0"
                  style={{ backgroundColor: currentSlide?.colorHex || '#E5E7EB' }}
                  aria-hidden="true"
                />
                <span className="text-[12px] font-medium truncate drop-shadow-sm">
                  {currentSlide?.colorName}
                </span>
              </div>
              {slides.length > 1 && (
                <span className="text-[11px] font-mono-num text-white/90 shrink-0">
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
              className="absolute left-1.5 top-1/2 -translate-y-1/2 w-10 h-10 sm:w-8 sm:h-8 rounded-full bg-white/85 hover:bg-white text-slate-900 shadow-sm flex items-center justify-center opacity-90 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
            >
              <ChevronIcon direction="left" className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={(e) => stepSlide('next', e)}
              aria-label={`Photo suivante de ${product?.name}`}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 w-10 h-10 sm:w-8 sm:h-8 rounded-full bg-white/85 hover:bg-white text-slate-900 shadow-sm flex items-center justify-center opacity-90 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
            >
              <ChevronIcon direction="right" className="w-3.5 h-3.5" />
            </button>
          </>
        )}
      </div>

      {/* Color Swatches + Slide Dots Strip */}
      {slides.length > 0 && (
        <div className="flex items-center justify-between gap-2 min-h-[26px]">
          <div className="flex items-center gap-1.5 flex-wrap" role="group" aria-label={`Coloris de ${product?.name}`}>
            {slides.map((slide, idx) => {
              const isCurrent = idx === activeIndex
              return (
                <button
                  key={slide.id || idx}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  aria-label={`Voir coloris ${slide.colorName}`}
                  aria-pressed={isCurrent}
                  title={slide.colorName}
                  className={`w-6 h-6 sm:w-5 sm:h-5 rounded-full border transition-transform ${
                    isCurrent
                      ? 'border-slate-900 ring-2 ring-emerald-500/40 scale-110'
                      : 'border-slate-300 hover:scale-105'
                  }`}
                  style={{ backgroundColor: slide.colorHex || '#E5E7EB' }}
                />
              )
            })}
          </div>

          <button
            type="button"
            onClick={() => onOpenPhotoManager?.(product)}
            className="text-[11.5px] font-medium text-emerald-700 hover:text-emerald-900 hover:underline whitespace-nowrap shrink-0 py-1 px-1"
          >
            + Photos ({slides.length})
          </button>
        </div>
      )}
    </div>
  )
}
