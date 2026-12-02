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
  const [setupCode, setSetupCode] = useState('')
  const [confirmReplaceDemo, setConfirmReplaceDemo] = useState(false)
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
    if (!previewOnly && setupCode.trim().length < 24) {
      setError('Saisissez le code privé de configuration fourni par la propriétaire.')
      return
    }
    if (replaceDemo && !confirmReplaceDemo) {
      setError('Confirmez que vous souhaitez effacer les données de démonstration.')
      return
    }

    setSubmitting(true)
    try {
      await onSetup({
        boutiqueName: boutiqueName.trim(),
        boutiqueSubtitle: boutiqueSubtitle.trim(),
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: phone.trim(),
        role: role.trim() || 'Propriétaire & Gérant(e)',
        pin,
        setupCode: setupCode.trim(),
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
            Configurer votre espace entreprise
          </h1>
          <p className="mt-1.5 text-[13.5px] text-slate-600 max-w-lg leading-relaxed">
            Cette configuration se fait une seule fois. Après sa création, vous entrerez dans votre espace propriétaire ; lors de vos prochaines visites, vous vous connecterez avec votre prénom et votre PIN. Vous pourrez ensuite créer les accès de vos employés.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {replaceDemo && !previewOnly && (
            <div className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50/80 p-4">
              <p className="text-[12.5px] leading-relaxed text-amber-950">
                La validation créera l’espace Maryline à zéro et remplacera les données de démonstration actuelles : prospects, produits, commandes, messages et autres contenus du CRM.
              </p>
              <label className="flex items-start gap-2 text-[12px] font-medium text-amber-950">
                <input
                  type="checkbox"
                  checked={confirmReplaceDemo}
                  onChange={(event) => setConfirmReplaceDemo(event.target.checked)}
                  className="mt-0.5 accent-amber-700"
                />
                <span>Je confirme l’effacement des données de démonstration et la création de l’espace Maryline.</span>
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
                placeholder="Ex. Plateau, Dakar"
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
                placeholder="Ex. +221 77 000 00 00"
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

          {!previewOnly && (
            <label className="block text-[12px] font-semibold text-slate-800">
              Code privé de première configuration *
              <input
                id="setup-owner-access-code"
                type="password"
                autoComplete="off"
                required
                minLength={24}
                value={setupCode}
                onChange={(event) => {
                  setError('')
                  setSetupCode(event.target.value)
                }}
                placeholder="Code privé fourni par la propriétaire"
                className="mt-1 w-full h-11 px-4 rounded-xl liquid-glass-input text-[13.5px] text-slate-950 outline-none"
              />
              <span className="mt-1 block font-normal text-slate-500">
                Ce code n’est pas le PIN de connexion. Il autorise uniquement la création initiale de l’espace.
              </span>
            </label>
          )}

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
