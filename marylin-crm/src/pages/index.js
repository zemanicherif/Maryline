import { useEffect, useState } from 'react'
import Link from 'next/link'
import CrmShell from '../components/CrmShell'

function formatCfa(value) {
  return `${Number(value || 0).toLocaleString('fr-FR')} CFA`
}

const stageLabels = {
  nouveau: ['Nouveau', 'blue'],
  a_contacter: ['À contacter', 'violet'],
  discussion: ['Échange en cours', 'amber'],
  commande_a_confirmer: ['Commande à confirmer', 'orange'],
  commande_en_attente: ['Commande en attente', 'pink'],
  gagne: ['Gagné', 'green'],
  perdu: ['Perdu', 'gray']
}

export default function Dashboard() {
  const [stats, setStats] = useState(null)
  const [leads, setLeads] = useState([])
  const [error, setError] = useState('')

  useEffect(() => {
    async function loadDashboard() {
      try {
        const [statsResponse, leadsResponse] = await Promise.all([fetch('/api/stats'), fetch('/api/leads')])
        if (!statsResponse.ok || !leadsResponse.ok) throw new Error('Impossible de charger le tableau de bord.')
        const statsData = await statsResponse.json()
        const leadsData = await leadsResponse.json()
        setStats(statsData)
        setLeads(leadsData.leads || [])
      } catch (loadError) {
        setError(loadError.message)
      }
    }
    loadDashboard()
  }, [])

  const cards = [
    { label: 'Pipeline ouvert', value: formatCfa(stats?.pipeline), note: `${stats?.ouverts ?? '—'} prospects actifs`, tone: 'blue', icon: '↗' },
    { label: 'Commandes en attente', value: stats?.commandes_en_attente ?? '—', note: 'À confirmer ou finaliser', tone: 'amber', icon: '◷' },
    { label: 'Ventes gagnées', value: stats?.gagne ?? '—', note: 'Commandes conclues', tone: 'green', icon: '✓' },
    { label: 'Chiffre d’affaires', value: formatCfa(stats?.chiffre_affaires), note: 'Enregistré dans le CRM', tone: 'violet', icon: '₣' }
  ]

  return (
    <CrmShell active="dashboard" leadCount={stats?.total ?? 0}>
      <div className="crm-page">
        <div className="crm-page-heading">
          <div>
            <div className="crm-eyebrow">SUIVI DE VOTRE ACTIVITÉ</div>
            <h1>Vue d’ensemble</h1>
            <p>Un aperçu de vos demandes et commandes en cours.</p>
          </div>
          <Link href="/leads" className="crm-primary-button"><span>＋</span> Voir les prospects</Link>
        </div>

        {error && <div className="crm-inline-error" role="alert">{error}</div>}

        <section className="crm-metrics crm-dashboard-metrics" aria-label="Indicateurs commerciaux">
          {cards.map((card) => (
            <article key={card.label} className="crm-metric-card">
              <div className="crm-metric-top"><span>{card.label}</span><span className={`crm-metric-icon tone-${card.tone}`}>{card.icon}</span></div>
              <strong className="crm-metric-value">{card.value}</strong>
              <span className="crm-metric-detail">{card.note}</span>
            </article>
          ))}
        </section>

        <div className="crm-dashboard-grid">
          <section className="crm-panel crm-dashboard-panel">
            <div className="crm-panel-heading"><div><h2>Prospects récents</h2><p>Dernières demandes ajoutées au suivi</p></div><Link href="/leads" className="crm-text-link">Tout voir <span>→</span></Link></div>
            {leads.slice(0, 5).map((lead) => {
              const stage = stageLabels[lead.statut] || ['Nouveau', 'blue']
              return (
                <Link href="/leads" key={lead.id} className="crm-recent-row">
                  <span className="crm-person-avatar">{(lead.nom || lead.telephone || '?').slice(0, 1).toUpperCase()}</span>
                  <span className="crm-recent-name"><strong>{lead.nom || 'Nom à compléter'}</strong><small>{lead.produit || lead.telephone || 'Demande à compléter'}</small></span>
                  <span className={`crm-stage-badge tone-${stage[1]}`}><i />{stage[0]}</span>
                  <strong className="crm-recent-amount">{formatCfa(lead.montant_potentiel)}</strong>
                </Link>
              )
            })}
            {leads.length === 0 && <div className="crm-empty-state">Aucun prospect pour le moment.</div>}
          </section>

          <aside className="crm-dashboard-side">
            <section className="crm-panel crm-followup-card">
              <div className="crm-followup-icon">!</div>
              <div className="crm-eyebrow">PROCHAINE ACTION</div>
              <h2>{stats?.alerte ?? 0} relance{stats?.alerte === 1 ? '' : 's'} à faire</h2>
              <p>Les prospects sans nouvelles depuis 7 jours apparaissent ici pour vous aider à garder le contact.</p>
              <Link href="/leads?view=relances" className="crm-secondary-button">Voir les relances <span>→</span></Link>
            </section>
            <section className="crm-panel crm-tip-card">
              <span className="crm-tip-label">VOTRE PIPELINE</span>
              <div className="crm-conversion-value">{Math.round(stats?.taux_conversion ?? 0)}<small>%</small></div>
              <p>Taux de conversion sur les prospects gagnés ou perdus.</p>
              <Link href="/leads" className="crm-text-link">Ouvrir le pipeline <span>→</span></Link>
            </section>
          </aside>
        </div>
        <p className="crm-demo-note">Les exemples affichés dans les prospects sont fictifs et modifiables.</p>
      </div>
    </CrmShell>
  )
}
