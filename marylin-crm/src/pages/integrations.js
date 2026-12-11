import { useEffect, useState } from 'react'
import CrmShell from '../components/CrmShell'
import { IntegrationsIcon } from '../components/Icons'
import { LeadEditorModal } from '../components/LeadModal'
import { CardsWorkspaceSkeleton } from '../components/LiquidSkeleton'
import { formatRelativeActivity } from '../lib/crm-metrics'

export default function IntegrationsPage() {
  const [integrations, setIntegrations] = useState([])
  const [counts, setCounts] = useState(null)
  const [whatsappSetup, setWhatsappSetup] = useState(null)
  const [leads, setLeads] = useState([])
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState('')
  const [leadEditorOpen, setLeadEditorOpen] = useState(false)

  async function loadData() {
    try {
      const [iRes, lRes] = await Promise.all([fetch('/api/integrations'), fetch('/api/leads')])
      if (iRes.ok) {
        const data = await iRes.json()
        setIntegrations(data.integrations || [])
        setCounts(data.counts || null)
        setWhatsappSetup(data.whatsappSetup || null)
      }
      if (lRes.ok) setLeads((await lRes.json()).leads || [])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  function flash(msg) {
    setNotice(msg)
    window.setTimeout(() => setNotice(''), 2600)
  }

  async function toggleConnector(item) {
    const res = await fetch('/api/integrations', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: item.id, connected: !item.connected }),
    })
    if (res.ok) {
      const data = await res.json()
      setIntegrations(data.integrations || [])
      flash(`${item.name} ${!item.connected ? 'activé' : 'mis en pause'}.`)
    }
  }

  async function testSync(item) {
    const res = await fetch('/api/integrations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: item.id }),
    })
    if (res.ok) {
      const data = await res.json()
      setIntegrations(data.integrations || [])
      flash(`Synchronisation ${item.name} vérifiée.`)
    }
  }

  return (
    <CrmShell
      active="integrations"
      breadcrumb="Intégrations"
      workspaceCounts={counts}
      leads={leads}
      onNewLead={() => setLeadEditorOpen(true)}
    >
      <div className="p-6 md:p-8 max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-[22px] font-semibold text-slate-900">Intégrations & Automatisations</h1>
            <p className="text-[13px] text-slate-500 mt-1">
              Connecteurs actifs entre MARYLINE CRM, votre webhook n8n et vos canaux sociaux.
            </p>
          </div>
          <div className="text-[12px] font-mono-num text-slate-600 px-3 py-1.5 rounded-xl liquid-glass-pill">
            Endpoint webhook : POST /api/webhook/n8n
          </div>
        </div>

        {loading ? (
          <CardsWorkspaceSkeleton count={4} columnsClass="grid-cols-1 md:grid-cols-2 gap-4" label="Chargement des intégrations" />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {integrations.map((item) => (
              <article key={item.id} className="p-5 rounded-2xl liquid-glass-card flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-9 h-9 rounded-xl bg-white/90 border border-white shadow-sm flex items-center justify-center text-slate-800 shrink-0">
                        <IntegrationsIcon className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-[11.5px] text-slate-500">{item.category}</div>
                        <h2 className="text-[14.5px] font-semibold text-slate-900 truncate">{item.name}</h2>
                      </div>
                    </div>
                    <span
                      className={`text-[11.5px] font-medium px-2 py-0.5 rounded-md border shrink-0 ${
                        item.id === 'whatsapp'
                          ? whatsappSetup?.ready
                            ? whatsappSetup?.demo
                              ? 'bg-sky-50 text-sky-800 border-sky-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                          : item.connected
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
                          : 'bg-slate-100 text-slate-600 border-slate-200'
                      }`}
                    >
                      {item.id === 'whatsapp'
                        ? whatsappSetup?.demo ? 'Démo locale' : whatsappSetup?.ready ? 'Configuration prête' : 'À configurer'
                        : item.connected ? 'Connecté' : 'En pause'}
                    </span>
                  </div>
                  <p className="text-[12.5px] text-slate-600 leading-relaxed">
                    {item.id === 'whatsapp'
                      ? whatsappSetup?.demo
                        ? 'Mode démo local actif : conversations et envois simulés, aucun message transmis à WhatsApp ou Meta.'
                        : 'WhatsApp Cloud API officiel de Meta. La présence des variables ne remplace pas un test réel du webhook et du numéro.'
                      : item.description}
                  </p>
                  {item.id === 'whatsapp' && whatsappSetup && (
                    <ul className="space-y-1 text-[11.5px] text-slate-600">
                      <li>Meta — envoi : {whatsappSetup.meta.api ? 'prêt' : 'à configurer'}</li>
                      <li>Meta — webhook signé : {whatsappSetup.meta.webhook ? 'prêt' : 'à configurer'}</li>
                      <li>Supabase — stockage : {whatsappSetup.supabase.storage ? 'prêt' : 'à configurer'}</li>
                      <li>Supabase — temps réel : {whatsappSetup.supabase.realtime ? 'prêt' : 'à configurer'}</li>
                      <li>Programmations : {whatsappSetup.scheduler ? 'secret présent' : 'cron non configuré (optionnel)'}</li>
                    </ul>
                  )}
                </div>

                <div className="pt-3 border-t border-emerald-950/[0.06] flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11.5px] text-slate-500 font-mono-num">
                    {item.id === 'whatsapp'
                      ? whatsappSetup?.demo ? 'Données fictives, réinitialisées au redémarrage du serveur local' : 'Webhook : /api/whatsapp'
                      : <>{item.events_count} événements <span aria-hidden="true">·</span> {formatRelativeActivity(item.last_sync)}</>}
                  </div>
                  {item.id === 'whatsapp' ? (
                    <a href="/whatsapp" className="h-8 px-3 rounded-lg bg-emerald-700 text-white text-[12px] font-medium inline-flex items-center">
                      Ouvrir WhatsApp
                    </a>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => testSync(item)}
                        className="h-8 px-3 rounded-lg liquid-glass-pill text-[12px] font-medium text-slate-800 hover:bg-white whitespace-nowrap"
                      >
                        Tester la sync
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleConnector(item)}
                        className={`h-8 px-3 rounded-lg text-[12px] font-medium whitespace-nowrap accordee-transition ${
                          item.connected
                            ? 'bg-slate-900 text-white hover:bg-slate-800'
                            : 'bg-emerald-600 text-white hover:bg-emerald-700'
                        }`}
                      >
                        {item.connected ? 'Mettre en pause' : 'Activer'}
                      </button>
                    </div>
                  )}
                </div>
              </article>
            ))}
          </div>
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
