import { useEffect, useState } from 'react'
import CrmShell from '../components/CrmShell'
import { CheckIcon } from '../components/Icons'
import { LeadEditorModal } from '../components/LeadModal'

export default function SettingsPage() {
  const [settings, setSettings] = useState(null)
  const [counts, setCounts] = useState(null)
  const [leads, setLeads] = useState([])
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const [leadEditorOpen, setLeadEditorOpen] = useState(false)

  async function loadData() {
    const [sRes, lRes] = await Promise.all([fetch('/api/settings'), fetch('/api/leads')])
    if (sRes.ok) {
      const data = await sRes.json()
      setSettings(data.settings)
      setCounts(data.counts || null)
    }
    if (lRes.ok) setLeads((await lRes.json()).leads || [])
  }

  useEffect(() => {
    loadData()
  }, [])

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
        setNotice('Paramètres enregistrés.')
        window.setTimeout(() => setNotice(''), 2500)
      }
    } finally {
      setSaving(false)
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
          <h1 className="text-[22px] font-semibold text-slate-900">Paramètres de la boutique</h1>
          <p className="text-[13px] text-slate-500 mt-1">
            Identité commerciale, règles de relance automatique et préférences de messagerie.
          </p>
        </div>

        {!settings ? (
          <div className="py-10 text-[13px] text-slate-400">Chargement des paramètres…</div>
        ) : (
          <form onSubmit={handleSave} className="space-y-5">
            <section className="p-5 rounded-2xl liquid-glass-card space-y-4">
              <h2 className="text-[14px] font-semibold text-slate-900">Identité & Showroom</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1">
                  <span className="text-[12px] font-medium text-slate-700">Nom de l’enseigne</span>
                  <input
                    value={settings.boutique_name}
                    onChange={(e) => setSettings({ ...settings, boutique_name: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[12px] font-medium text-slate-700">Localisation / Atelier</span>
                  <input
                    value={settings.boutique_subtitle}
                    onChange={(e) => setSettings({ ...settings, boutique_subtitle: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[12px] font-medium text-slate-700">Responsable par défaut</span>
                  <select
                    value={settings.default_owner}
                    onChange={(e) => setSettings({ ...settings, default_owner: e.target.value })}
                    className="w-full h-9 px-2.5 rounded-lg liquid-glass-input text-[13px] outline-none"
                  >
                    <option value="MARYLINE">MARYLINE</option>
                    <option value="Fatou">Fatou</option>
                    <option value="Aïcha">Aïcha</option>
                    <option value="Moussa">Moussa</option>
                  </select>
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
              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-slate-700">Signature e-mail boutique</span>
                <input
                  value={settings.email_signature}
                  onChange={(e) => setSettings({ ...settings, email_signature: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] outline-none"
                />
              </label>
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
      </div>

      {notice && (
        <div role="status" className="fixed right-5 bottom-5 z-40 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-[12.5px] shadow-lg">
          {notice}
        </div>
      )}

      <LeadEditorModal open={leadEditorOpen} lead={null} onClose={() => setLeadEditorOpen(false)} onSaved={loadData} />
    </CrmShell>
  )
}
