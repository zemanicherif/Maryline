import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import CrmShell from '../components/CrmShell'
import { CheckIcon, CustomersIcon, SparklesIcon } from '../components/Icons'
import { LeadEditorModal } from '../components/LeadModal'
import LaunchAssistantModal from '../components/LaunchAssistantModal'
import TeamDirectoryModal from '../components/TeamDirectoryModal'
import { CardsWorkspaceSkeleton } from '../components/LiquidSkeleton'
import { authFetch } from '../lib/client-auth'
import { evaluateLaunchReadiness } from '../lib/launch-checklist'
import { useTeamSession } from '../lib/team-session-context'

export default function SettingsPage() {
  const teamSession = useTeamSession()
  const isOwner = Boolean(teamSession?.canManageTeam)

  const [settings, setSettings] = useState(null)
  const [counts, setCounts] = useState(null)
  const [leads, setLeads] = useState([])
  const [workers, setWorkers] = useState([])
  const [whatsappSetup, setWhatsappSetup] = useState({})
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const [leadEditorOpen, setLeadEditorOpen] = useState(false)
  const [teamModalOpen, setTeamModalOpen] = useState(false)
  const [launchModalOpen, setLaunchModalOpen] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const [resetting, setResetting] = useState(false)
  const [seedingDemo, setSeedingDemo] = useState(false)
  const settingsFormRef = useRef(null)

  const loadData = useCallback(async () => {
    const requests = [fetch('/api/settings'), fetch('/api/leads')]
    if (isOwner) {
      requests.push(authFetch('/api/workers'))
      requests.push(authFetch('/api/whatsapp/conversations'))
    }
    const [sRes, lRes, wRes, waRes] = await Promise.all(requests)
    if (sRes.ok) {
      const data = await sRes.json()
      setSettings(data.settings)
      setCounts(data.counts || null)
    }
    if (lRes.ok) setLeads((await lRes.json()).leads || [])
    if (wRes && wRes.ok) {
      const wData = await wRes.json()
      setWorkers(Array.isArray(wData.workers) ? wData.workers : [])
    }
    if (waRes && waRes.ok) {
      const waData = await waRes.json().catch(() => ({}))
      setWhatsappSetup(waData.setup || {})
    }
  }, [isOwner])

  useEffect(() => {
    loadData()
  }, [loadData])

  const readiness = useMemo(
    () =>
      evaluateLaunchReadiness({
        settings: settings || {},
        workers,
        counts: counts || {},
        whatsappSetup,
      }),
    [settings, workers, counts, whatsappSetup]
  )

  const ownerOptions = useMemo(() => {
    const names = workers
      .map((w) => w.firstName || w.shortName || w.name)
      .filter(Boolean)
    if (settings?.default_owner && !names.includes(settings.default_owner)) {
      names.unshift(settings.default_owner)
    }
    if (names.length === 0 && teamSession?.activeMember?.firstName) {
      names.push(teamSession.activeMember.firstName)
    }
    return names
  }, [workers, settings?.default_owner, teamSession?.activeMember?.firstName])

  async function handleSave(e) {
    e.preventDefault()
    if (!settings || saving) return
    setSaving(true)
    try {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      })
      if (res.ok) {
        const data = await res.json()
        setSettings(data.settings)
        if (teamSession?.refreshSession) {
          await teamSession.refreshSession()
        }
        setNotice('Paramètres enregistrés.')
        window.setTimeout(() => setNotice(''), 2500)
      }
    } finally {
      setSaving(false)
    }
  }

  async function handleResetWorkspace() {
    if (resetting || !teamSession?.resetWorkspaceToBlank) return
    setResetting(true)
    try {
      await teamSession.resetWorkspaceToBlank()
      await loadData()
      setConfirmReset(false)
      setNotice('Données de test vidées. Le catalogue MARYLINE, vos photos et votre équipe sont conservés.')
      window.setTimeout(() => setNotice(''), 3500)
    } catch (err) {
      setNotice(err.message || 'Opération impossible.')
      window.setTimeout(() => setNotice(''), 3000)
    } finally {
      setResetting(false)
    }
  }

  async function handleLoadDemo() {
    if (seedingDemo || !teamSession?.loadDemoWorkspace) return
    setSeedingDemo(true)
    try {
      await teamSession.loadDemoWorkspace()
      await loadData()
      setNotice('Jeu d’essai de démonstration chargé.')
      window.setTimeout(() => setNotice(''), 2500)
    } catch (err) {
      setNotice(err.message || 'Impossible de charger les données démo.')
      window.setTimeout(() => setNotice(''), 3000)
    } finally {
      setSeedingDemo(false)
    }
  }

  return (
    <CrmShell
      active="settings"
      breadcrumb="Paramètres"
      workspaceCounts={counts}
      leads={leads}
      onNewLead={() => setLeadEditorOpen(true)}
    >
      <div className="p-6 md:p-8 max-w-3xl space-y-6">
        <div>
          <h1 className="text-[22px] font-semibold text-slate-900">Paramètres de l’entreprise</h1>
          <p className="text-[13px] text-slate-500 mt-1">
            Identité commerciale, gestion des agents, permissions et préparation à la livraison client.
          </p>
        </div>

        {isOwner && (
          <section className="p-5 rounded-2xl liquid-glass-card flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-emerald-200/70">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[14px] font-semibold text-slate-900">
                  Assistant de lancement boutique (sans code)
                </h2>
                <span className={`text-[11.5px] font-mono-num font-bold ${readiness.readyForLaunch ? 'text-emerald-700' : 'text-amber-700'}`}>
                  {readiness.completedCount}/{readiness.totalCount} prêtes ({readiness.percent}%)
                </span>
              </div>
              <p className="text-[12.5px] text-slate-600">
                Préparez votre boutique propre sans données fictives et vérifiez les numéros WhatsApp de chaque vendeuse.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLaunchModalOpen(true)}
              data-testid="open-launch-assistant-btn"
              className="inline-flex items-center gap-2 h-9 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-[12.5px] font-medium whitespace-nowrap shrink-0"
            >
              <SparklesIcon className="w-4 h-4" />
              <span>Ouvrir l’assistant de lancement</span>
            </button>
          </section>
        )}

        {isOwner && (
          <section className="p-5 rounded-2xl liquid-glass-card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-[14px] font-semibold text-slate-900">
                Équipe commerciale & Codes PIN ({workers.length || 1})
              </h2>
              <p className="text-[12.5px] text-slate-600">
                Ajoutez de nouveaux agents commerciaux, définissez leur code PIN à 4 chiffres et choisissez leurs modules autorisés.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setTeamModalOpen(true)}
              data-testid="settings-manage-team-btn"
              className="inline-flex items-center gap-2 h-9 px-4 rounded-xl liquid-glass-btn-primary text-white text-[12.5px] font-medium whitespace-nowrap shrink-0"
            >
              <CustomersIcon className="w-4 h-4" />
              <span>Ajouter ou gérer les agents</span>
            </button>
          </section>
        )}

        {!settings ? (
          <CardsWorkspaceSkeleton count={2} columnsClass="grid-cols-1 gap-5" label="Chargement des paramètres" />
        ) : (
          <form ref={settingsFormRef} onSubmit={handleSave} className="space-y-5">
            <section className="p-5 rounded-2xl liquid-glass-card space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-[14px] font-semibold text-slate-900">Identité & Boutique en ligne</h2>
                  <p className="text-[12px] text-slate-500 mt-0.5">
                    Paramètres commerciaux, devise et cadence de suivi client.
                  </p>
                </div>
                <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-emerald-50/90 border border-emerald-200/80 text-[11px] font-semibold tracking-wider text-emerald-800 uppercase">
                  {settings.boutique_subtitle || 'FP ONLINE STORE'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <label className="block space-y-1">
                  <span className="text-[12px] font-medium text-slate-700">Nom de l’enseigne</span>
                  <input
                    value={settings.boutique_name || ''}
                    onChange={(e) => setSettings({ ...settings, boutique_name: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[12px] font-medium text-slate-700">Responsable par défaut</span>
                  <select
                    value={settings.default_owner || ''}
                    onChange={(e) => setSettings({ ...settings, default_owner: e.target.value })}
                    className="w-full h-9 px-2.5 rounded-lg liquid-glass-input text-[13px] outline-none"
                  >
                    {ownerOptions.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-[12px] font-medium text-slate-700">Devise principale</span>
                  <select
                    value={settings.currency || 'CFA'}
                    onChange={(e) => setSettings({ ...settings, currency: e.target.value })}
                    className="w-full h-9 px-2.5 rounded-lg liquid-glass-input text-[13px] outline-none"
                  >
                    <option value="CFA">Franc CFA (CFA)</option>
                    <option value="EUR">Euro (EUR)</option>
                    <option value="USD">Dollar (USD)</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-[12px] font-medium text-slate-700">Téléphone commercial</span>
                  <input
                    type="tel"
                    value={settings.business_phone || ''}
                    onChange={(e) => setSettings({ ...settings, business_phone: e.target.value })}
                    placeholder="Ex. +221 77 123 45 67"
                    className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] outline-none font-mono-num"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[12px] font-medium text-slate-700">Horaires du service client</span>
                  <input
                    value={settings.business_hours || ''}
                    onChange={(e) => setSettings({ ...settings, business_hours: e.target.value })}
                    placeholder="Lun–Sam · 09h00 – 19h30"
                    className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[12px] font-medium text-slate-700">Seuil alerte relance (jours)</span>
                  <input
                    type="number"
                    min="1"
                    max="60"
                    value={settings.followup_alert_days}
                    onChange={(e) => setSettings({ ...settings, followup_alert_days: Number(e.target.value) })}
                    className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] outline-none font-mono-num"
                  />
                </label>
              </div>
            </section>

            <section className="p-5 rounded-2xl liquid-glass-card space-y-3">
              <h2 className="text-[14px] font-semibold text-slate-900">Notifications & Messagerie</h2>
              <label className="flex items-center justify-between gap-3 py-1">
                <div>
                  <div className="text-[13px] font-medium text-slate-800">Accusé de réception WhatsApp</div>
                  <div className="text-[12px] text-slate-500">Proposer un modèle d’accueil dès qu’un prospect écrit.</div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.whatsapp_autoreply}
                  onChange={(e) => setSettings({ ...settings, whatsapp_autoreply: e.target.checked })}
                  className="w-4 h-4 accent-emerald-600"
                />
              </label>
              <label className="flex items-center justify-between gap-3 py-1 border-t border-emerald-950/[0.06] pt-3">
                <div>
                  <div className="text-[13px] font-medium text-slate-800">Alerte sonore boîte de réception</div>
                  <div className="text-[12px] text-slate-500">Émettre un signal discret lors des nouvelles commandes.</div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.inbox_sound}
                  onChange={(e) => setSettings({ ...settings, inbox_sound: e.target.checked })}
                  className="w-4 h-4 accent-emerald-600"
                />
              </label>
            </section>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 h-9 px-5 rounded-xl liquid-glass-btn-primary text-white text-[13px] font-medium disabled:opacity-50"
              >
                <CheckIcon className="w-4 h-4" />
                <span>{saving ? 'Enregistrement…' : 'Enregistrer les paramètres'}</span>
              </button>
            </div>
          </form>
        )}

        {isOwner && (
          <section className="p-5 rounded-2xl liquid-glass-card space-y-3.5 border border-white/80">
            <div>
              <h2 className="text-[14px] font-semibold text-slate-900">
                Données MARYLINE & Mise en service
              </h2>
              <p className="text-[12.5px] text-slate-600 mt-0.5">
                Videz uniquement les prospects, commandes et messages d’exemple pour démarrer au propre tout en gardant vos produits, photos, couleurs et votre équipe.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={seedingDemo}
                onClick={handleLoadDemo}
                className="h-9 px-3.5 rounded-xl liquid-glass-pill text-[12.5px] font-medium text-slate-700 hover:text-slate-950 disabled:opacity-60"
              >
                {seedingDemo ? 'Chargement…' : 'Restaurer l’exemple complet MARYLINE'}
              </button>

              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  data-testid="settings-reset-blank-btn"
                  className="h-9 px-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 hover:bg-red-100 text-[12.5px] font-medium"
                >
                  Vider les prospects & ventes de test (garder le catalogue)
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-2 p-2 rounded-xl bg-red-50 border border-red-200">
                  <span className="text-[12px] font-medium text-red-800 px-1">
                    Vider les dossiers d’exemple en gardant tous vos produits MARYLINE ?
                  </span>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="h-7 px-2.5 rounded-lg bg-white border border-slate-200 text-[12px] font-medium text-slate-700"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    disabled={resetting}
                    onClick={handleResetWorkspace}
                    data-testid="settings-confirm-reset-blank-btn"
                    className="h-7 px-2.5 rounded-lg bg-red-600 text-white text-[12px] font-medium disabled:opacity-60"
                  >
                    {resetting ? 'Nettoyage…' : 'Confirmer'}
                  </button>
                </div>
              )}
            </div>
          </section>
        )}
      </div>

      {notice && (
        <div role="status" className="fixed right-5 bottom-5 z-40 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-[12.5px] shadow-lg">
          {notice}
        </div>
      )}

      {isOwner && (
        <TeamDirectoryModal
          open={teamModalOpen}
          workers={workers}
          onClose={() => setTeamModalOpen(false)}
          onSaved={async () => {
            await loadData()
            if (teamSession?.refreshSession) await teamSession.refreshSession()
            if (teamSession?.refreshTeamChat) await teamSession.refreshTeamChat()
          }}
        />
      )}

      {isOwner && (
        <LaunchAssistantModal
          open={launchModalOpen}
          settings={settings}
          workers={workers}
          counts={counts}
          whatsappSetup={whatsappSetup}
          onClose={() => setLaunchModalOpen(false)}
          onResetDemo={handleResetWorkspace}
          onOpenTeam={() => setTeamModalOpen(true)}
          onFocusSettings={() => {
            settingsFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
          }}
          onWorkersUpdated={async () => {
            await loadData()
            if (teamSession?.refreshSession) await teamSession.refreshSession()
          }}
        />
      )}

      <LeadEditorModal open={leadEditorOpen} lead={null} onClose={() => setLeadEditorOpen(false)} onSaved={loadData} />
    </CrmShell>
  )
}
