import { useState } from 'react'
import { ArrowRightIcon, LockIcon, MarylineHeroMark } from './Icons'

export default function OwnerSetupScreen({
  onSetup,
  onLoadDemo,
  previewOnly = false,
  replaceDemo = false,
}) {
  const [boutiqueName, setBoutiqueName] = useState('')
  const [boutiqueSubtitle, setBoutiqueSubtitle] = useState('')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [phone, setPhone] = useState('')
  const [role, setRole] = useState('Propriétaire & Gérant(e)')
  const [pin, setPin] = useState('')
  const [pinConfirm, setPinConfirm] = useState('')
  const [confirmReplaceDemo, setConfirmReplaceDemo] = useState(false)
  const [showInitialTeam, setShowInitialTeam] = useState(false)
  const [initialAgents, setInitialAgents] = useState([{ firstName: '', phone: '', pin: '1234' }])
  const [submitting, setSubmitting] = useState(false)
  const [demoLoading, setDemoLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e) {
    e.preventDefault()
    if (previewOnly) return
    if (submitting || demoLoading) return
    setError('')

    if (!boutiqueName.trim()) {
      setError('Veuillez saisir le nom de votre entreprise ou boutique.')
      return
    }
    if (!firstName.trim()) {
      setError('Veuillez saisir votre prénom.')
      return
    }
    if (!/^\d{4}$/.test(pin)) {
      setError('Votre code PIN personnel doit contenir exactement 4 chiffres.')
      return
    }
    if (pin !== pinConfirm) {
      setError('Les deux codes PIN ne correspondent pas.')
      return
    }
    if (replaceDemo && !confirmReplaceDemo) {
      setError('Confirmez que vous souhaitez effacer les données de démonstration.')
      return
    }

    setSubmitting(true)
    try {
      const cleanedAgents = showInitialTeam
        ? initialAgents
            .map((a) => ({
              firstName: String(a.firstName || '').trim(),
              phone: String(a.phone || '').trim(),
              pin: String(a.pin || '1234').replace(/[^\d]/g, '').slice(0, 4) || '1234',
            }))
            .filter((a) => a.firstName.length > 0)
        : []
      await onSetup({
        boutiqueName: boutiqueName.trim(),
        boutiqueSubtitle: boutiqueSubtitle.trim(),
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: phone.trim(),
        businessPhone: phone.trim(),
        role: role.trim() || 'Propriétaire & Gérant(e)',
        pin,
        initialAgents: cleanedAgents,
        replaceDemo,
        confirmReplaceDemo,
      })
    } catch (err) {
      setError(err?.message || 'Impossible de créer votre espace propriétaire.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleLoadDemo() {
    if (submitting || demoLoading || !onLoadDemo) return
    setError('')
    setDemoLoading(true)
    try {
      await onLoadDemo()
    } catch (err) {
      setError(err?.message || 'Impossible de charger les données d’exemple.')
    } finally {
      setDemoLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-2xl liquid-glass-modal rounded-3xl p-6 sm:p-8 border border-white/85 shadow-2xl">
        <div className="flex flex-col items-center text-center">
          <MarylineHeroMark className="w-11 h-11 mb-3" />
          {previewOnly && (
            <div className="mb-3 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-[11px] font-semibold text-amber-800">
              Aperçu de présentation · aucune information ne sera enregistrée
            </div>
          )}
          <h1 className="font-display text-[24px] sm:text-[28px] font-bold tracking-tight text-slate-950 text-balance">
            Lancer votre espace boutique
          </h1>
          <p className="mt-1.5 text-[13.5px] text-slate-600 max-w-lg leading-relaxed">
            Configurez votre enseigne en une fois, sans données fictives. Lors de vos prochaines visites, vous vous connecterez avec votre prénom et votre code PIN.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {replaceDemo && !previewOnly && (
            <div className="space-y-3 rounded-2xl border-2 border-amber-400 bg-amber-100/90 p-4 shadow-sm">
              <p className="text-[13.5px] font-bold leading-relaxed text-black">
                La validation créera l’espace Maryline à zéro et remplacera les données de démonstration actuelles : prospects, produits, commandes, messages et autres contenus du CRM.
              </p>
              <label className="flex items-start gap-2.5 text-[13px] font-extrabold text-black cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmReplaceDemo}
                  onChange={(event) => setConfirmReplaceDemo(event.target.checked)}
                  className="w-4 h-4 mt-0.5 accent-amber-600 shrink-0 cursor-pointer"
                />
                <span className="text-black font-extrabold">Je confirme l’effacement des données de démonstration et la création de l’espace Maryline.</span>
              </label>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="block text-[12px] font-semibold text-slate-800">
              Nom de l’entreprise / boutique *
              <input
                id="setup-boutique-name"
                type="text"
                required
                value={boutiqueName}
                onChange={(e) => {
                  setError('')
                  setBoutiqueName(e.target.value)
                }}
                placeholder="Ex. Maison Awa"
                className="mt-1 w-full h-10 px-3.5 rounded-xl liquid-glass-input text-[13.5px] text-slate-950 outline-none"
              />
            </label>

            <label className="block text-[12px] font-semibold text-slate-800">
              Ville ou showroom
              <input
                id="setup-boutique-subtitle"
                type="text"
                value={boutiqueSubtitle}
                onChange={(e) => setBoutiqueSubtitle(e.target.value)}
                placeholder="Ex. Ouaga 2000, Ouagadougou"
                className="mt-1 w-full h-10 px-3.5 rounded-xl liquid-glass-input text-[13.5px] text-slate-950 outline-none"
              />
            </label>

            <label className="block text-[12px] font-semibold text-slate-800">
              Votre prénom *
              <input
                id="setup-owner-firstname"
                type="text"
                required
                value={firstName}
                onChange={(e) => {
                  setError('')
                  setFirstName(e.target.value)
                }}
                placeholder="Ex. Mariam"
                className="mt-1 w-full h-10 px-3.5 rounded-xl liquid-glass-input text-[13.5px] text-slate-950 outline-none"
              />
            </label>

            <label className="block text-[12px] font-semibold text-slate-800">
              Votre nom
              <input
                id="setup-owner-lastname"
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="Ex. Diallo"
                className="mt-1 w-full h-10 px-3.5 rounded-xl liquid-glass-input text-[13.5px] text-slate-950 outline-none"
              />
            </label>

            <label className="block text-[12px] font-semibold text-slate-800">
              Téléphone du gérant
              <input
                id="setup-owner-phone"
                type="tel"
                autoComplete="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Ex. +226 70 00 00 00"
                className="mt-1 w-full h-10 px-3.5 rounded-xl liquid-glass-input text-[13.5px] text-slate-950 outline-none"
              />
            </label>

            <label className="block text-[12px] font-semibold text-slate-800 sm:col-span-2">
              Votre fonction dans l’entreprise *
              <input
                id="setup-owner-role"
                type="text"
                required
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="Propriétaire & Fondatrice"
                className="mt-1 w-full h-10 px-3.5 rounded-xl liquid-glass-input text-[13.5px] text-slate-950 outline-none"
              />
            </label>
          </div>

          <div className="p-4 rounded-2xl bg-white/55 border border-white/90 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="block text-[12px] font-semibold text-slate-800">
              <span className="inline-flex items-center gap-1.5">
                <LockIcon className="w-3.5 h-3.5 text-emerald-700" />
                <span>Code PIN personnel (4 chiffres) *</span>
              </span>
              <input
                id="setup-owner-pin"
                type="password"
                inputMode="numeric"
                required
                maxLength={4}
                value={pin}
                onChange={(e) => {
                  setError('')
                  setPin(e.target.value.replace(/[^\d]/g, '').slice(0, 4))
                }}
                placeholder="••••"
                className="mt-1.5 w-full h-11 px-4 rounded-xl liquid-glass-input text-[18px] tracking-[0.35em] font-mono-num text-center text-slate-950 outline-none"
              />
            </label>

            <label className="block text-[12px] font-semibold text-slate-800">
              <span>Confirmer votre code PIN *</span>
              <input
                id="setup-owner-pin-confirm"
                type="password"
                inputMode="numeric"
                required
                maxLength={4}
                value={pinConfirm}
                onChange={(e) => {
                  setError('')
                  setPinConfirm(e.target.value.replace(/[^\d]/g, '').slice(0, 4))
                }}
                placeholder="••••"
                className="mt-1.5 w-full h-11 px-4 rounded-xl liquid-glass-input text-[18px] tracking-[0.35em] font-mono-num text-center text-slate-950 outline-none"
              />
            </label>
          </div>

          <div className="p-4 rounded-2xl bg-white/50 border border-white/85 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[12.5px] font-semibold text-slate-900">
                  Équipe & numéros WhatsApp dès le démarrage (optionnel)
                </div>
                <div className="text-[11.5px] text-slate-500">
                  Ajoutez 1 ou plusieurs vendeuses maintenant, ou complétez plus tard dans Paramètres.
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowInitialTeam((prev) => !prev)}
                className="h-8 px-3 rounded-lg liquid-glass-pill text-[12px] font-medium text-emerald-800 whitespace-nowrap shrink-0"
              >
                {showInitialTeam ? 'Masquer' : '+ Ajouter des vendeuses'}
              </button>
            </div>
            {showInitialTeam && (
              <div className="space-y-2.5 pt-1">
                {initialAgents.map((agent, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      value={agent.firstName}
                      onChange={(e) =>
                        setInitialAgents((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, firstName: e.target.value } : row))
                        )
                      }
                      placeholder="Prénom (ex. Fatou)"
                      aria-label={`Prénom vendeuse ${idx + 1}`}
                      className="sm:col-span-4 h-9 px-3 rounded-lg liquid-glass-input text-[12.5px] outline-none"
                    />
                    <input
                      type="tel"
                      value={agent.phone}
                      onChange={(e) =>
                        setInitialAgents((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, phone: e.target.value } : row))
                        )
                      }
                      placeholder="WhatsApp (+226…)"
                      aria-label={`Numéro WhatsApp vendeuse ${idx + 1}`}
                      className="sm:col-span-5 h-9 px-3 rounded-lg liquid-glass-input text-[12.5px] font-mono-num outline-none"
                    />
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      value={agent.pin}
                      onChange={(e) =>
                        setInitialAgents((prev) =>
                          prev.map((row, i) =>
                            i === idx
                              ? { ...row, pin: e.target.value.replace(/[^\d]/g, '').slice(0, 4) }
                              : row
                          )
                        )
                      }
                      placeholder="PIN (1234)"
                      aria-label={`Code PIN vendeuse ${idx + 1}`}
                      className="sm:col-span-2 h-9 px-2.5 rounded-lg liquid-glass-input text-[12.5px] font-mono-num text-center outline-none"
                    />
                    {initialAgents.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setInitialAgents((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="sm:col-span-1 h-9 px-2 rounded-lg text-[12px] text-red-700 hover:bg-red-50"
                        aria-label={`Supprimer vendeuse ${idx + 1}`}
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
                {initialAgents.length < 5 && (
                  <button
                    type="button"
                    onClick={() =>
                      setInitialAgents((prev) => [...prev, { firstName: '', phone: '', pin: '1234' }])
                    }
                    className="text-[12px] font-medium text-emerald-800 hover:underline"
                  >
                    + Ajouter une autre vendeuse
                  </button>
                )}
              </div>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-[12.5px]"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={previewOnly || submitting || demoLoading || (replaceDemo && !confirmReplaceDemo)}
            data-testid="setup-owner-submit-btn"
            className="w-full h-11 px-5 rounded-xl liquid-glass-btn-primary text-white text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50 accordee-transition"
          >
            <span>
              {previewOnly
                ? 'Aperçu uniquement · enregistrement désactivé'
                : submitting
                ? 'Création de votre espace…'
                : replaceDemo
                ? 'Effacer la démo et créer l’espace Maryline'
                : 'Créer mon espace propriétaire'}
            </span>
            <ArrowRightIcon className="w-4 h-4" />
          </button>
        </form>

        {onLoadDemo && !previewOnly && (
          <div className="mt-5 pt-4 border-t border-slate-900/[0.06] flex flex-col sm:flex-row items-center justify-between gap-2 text-[12px] text-slate-500">
            <span>Vous souhaitez simplement explorer un exemple rempli avant la livraison ?</span>
            <button
              type="button"
              onClick={handleLoadDemo}
              disabled={submitting || demoLoading}
              data-testid="setup-load-demo-btn"
              className="font-semibold text-emerald-800 hover:text-emerald-950 underline underline-offset-4 whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {demoLoading ? 'Chargement…' : 'Charger un jeu d’essai (Démo)'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
