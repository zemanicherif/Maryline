import Link from 'next/link'

const sections = [
  {
    label: 'PRINCIPAL',
    links: [
      { href: '/', label: 'Tableau de bord', icon: '▦', key: 'dashboard' }
    ]
  },
  {
    label: 'SUIVI CLIENT',
    links: [
      { href: '/leads', label: 'Prospects', icon: '◉', key: 'leads', countKey: 'leads' },
      { href: '/leads?view=gagne', label: 'Clients', icon: '◎', key: 'customers' },
      { href: '/leads?view=relances', label: 'Relances', icon: '◷', key: 'relances' }
    ]
  }
]

export default function CrmShell({ children, active = 'leads', leadCount }) {
  return (
    <div className="crm-shell">
      <aside className="crm-sidebar">
        <Link href="/" className="crm-brand">
          <span className="crm-brand-mark">M</span>
          <span>
            <strong>MARYLINE</strong>
            <small>Espace commercial</small>
          </span>
        </Link>

        <nav className="crm-navigation" aria-label="Navigation principale">
          {sections.map((section) => (
            <div className="crm-nav-section" key={section.label}>
              <div className="crm-workspace-label">{section.label}</div>
              {section.links.map((item) => {
                const selected = active === item.key
                return (
                  <Link
                    key={item.key}
                    href={item.href}
                    className={`crm-nav-link${selected ? ' is-active' : ''}`}
                    aria-current={selected ? 'page' : undefined}
                  >
                    <span className="crm-nav-icon" aria-hidden="true">{item.icon}</span>
                    <span>{item.label}</span>
                    {item.countKey === 'leads' && <span className="crm-nav-count">{leadCount ?? 0}</span>}
                    {item.key === 'relances' && active === 'relances' && <span className="crm-nav-dot" aria-label="À suivre" />}
                  </Link>
                )
              })}
            </div>
          ))}
        </nav>

        <div className="crm-sidebar-bottom">
          <div className="crm-language">FR <span>·</span> Montants en CFA</div>
          <div className="crm-profile">
            <span className="crm-avatar">M</span>
            <span><strong>MARYLINE</strong><small>Compte local</small></span>
          </div>
        </div>
      </aside>

      <main className="crm-main">
        <div className="crm-topbar">
          <div className="crm-breadcrumb">MARYLINE <span>/</span> {active === 'dashboard' ? 'Tableau de bord' : active === 'relances' ? 'Relances' : active === 'customers' ? 'Clients' : 'Prospects'}</div>
          <div className="crm-topbar-right">
            <span className="crm-local-badge"><span /> Données sur cet ordinateur</span>
            <span className="crm-avatar crm-avatar-small">M</span>
          </div>
        </div>
        {children}
      </main>
    </div>
  )
}
