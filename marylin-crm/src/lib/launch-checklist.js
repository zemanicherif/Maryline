import { normalizeWhatsappPhone } from './crm-metrics.js'

export function evaluateLaunchReadiness({
  settings = {},
  workers = [],
  counts = {},
  whatsappSetup = {},
} = {}) {
  const activeWorkers = (Array.isArray(workers) ? workers : []).filter((w) => w.active !== false)
  const agentsWithPhone = activeWorkers.filter((w) => Boolean(normalizeWhatsappPhone(w.phone)))
  const missingPhoneAgents = activeWorkers.filter((w) => !normalizeWhatsappPhone(w.phone))

  const boutiqueConfigured = Boolean(
    settings?.initialized && String(settings?.boutique_name || '').trim().length > 0
  )
  const hasBusinessPhone = Boolean(normalizeWhatsappPhone(settings?.business_phone || ''))
  const isDemoWorkspace = Boolean(settings?.demoMode) || Number(counts?.demoLeadsCount || 0) > 0
  const hasCatalog = Number(counts?.productsCount || 0) > 0
  const cloudApiReady = Boolean(whatsappSetup?.ready)
  const directWhatsappReady = agentsWithPhone.length > 0

  const steps = [
    {
      id: 'owner_space',
      title: 'Identité & téléphone de la boutique',
      done: boutiqueConfigured && hasBusinessPhone,
      partial: boutiqueConfigured && !hasBusinessPhone,
      description: boutiqueConfigured
        ? hasBusinessPhone
          ? `${settings.boutique_name} est configurée avec sa ligne commerciale.`
          : `${settings.boutique_name} est créée. Ajoutez le téléphone commercial pour vos clients.`
        : 'Renseignez le nom de la boutique et créez le code PIN propriétaire.',
      actionLabel: hasBusinessPhone ? 'Vérifier la fiche' : 'Compléter la fiche',
      actionType: 'focus_settings',
    },
    {
      id: 'clean_data',
      title: 'Espace vierge sans données de démo',
      done: !isDemoWorkspace,
      partial: false,
      description: isDemoWorkspace
        ? `${Number(counts?.demoLeadsCount || 0) || 'Des'} fiches de démonstration sont encore présentes. Videz-les en 1 clic avant l’ouverture.`
        : 'Aucune fiche fictive restante : votre CRM est prêt pour vos vraies clientes.',
      actionLabel: isDemoWorkspace ? 'Vider les données démo' : 'Espace propre',
      actionType: isDemoWorkspace ? 'reset_demo' : 'done',
    },
    {
      id: 'team_whatsapp',
      title: 'Équipe & numéros WhatsApp des vendeuses',
      done: activeWorkers.length > 0 && missingPhoneAgents.length === 0,
      partial: activeWorkers.length > 0 && agentsWithPhone.length > 0 && missingPhoneAgents.length > 0,
      description:
        activeWorkers.length === 0
          ? 'Ajoutez au moins un compte pour la propriétaire ou une vendeuse.'
          : missingPhoneAgents.length === 0
          ? `Tous les comptes (${activeWorkers.length}/${activeWorkers.length}) ont leur numéro WhatsApp direct.`
          : `${agentsWithPhone.length}/${activeWorkers.length} membres ont leur numéro WhatsApp. Manquant : ${missingPhoneAgents
              .map((w) => w.shortName || w.firstName || w.name)
              .join(', ')}.`,
      actionLabel: missingPhoneAgents.length > 0 ? 'Compléter les numéros' : 'Gérer l’équipe',
      actionType: 'open_team',
    },
    {
      id: 'catalog_ready',
      title: 'Catalogue produits vérifié',
      done: hasCatalog,
      partial: false,
      description: hasCatalog
        ? `${counts.productsCount} article(s) prêt(s) à être proposés en boutique et sur WhatsApp.`
        : 'Ajoutez au moins un article dans votre catalogue pour créer des commandes.',
      actionLabel: hasCatalog ? 'Voir le catalogue' : 'Ajouter un produit',
      actionType: 'go_products',
    },
    {
      id: 'whatsapp_routing',
      title: 'Canal WhatsApp opérationnel',
      done: cloudApiReady || directWhatsappReady,
      partial: false,
      description: cloudApiReady
        ? 'API Cloud officielle connectée + relances directes multi-agents actives (1 000 conversations gratuites/mois).'
        : directWhatsappReady
        ? 'Relances directes 100% gratuites actives depuis le numéro WhatsApp de chaque vendeuse.'
        : 'Renseignez au moins un numéro WhatsApp d’équipe pour activer les relances directes.',
      actionLabel: 'Ouvrir WhatsApp',
      actionType: 'go_whatsapp',
    },
  ]

  const completedCount = steps.filter((step) => step.done).length
  const totalCount = steps.length
  const percent = Math.round((completedCount / totalCount) * 100)

  return {
    steps,
    completedCount,
    totalCount,
    percent,
    readyForLaunch: completedCount === totalCount,
    isDemoWorkspace,
    agentsWithPhoneCount: agentsWithPhone.length,
    missingPhoneAgentsCount: missingPhoneAgents.length,
    modeLabel: cloudApiReady
      ? 'API Cloud Meta + Multi-agents'
      : directWhatsappReady
      ? 'Relances directes gratuites par vendeuse'
      : 'En attente d’un numéro WhatsApp',
  }
}
