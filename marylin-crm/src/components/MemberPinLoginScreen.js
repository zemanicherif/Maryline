import { useState } from 'react'
import { LockIcon, MarylineHeroMark, ArrowRightIcon } from './Icons'

export default function MemberPinLoginScreen({
  boutiqueName = 'MARYLINE',
  onLogin,
  loading = false,
}) {
  const [firstName, setFirstName] = useState('')
  const [pin, setPin] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const resolvedTitle = String(boutiqueName || '').trim() || 'MARYLINE'

  async function submitPin(e) {
    if (e) e.preventDefault()
    if (submitting || loading) return
    const cleanFirstName = firstName.trim()
    const cleanPin = pin.trim()
    if (!cleanFirstName) {
      setError('Veuillez saisir votre prénom.')
      return
    }
    if (!/^\d{4}$/.test(cleanPin)) {
      setError('Veuillez saisir votre code PIN à 4 chiffres.')
      return
    }
    setSubmitting(true)
    setError('')
    try {
      await onLogin(cleanFirstName, cleanPin)
      setPin('')
    } catch (err) {
      setError(err?.message || 'Prénom ou code PIN à 4 chiffres incorrect.')
      setPin('')
    } finally {
      setSubmitting(false)
    }
  }

  function handleDigitPress(digit) {
    setError('')
    setPin((prev) => (prev.length >= 4 ? prev : `${prev}${digit}`))
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md liquid-glass-modal rounded-3xl p-6 sm:p-8 border border-white/85 shadow-2xl">
        <div className="flex flex-col items-center text-center">
          <div className="relative mb-3 flex items-center justify-center">
            <span className="w-16 h-16 rounded-full bg-white flex items-center justify-center shadow-[0_10px_25px_-5px_rgba(16,185,129,0.3)] border-2 border-white/90 overflow-hidden">
              <img
                src="/assets/aistudio/ba642935-e668-43db-8e8c-db1e8775f408_5c67b4a8.jpg"
                alt={resolvedTitle}
                className="w-full h-full object-cover scale-[1.14]"
              />
            </span>
          </div>
          <h1 className="font-display text-[23px] sm:text-[26px] font-bold tracking-tight text-slate-950 text-balance">
            {resolvedTitle} · Connexion
          </h1>
          <p className="mt-1.5 text-[13px] text-slate-600 max-w-sm leading-relaxed">
            Votre espace entreprise est prêt. Connectez-vous avec votre prénom et code PIN à 4 chiffres.
          </p>


        </div>

        <form onSubmit={submitPin} className="mt-5 space-y-4">
          <label className="block text-[12px] font-semibold text-slate-800">
            Votre prénom
            <input
              id="login-firstname-input"
              type="text"
              autoComplete="given-name"
              required
              value={firstName}
              onChange={(e) => {
                setError('')
                setFirstName(e.target.value)
              }}
              placeholder="Ex. Maryline"
              className="mt-1.5 w-full h-11 px-4 rounded-xl liquid-glass-input text-[14.5px] text-slate-950 outline-none"
            />
          </label>

          <div className="p-4 rounded-2xl bg-white/55 border border-white/90 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="member-pin-input"
                className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-slate-800"
              >
                <LockIcon className="w-3.5 h-3.5 text-emerald-700" />
                <span>Code PIN personnel</span>
              </label>
              <span className="text-[11px] text-slate-500">4 chiffres</span>
            </div>

            <input
              id="member-pin-input"
              type="password"
              inputMode="numeric"
              autoComplete="current-password"
              maxLength={4}
              value={pin}
              onChange={(e) => {
                setError('')
                setPin(e.target.value.replace(/[^\d]/g, '').slice(0, 4))
              }}
              placeholder="••••"
              className="w-full h-11 px-4 rounded-xl liquid-glass-input text-[20px] tracking-[0.45em] font-mono-num text-center text-slate-950 outline-none"
            />

            {/* Tactile 4-Digit PIN Keypad */}
            <div className="grid grid-cols-6 gap-1.5 pt-1">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => handleDigitPress(digit)}
                  className="h-9 rounded-lg bg-white/80 hover:bg-white border border-slate-200/80 text-[13.5px] font-mono-num font-semibold text-slate-800 accordee-transition"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setError('')
                  setPin((prev) => prev.slice(0, -1))
                }}
                className="col-span-2 h-9 rounded-lg bg-slate-100/85 hover:bg-slate-200/80 border border-slate-200/80 text-[12px] font-medium text-slate-700 accordee-transition"
              >
                Effacer
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-[12.5px]"
              >
                {error}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting || loading || !firstName.trim() || pin.length !== 4}
            className="w-full h-11 px-5 rounded-xl liquid-glass-btn-primary text-white text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-45 accordee-transition"
          >
            <span>{submitting ? 'Vérification…' : 'Déverrouiller mon espace'}</span>
            <ArrowRightIcon className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  )
}
