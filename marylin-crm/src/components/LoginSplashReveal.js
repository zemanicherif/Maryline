import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'

export default function LoginSplashReveal({
  member,
  boutiqueName = 'MARYLINE',
  onComplete,
  duration = 2400,
}) {
  const [phase, setPhase] = useState('intro') // 'intro' -> 'drop' -> 'done'

  const memberName = member?.shortName || member?.firstName || member?.name || 'Bienvenue'
  const memberRole = member?.space === 'proprietaire' ? 'Propriétaire · Direction' : (member?.role || 'Conseiller Commercial')

  useEffect(() => {
    // Phase 1: Intro scale & shine for 1.6s
    const timerDrop = setTimeout(() => {
      setPhase('drop')
    }, 1600)

    // Phase 2: Finish after total duration
    const timerDone = setTimeout(() => {
      if (onComplete) onComplete()
    }, duration)

    return () => {
      clearTimeout(timerDrop)
      clearTimeout(timerDone)
    }
  }, [duration, onComplete])

  return (
    <AnimatePresence>
      {phase !== 'done' && (
        <motion.div
          key="maryline-login-splash"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, y: 80, transition: { duration: 0.5, ease: [0.16, 1, 0.3, 1] } }}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden cursor-pointer select-none"
          onClick={() => onComplete && onComplete()}
          title="Cliquer pour accéder directement au CRM"
        >
          {/* Base Backdrop: Luxury Broken Linen / Lin Cassé & Refractive Glass */}
          <motion.div
            className="absolute inset-0 bg-[#FBF9F5]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ y: '100%', opacity: 0 }}
            transition={{ duration: 0.7, ease: [0.32, 0.72, 0, 1] }}
            style={{
              backgroundImage: `
                radial-gradient(circle at 50% 40%, rgba(255, 255, 255, 0.95) 0%, rgba(247, 242, 233, 0.9) 45%, rgba(236, 227, 212, 0.95) 100%),
                repeating-linear-gradient(45deg, rgba(200, 185, 160, 0.05) 0px, rgba(200, 185, 160, 0.05) 1px, transparent 1px, transparent 6px),
                repeating-linear-gradient(-45deg, rgba(200, 185, 160, 0.05) 0px, rgba(200, 185, 160, 0.05) 1px, transparent 1px, transparent 6px)
              `,
            }}
          />

          {/* Ambient Refractive Light Shimmers */}
          <motion.div
            className="absolute w-[500px] h-[500px] rounded-full pointer-events-none"
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{
              scale: phase === 'drop' ? 1.4 : [0.9, 1.15, 1],
              opacity: phase === 'drop' ? 0 : [0.3, 0.65, 0.45],
            }}
            transition={{ duration: 2.2, ease: 'easeInOut' }}
            style={{
              background: 'radial-gradient(circle, rgba(16, 185, 129, 0.18) 0%, rgba(217, 180, 114, 0.12) 40%, transparent 70%)',
              filter: 'blur(40px)',
            }}
          />

          {/* Central Container: Grand Circular Logo & Welcome Animation */}
          <div className="relative z-10 flex flex-col items-center text-center px-6 max-w-lg">
            {/* Grand Circular Logo with Multi-layer Bezel */}
            <motion.div
              initial={{ scale: 0.7, opacity: 0, y: 20 }}
              animate={
                phase === 'drop'
                  ? {
                      y: [0, -10, 160],
                      scale: [1, 1.05, 0.85],
                      opacity: [1, 1, 0],
                      transition: { duration: 0.75, ease: [0.32, 0.72, 0, 1] },
                    }
                  : {
                      scale: 1,
                      opacity: 1,
                      y: 0,
                      transition: {
                        type: 'spring',
                        stiffness: 260,
                        damping: 22,
                        delay: 0.1,
                      },
                    }
              }
              className="relative flex items-center justify-center"
            >
              {/* Outer Golden/Champagne Halo Ring */}
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ duration: 18, repeat: Infinity, ease: 'linear' }}
                className="absolute -inset-4 sm:-inset-5 rounded-full border border-amber-300/40 pointer-events-none"
                style={{
                  borderStyle: 'dashed',
                  borderDasharray: '6 8',
                }}
              />

              {/* Pulsing Emerald Glow Ring */}
              <motion.div
                animate={{
                  scale: [1, 1.06, 1],
                  opacity: [0.5, 0.85, 0.5],
                }}
                transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
                className="absolute -inset-2.5 sm:-inset-3 rounded-full bg-gradient-to-tr from-emerald-500/20 via-amber-400/20 to-teal-400/20 blur-sm pointer-events-none"
              />

              {/* Solid Circular Bezel */}
              <div className="relative w-36 h-36 sm:w-44 sm:h-44 rounded-full p-2 bg-gradient-to-br from-white via-[#F5EFEB] to-[#E5DAC8] shadow-[0_20px_45px_-10px_rgba(30,25,18,0.35),0_0_0_1px_rgba(255,255,255,0.9)] flex items-center justify-center overflow-hidden">
                {/* Circular Logo Image */}
                <img
                  src="/assets/aistudio/ba642935-e668-43db-8e8c-db1e8775f408_5c67b4a8.jpg"
                  alt={`Logo ${boutiqueName}`}
                  className="w-full h-full rounded-full object-cover scale-[1.14] shadow-inner"
                />

                {/* Glass Luster Reflection */}
                <div
                  className="absolute inset-0 rounded-full pointer-events-none"
                  style={{
                    background: 'linear-gradient(135deg, rgba(255,255,255,0.65) 0%, rgba(255,255,255,0) 50%, rgba(16,185,129,0.08) 100%)',
                  }}
                />
              </div>
            </motion.div>

            {/* Typography & Personalized Greeting */}
            <motion.div
              initial={{ opacity: 0, y: 15 }}
              animate={
                phase === 'drop'
                  ? { y: 60, opacity: 0, transition: { duration: 0.45 } }
                  : { opacity: 1, y: 0, transition: { delay: 0.35, duration: 0.5 } }
              }
              className="mt-6 space-y-2"
            >
              <div className="text-[11px] font-semibold tracking-[0.35em] uppercase text-emerald-800">
                {boutiqueName} · Maison de Couture
              </div>

              <h1 className="font-display text-[26px] sm:text-[32px] font-bold text-slate-900 tracking-tight">
                Bienvenue, {memberName}
              </h1>

              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/70 border border-slate-300/70 text-[12px] font-medium text-slate-700 shadow-sm">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>{memberRole}</span>
                <span className="text-slate-400">·</span>
                <span className="text-slate-500 font-mono-num">Session active</span>
              </div>
            </motion.div>

            {/* Cinematic Progress Bar (Linen transfer) */}
            <motion.div
              initial={{ opacity: 0, scaleX: 0 }}
              animate={
                phase === 'drop'
                  ? { opacity: 0, scaleX: 1.2 }
                  : { opacity: 1, scaleX: 1, transition: { delay: 0.45, duration: 1.1, ease: 'easeInOut' } }
              }
              className="mt-6 w-44 sm:w-56 h-1 rounded-full bg-slate-300/50 overflow-hidden relative"
            >
              <motion.div
                className="h-full bg-gradient-to-r from-emerald-500 via-teal-500 to-amber-500 rounded-full"
                initial={{ x: '-100%' }}
                animate={{ x: '0%' }}
                transition={{ duration: 1.4, ease: 'easeInOut' }}
              />
            </motion.div>

            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: phase === 'drop' ? 0 : 0.7 }}
              transition={{ delay: 0.6 }}
              className="mt-3 text-[11.5px] text-slate-500"
            >
              Ouverture de l’espace commercial…
            </motion.p>
          </div>

          {/* Quick Skip Button in top right */}
          <div className="absolute top-5 right-5 z-20">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                if (onComplete) onComplete()
              }}
              className="px-3 py-1.5 rounded-full bg-white/70 hover:bg-white text-slate-600 hover:text-slate-950 text-[11.5px] font-medium border border-slate-200/80 shadow-sm transition-all"
            >
              Passer →
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
