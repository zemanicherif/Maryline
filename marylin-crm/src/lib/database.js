import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { TEAM_MEMBERS } from './team-directory'
import {
  TEAM_GENERAL_CHANNEL_ID,
  buildTeamNotificationTargetIds,
  computeTeamUnreadState,
  evaluateOrderDiscountGuardrail,
  evaluateRestockWaitlist,
  getDirectChannelId,
  inferOrderCourier,
  inferOrderDeliveryZone,
  isDirectChannelForMember,
  normalizePaymentMethod,
  normalizeProductSizeStocks,
  normalizeStyleProfile,
} from './crm-metrics'
import { emitTeamChatEvent } from './team-chat-bus'
import { normalizeProductPhotos, syncColorsToVariants } from './product-photos'
import {
  getTeamAudioExtension,
  isExistingTeamAudioBucketResponse,
  MAX_TEAM_AUDIO_BYTES,
  parseTeamAudioDataUri,
} from './audio-storage-utils'
import {
  ALL_OWNER_PERMISSIONS,
  DEFAULT_MEMBER_PINS,
  canViewMargins,
  isValidPin,
  normalizeFirstNameKey,
  normalizeMemberPermissions,
  normalizePin,
  sanitizeWorkerPublic,
  toLoginProfileSummary,
} from './auth-session'
import { normalizeSupportWhatsAppNumber } from './support-whatsapp'

const DEFAULT_DEMO_PRODUCT_COSTS = {
  1: 20000,
  2: 18000,
  3: 11000,
  4: 26000,
  5: 40000,
  6: 35000,
  7: 12000,
}

const DEFAULT_DEMO_PRODUCT_SIZE_STOCKS = {
  1: { S: 2, M: 3, L: 3, XL: 1 },
  2: { M: 2, L: 3, XL: 1 },
  3: { S: 3, M: 4, L: 3, XL: 1 },
  4: { '30': 1, '31': 1, '32': 1, '33': 1, '34': 1, '35': 0, '36': 0 },
  5: { M: 2, L: 1, XL: 0 },
  6: { '40': 1, '41': 1, '42': 0, '43': 0, '44': 0, '45': 0 },
  7: { STANDARD: 2 },
}

const DEFAULT_DEMO_ORDER_DISPATCH = {
  1: { delivery_zone: 'Ouaga 2000', courier_name: 'Moussa (Coursier)', payment_status: 'cod', payment_method: 'especes', amount_paid: 0 },
  2: { delivery_zone: 'Abidjan Express', courier_name: 'DHL Express', tracking_ref: 'DHL-BF-204', payment_status: 'partial', payment_method: 'wave', amount_paid: 30000 },
  3: { delivery_zone: 'Zone du Bois', courier_name: 'Boubacar (Coursier)', payment_status: 'cod', payment_method: 'orange_money', amount_paid: 0 },
  4: { delivery_zone: 'DHL Express Paris', courier_name: 'DHL Express', tracking_ref: 'DHL-77419-PAR', payment_status: 'paid', payment_method: 'carte', amount_paid: 85000 },
  5: { delivery_zone: 'Showroom Ouaga 2000', courier_name: 'Retrait Showroom', payment_status: 'paid', payment_method: 'wave', amount_paid: 115000 },
  6: { delivery_zone: 'Showroom Ouaga 2000', courier_name: 'Retrait Showroom', payment_status: 'paid', payment_method: 'especes', amount_paid: 47000 },
  7: { delivery_zone: 'Showroom Ouaga 2000', courier_name: 'Retrait Showroom', payment_status: 'paid', payment_method: 'orange_money', amount_paid: 72000 },
  8: { delivery_zone: 'Ouaga 2000', courier_name: 'Moussa (Coursier)', payment_status: 'paid', payment_method: 'especes', amount_paid: 74000 },
  9: { delivery_zone: 'Showroom Ouaga 2000', courier_name: 'Retrait Showroom', payment_status: 'paid', payment_method: 'wave', amount_paid: 74000 },
}

const DEFAULT_DEMO_LEAD_PROFILES = {
  1: {
    buying_profile: 'style',
    style_profile: { top_size: 'M', favorite_colors: 'Bleu glacier, Écru', style: 'decontracte', avg_budget: 50000 },
  },
  3: {
    buying_profile: 'presse',
    style_profile: { top_size: 'L', bottom_size: 'L', favorite_colors: 'Beige sable, Écru', style: 'bureau', avg_budget: 65000 },
  },
  5: {
    buying_profile: 'style',
    style_profile: { top_size: 'S', favorite_colors: 'Noir profond', style: 'soiree', avg_budget: 90000 },
  },
  6: {
    buying_profile: 'presse',
    style_profile: { top_size: 'M', favorite_colors: 'Écru, Blanc cassé', style: 'bureau', avg_budget: 40000 },
  },
  9: {
    buying_profile: 'style',
    style_profile: { top_size: 'M', bottom_size: '38', shoe_size: '40', favorite_colors: 'Écru, Vert sauge', style: 'bureau', avg_budget: 120000 },
    perks: [
      { id: 1, type: 'cadeau', label: 'Pochette soie offerte dans le colis VIP', value_cfa: 8000, notes: 'Collection Lin', dateOffsetDays: -6, recorded_by: 'MARYLINE' },
      { id: 2, type: 'promo', label: 'Remise VIP -10% sur tailleur', value_cfa: 11500, notes: 'Fidélité trimestrielle', dateOffsetDays: -20, recorded_by: 'MARYLINE' },
    ],
  },
  10: {
    buying_profile: 'presse',
    style_profile: { top_size: 'L', favorite_colors: 'Vert sauge, Doré', style: 'soiree', avg_budget: 80000 },
  },
  12: {
    buying_profile: 'style',
    style_profile: { top_size: 'M', favorite_colors: 'Vert sauge, Émeraude', style: 'soiree', avg_budget: 85000 },
    perks: [
      { id: 1, type: 'promo', label: 'Livraison express offerte', value_cfa: 5000, notes: '2e commande', dateOffsetDays: -48, recorded_by: 'Fatou' },
    ],
  },
  13: {
    buying_profile: 'presse',
    style_profile: { top_size: 'L', bottom_size: '34', favorite_colors: 'Beige sable, Écru', style: 'bureau', avg_budget: 95000 },
  },
}

const STORE_DIR = path.join(process.cwd(), '.data')
const STORE_FILE = path.join(STORE_DIR, 'crm-store.json')
const STORE_REVISION = Symbol('storeRevision')
const SUPABASE_TABLE = 'maryline_crm_state'
const SUPABASE_AUDIO_BUCKET = 'maryline-team-audio'
const DEFAULT_BOUTIQUE_SUBTITLE = 'FP ONLINE STORE'
const LEGACY_BOUTIQUE_SUBTITLES = new Set(['Ouagadougou', 'Atelier & Showroom Dakar', 'FPONLINE STORE'])

const SOURCE_VALUES = ['whatsapp', 'facebook_ads', 'facebook_reels', 'instagram_reels', 'tiktok_reels', 'boutique']
const STAGE_VALUES = [
  'nouveau',
  'a_contacter',
  'discussion',
  'commande_a_confirmer',
  'commande_en_attente',
  'gagne',
  'perdu'
]

const STAGE_PROBABILITIES = {
  nouveau: 10,
  a_contacter: 20,
  discussion: 40,
  commande_a_confirmer: 60,
  commande_en_attente: 80,
  gagne: 100,
  perdu: 0
}

function isoDaysOffset(days) {
  return new Date(Date.now() + days * 86400000).toISOString()
}

function createInitialStore() {
  const demoRows = [
    ['Aminata Diallo', '+226 70 00 00 01', 'aminata.diallo@example.com', 'whatsapp', 'discussion', 45000, 1, 40, 'Robe en lin', 'M · bleu', 'Répondre sur les couleurs disponibles', 'Fatou', 'Ouagadougou', 'Burkina Faso', 0, 5, 'Cliente fictive · préfère être contactée en fin de journée'],
    ['Inès Koné', '+225 07 00 00 00 02', 'ines.kone@example.com', 'instagram_reels', 'a_contacter', 28000, 2, 20, 'Sac à main', 'Marron', 'Envoyer le catalogue des sacs', 'Aïcha', 'Abidjan', 'Côte d’Ivoire', 1, 9, 'Cliente fictive'],
    ['Mariam Sarr', '+226 70 00 00 03', 'mariam.sarr@example.com', 'facebook_ads', 'commande_a_confirmer', 62000, 3, 60, 'Ensemble deux pièces', 'L · beige', 'Confirmer la taille et la livraison', 'Fatou', 'Ouagadougou', 'Burkina Faso', 0, 4, 'Cliente fictive · livraison à confirmer'],
    ['Nadia Mensah', '+233 20 00 00 04', 'nadia.mensah@example.com', 'tiktok_reels', 'nouveau', 19000, 1, 10, 'Accessoires', 'Doré', 'Répondre à sa demande', 'Moussa', 'Accra', 'Ghana', 3, 18, 'Cliente fictive'],
    ['Clara Martin', '+33 6 00 00 00 05', 'clara.martin@example.com', 'whatsapp', 'commande_en_attente', 85000, 9, 80, 'Robe de soirée', 'S · noir', 'Vérifier la disponibilité avant la commande', 'Aïcha', 'Paris', 'France', -2, 35, 'Cliente fictive · exemples de données uniquement'],
    ['Binta Fall', '+226 70 00 00 06', 'binta.fall@example.com', 'boutique', 'gagne', 35000, 5, 100, 'Chemise', 'M · blanc', 'Commande remise en boutique', 'Moussa', 'Ouagadougou', 'Burkina Faso', 0, -5, 'Commande fictive · vente de démonstration'],
    ['Eva Traoré', '+225 07 00 00 00 07', 'eva.traore@example.com', 'instagram_reels', 'perdu', 22000, 16, 0, 'Sandales', '39 · camel', 'Taille indisponible', 'Fatou', 'Abidjan', 'Côte d’Ivoire', 0, -16, 'Prospect fictif · taille indisponible'],
    ['Yasmin Ba', '+226 70 00 00 08', 'yasmin.ba@example.com', 'facebook_ads', 'discussion', 54000, 11, 40, 'Sac et portefeuille', 'Noir', 'Proposer les options de livraison', 'Aïcha', 'Bobo-Dioulasso', 'Burkina Faso', -3, 12, 'Cliente fictive · à relancer'],
    ['Khady Ndiaye', '+226 70 00 00 09', 'khady.ndiaye@example.com', 'boutique', 'gagne', 115000, 14, 100, 'Tailleur complet', 'M · écru', 'Client VIP · suivi nouvelle collection', 'MARYLINE', 'Ouagadougou', 'Burkina Faso', 10, -10, 'Cliente fidèle de démonstration'],
    ['Sonia Kouassi', '+225 05 00 00 00 10', 'sonia.k@example.com', 'whatsapp', 'commande_a_confirmer', 72000, 4, 60, 'Caftan brodé', 'L · vert sauge', 'Valider adresse de livraison express', 'MARYLINE', 'Abidjan', 'Côte d’Ivoire', 2, 24, 'Cliente fictive · commande sur mesure'],
    ['Sira Ndiaye', '+226 70 00 00 11', 'sira.ndiaye@example.com', 'boutique', 'commande_en_attente', 130000, 45, 80, 'Ensemble brodé VIP', 'M · ivoire', 'Finaliser retouche atelier', 'Fatou', 'Ouagadougou', 'Burkina Faso', 2, 6, 'Commande sur-mesure initiée au trimestre précédent', 2],
    ['Awa Gueye', '+226 70 00 00 12', 'awa.gueye@example.com', 'whatsapp', 'gagne', 78000, 52, 100, 'Robe satinée', 'M · émeraude', 'Vente finalisée', 'Fatou', 'Ouagadougou', 'Burkina Faso', 0, -48, 'Commande fictive · trimestre en cours'],
    ['Oumou Diop', '+226 70 00 00 13', 'oumou.diop@example.com', 'boutique', 'gagne', 95000, 68, 100, 'Ensemble tailleur', 'L · sable', 'Livré en showroom', 'MARYLINE', 'Ouagadougou', 'Burkina Faso', 0, -64, 'Commande fictive · trimestre en cours'],
    ['Rokhaya Mbaye', '+226 70 00 00 14', 'rokhaya.m@example.com', 'facebook_ads', 'perdu', 34000, 74, 0, 'Sac cuir', 'Camel', 'Budget reporté', 'Aïcha', 'Koudougou', 'Burkina Faso', 0, -70, 'Prospect fictif · trimestre en cours'],
    ['Salimata Cissé', '+225 07 00 00 00 15', 'salimata.c@example.com', 'instagram_reels', 'gagne', 142000, 148, 100, 'Caftan de gala', 'L · or', 'Vente finalisée', 'MARYLINE', 'Abidjan', 'Côte d’Ivoire', 0, -142, 'Commande fictive · bilan annuel'],
    ['Dieynaba Sow', '+226 70 00 00 16', 'dieynaba.s@example.com', 'whatsapp', 'gagne', 68000, 218, 100, 'Chemise brodée', 'S · blanc', 'Vente finalisée', 'Moussa', 'Ouagadougou', 'Burkina Faso', 0, -212, 'Commande fictive · bilan annuel']
  ]

  const crmLeads = demoRows.map(([nom, telephone, email, source, statut, montant, daysAgo, probabilite, produit, variante, prochaine_action, responsable, ville, pays, relanceOffset, closeOffset, notes, lastContactDaysAgo], index) => {
    const id = index + 1
    const createdAt = isoDaysOffset(-daysAgo)
    const lastContactAt = isoDaysOffset(-(lastContactDaysAgo ?? daysAgo))
    const profilePreset = DEFAULT_DEMO_LEAD_PROFILES[id]
    return {
      id,
      nom,
      telephone,
      email,
      source,
      statut,
      montant_potentiel: montant,
      date_creation: createdAt,
      date_maj: lastContactAt,
      dernier_contact: lastContactAt,
      prochaine_relance: isoDaysOffset(relanceOffset),
      ville,
      pays,
      produit,
      variante,
      probabilite,
      date_cloture_prevue: isoDaysOffset(closeOffset),
      date_cloture: statut === 'gagne' || statut === 'perdu' ? isoDaysOffset(Math.max(-daysAgo + 2, closeOffset)) : null,
      prochaine_action,
      responsable,
      notes,
      raison_perte: statut === 'perdu' ? 'Taille indisponible' : '',
      buying_profile: profilePreset?.buying_profile || '',
      style_profile: normalizeStyleProfile(profilePreset?.style_profile),
      perks: (profilePreset?.perks || []).map((p) => ({
        id: p.id,
        type: p.type,
        label: p.label,
        value_cfa: p.value_cfa,
        notes: p.notes || '',
        date: isoDaysOffset(p.dateOffsetDays || -1),
        recorded_by: p.recorded_by || 'MARYLINE',
      })),
      demo: 1
    }
  })

  return {
    crmLeads,
    nextLeadId: crmLeads.length + 1,
    crmTasks: [],
    nextCrmTaskId: 1,
    interactions: [
      {
        id: 1,
        lead_id: 1,
        type: 'message',
        contenu: 'Envoi des photos de la robe en lin bleu et beige sur WhatsApp.',
        date_interaction: isoDaysOffset(-1)
      },
      {
        id: 2,
        lead_id: 5,
        type: 'appel',
        contenu: 'Vérification des mensurations avant validation finale.',
        date_interaction: isoDaysOffset(-9)
      }
    ],
    nextInteractionId: 3,
    payments: [],
    nextPaymentId: 1,
    inboxItems: [
      {
        id: 1,
        type: 'message',
        title: 'Nouvelle réponse WhatsApp · Aminata Diallo',
        body: 'Bonjour Maryline, est-ce que la robe en lin existe aussi en écru taille M ?',
        lead_id: 1,
        lead_name: 'Aminata Diallo',
        channel: 'WhatsApp',
        unread: true,
        archived: false,
        created_at: isoDaysOffset(-0.04),
      },
      {
        id: 2,
        type: 'alert',
        title: 'Relance urgente · Clara Martin',
        body: 'Aucun contact depuis 9 jours sur la commande Robe de soirée (85 000 CFA).',
        lead_id: 5,
        lead_name: 'Clara Martin',
        channel: 'Relance',
        unread: true,
        archived: false,
        created_at: isoDaysOffset(-0.15),
      },
      {
        id: 3,
        type: 'order',
        title: 'Commande à confirmer · Sonia Kouassi',
        body: 'Adresse de livraison express à Abidjan reçue pour le Caftan brodé (72 000 CFA).',
        lead_id: 10,
        lead_name: 'Sonia Kouassi',
        channel: 'WhatsApp',
        unread: true,
        archived: false,
        created_at: isoDaysOffset(-0.3),
      },
      {
        id: 4,
        type: 'email',
        title: 'E-mail reçu · Mariam Sarr',
        body: 'Merci pour le guide des tailles, je souhaite réserver l’ensemble deux pièces pour vendredi.',
        lead_id: 3,
        lead_name: 'Mariam Sarr',
        channel: 'E-mail',
        unread: true,
        archived: false,
        created_at: isoDaysOffset(-0.6),
      },
      {
        id: 5,
        type: 'message',
        title: 'Message Reels Instagram · Inès Koné',
        body: 'Avez-vous d’autres coloris disponibles pour le sac à main marron ?',
        lead_id: 2,
        lead_name: 'Inès Koné',
        channel: 'Instagram',
        unread: false,
        archived: false,
        created_at: isoDaysOffset(-1.2),
      },
      {
        id: 6,
        type: 'alert',
        title: 'Délai dépassé · Yasmin Ba',
        body: 'Proposition de livraison en attente depuis 11 jours (54 000 CFA).',
        lead_id: 8,
        lead_name: 'Yasmin Ba',
        channel: 'Relance',
        unread: false,
        archived: false,
        created_at: isoDaysOffset(-2),
      },
    ],
    nextInboxId: 7,
    messageThreads: [
      {
        id: 1,
        lead_id: 1,
        contact_name: 'Aminata Diallo',
        context: 'Robe en lin · M',
        channel: 'whatsapp',
        unread_count: 2,
        updated_at: isoDaysOffset(-0.04),
        messages: [
          { id: 1, sender: 'client', author: 'Aminata Diallo', text: 'Bonjour Maryline ! J’ai vu votre robe en lin bleu sur le statut WhatsApp.', time: '14:12', created_at: isoDaysOffset(-0.2) },
          { id: 2, sender: 'team', author: 'Fatou', text: 'Bonjour Aminata ! Elle est bien disponible en taille M à 45 000 CFA.', time: '14:18', created_at: isoDaysOffset(-0.15) },
          { id: 3, sender: 'client', author: 'Aminata Diallo', text: 'Super, est-ce qu’elle existe aussi en écru ou beige pour ce week-end ?', time: '15:04', created_at: isoDaysOffset(-0.04) },
        ],
      },
      {
        id: 2,
        lead_id: 10,
        contact_name: 'Sonia Kouassi',
        context: 'Caftan brodé · L',
        channel: 'whatsapp',
        unread_count: 1,
        updated_at: isoDaysOffset(-0.12),
        messages: [
          { id: 1, sender: 'team', author: 'MARYLINE', text: 'Votre caftan brodé vert sauge est prêt pour l’expédition vers Abidjan.', time: 'Hier', created_at: isoDaysOffset(-1) },
          { id: 2, sender: 'client', author: 'Sonia Kouassi', text: 'Parfait ! Pouvez-vous livrer à Cocody Riviera demain matin ?', time: '11:30', created_at: isoDaysOffset(-0.12) },
        ],
      },
      {
        id: 3,
        lead_id: 2,
        contact_name: 'Inès Koné',
        context: 'Sac à main · Marron',
        channel: 'instagram_reels',
        unread_count: 1,
        updated_at: isoDaysOffset(-0.5),
        messages: [
          { id: 1, sender: 'client', author: 'Inès Koné', text: 'Bonjour, j’adore le sac vu dans votre Reel d’hier ! Quel est le prix ?', time: 'Hier', created_at: isoDaysOffset(-1.1) },
          { id: 2, sender: 'team', author: 'Aïcha', text: 'Merci Inès ! Le modèle en cuir marron est à 28 000 CFA. Souhaitez-vous voir les autres teintes ?', time: 'Hier', created_at: isoDaysOffset(-0.9) },
          { id: 3, sender: 'client', author: 'Inès Koné', text: 'Oui s’il vous plaît, je veux bien les photos en camel et noir.', time: '09:45', created_at: isoDaysOffset(-0.5) },
        ],
      },
      {
        id: 4,
        lead_id: 3,
        contact_name: 'Mariam Sarr',
        context: 'Ensemble deux pièces · L',
        channel: 'facebook_ads',
        unread_count: 0,
        updated_at: isoDaysOffset(-1.4),
        messages: [
          { id: 1, sender: 'client', author: 'Mariam Sarr', text: 'Je souhaite commander l’ensemble beige en taille L avec livraison Ouaga 2000.', time: 'Il y a 2 j', created_at: isoDaysOffset(-2) },
          { id: 2, sender: 'team', author: 'Fatou', text: 'Noté Mariam, je vous confirme le créneau de livraison aujourd’hui.', time: 'Hier', created_at: isoDaysOffset(-1.4) },
        ],
      },
      {
        id: 5,
        lead_id: 4,
        contact_name: 'Nadia Mensah',
        context: 'Accessoires · Doré',
        channel: 'tiktok_reels',
        unread_count: 1,
        updated_at: isoDaysOffset(-0.8),
        messages: [
          { id: 1, sender: 'client', author: 'Nadia Mensah', text: 'Livrez-vous à Accra pour le lot de boucles dorées ?', time: 'Hier', created_at: isoDaysOffset(-0.8) },
        ],
      },
      {
        id: 6,
        lead_id: 9,
        contact_name: 'Khady Ndiaye',
        context: 'Client VIP · Tailleur',
        channel: 'boutique',
        unread_count: 0,
        updated_at: isoDaysOffset(-3),
        messages: [
          { id: 1, sender: 'team', author: 'MARYLINE', text: 'Chère Khady, la capsule lin d’hiver arrive jeudi en showroom.', time: 'Il y a 3 j', created_at: isoDaysOffset(-3.2) },
          { id: 2, sender: 'client', author: 'Khady Ndiaye', text: 'Merci Maryline, je passerai vendredi après-midi pour un essayage.', time: 'Il y a 3 j', created_at: isoDaysOffset(-3) },
        ],
      },
    ],
    nextThreadId: 7,
    nextMessageId: 20,
    emails: [
      {
        id: 1,
        folder: 'inbox',
        unread: true,
        starred: true,
        lead_id: 3,
        from_name: 'Mariam Sarr',
        from_email: 'mariam.sarr@example.com',
        to_email: 'atelier@maryline.boutique',
        subject: 'Confirmation taille L — Ensemble deux pièces beige',
        preview: 'Bonjour Maryline, merci pour le tableau des mesures. La taille L correspond parfaitement…',
        date_label: '09:20',
        created_at: isoDaysOffset(-0.2),
        messages: [
          {
            id: 1,
            author: 'MARYLINE',
            email: 'atelier@maryline.boutique',
            date: 'Hier à 17:10',
            body: 'Bonjour Mariam,\n\nVoici le guide des mesures pour l’ensemble deux pièces beige (62 000 CFA). N’hésitez pas à me confirmer votre taille afin de réserver votre pièce avant la fin de semaine.\n\nBien à vous,\nMaryline',
          },
          {
            id: 2,
            author: 'Mariam Sarr',
            email: 'mariam.sarr@example.com',
            date: 'Aujourd’hui à 09:20',
            body: 'Bonjour Maryline,\n\nMerci pour le tableau des mesures. La taille L correspond parfaitement à mes mensurations. Pouvez-vous bloquer la pièce pour un essayage ou une livraison vendredi matin à Ouaga 2000 ?\n\nMerci,\nMariam',
          },
        ],
      },
      {
        id: 2,
        folder: 'inbox',
        unread: true,
        starred: false,
        lead_id: 5,
        from_name: 'Clara Martin',
        from_email: 'clara.martin@example.com',
        to_email: 'atelier@maryline.boutique',
        subject: 'Expédition Paris — Robe de soirée noire',
        preview: 'Bonjour, je voulais m’assurer que le colis arrivera avant le 12 décembre pour mon événement…',
        date_label: 'Hier',
        created_at: isoDaysOffset(-1.1),
        messages: [
          {
            id: 1,
            author: 'Clara Martin',
            email: 'clara.martin@example.com',
            date: 'Hier à 18:45',
            body: 'Bonjour,\n\nJe voulais m’assurer que la robe de soirée noire en taille S (85 000 CFA) arrivera bien à Paris avant le 12 décembre.\n\nMerci pour votre retour rapide,\nClara',
          },
        ],
      },
      {
        id: 3,
        folder: 'inbox',
        unread: false,
        starred: true,
        lead_id: 9,
        from_name: 'Khady Ndiaye',
        from_email: 'khady.ndiaye@example.com',
        to_email: 'atelier@maryline.boutique',
        subject: 'Invitation avant-première Collection Lin',
        preview: 'Avec grand plaisir ! Je viendrai avec ma sœur vendredi vers 16h30 au showroom…',
        date_label: '25 nov.',
        created_at: isoDaysOffset(-2.2),
        messages: [
          {
            id: 1,
            author: 'MARYLINE',
            email: 'atelier@maryline.boutique',
            date: '25 nov. à 10:00',
            body: 'Chère Khady,\n\nNous ouvrons la présentation privée de la capsule Lin ce vendredi au showroom. Souhaitez-vous réserver un créneau d’essayage ?\n\nMaryline',
          },
          {
            id: 2,
            author: 'Khady Ndiaye',
            email: 'khady.ndiaye@example.com',
            date: '25 nov. à 14:15',
            body: 'Avec grand plaisir ! Je viendrai avec ma sœur vendredi vers 16h30 au showroom.\n\nÀ très vite,\nKhady',
          },
        ],
      },
      {
        id: 4,
        folder: 'sent',
        unread: false,
        starred: false,
        lead_id: 10,
        from_name: 'MARYLINE',
        from_email: 'atelier@maryline.boutique',
        to_email: 'sonia.k@example.com',
        subject: 'Devis sur mesure — Caftan brodé vert sauge',
        preview: 'Bonjour Sonia, veuillez trouver le récapitulatif de votre commande sur mesure (72 000 CFA)…',
        date_label: '24 nov.',
        created_at: isoDaysOffset(-3.2),
        messages: [
          {
            id: 1,
            author: 'MARYLINE',
            email: 'atelier@maryline.boutique',
            date: '24 nov. à 11:20',
            body: 'Bonjour Sonia,\n\nVeuillez trouver le récapitulatif de votre commande sur mesure pour le Caftan brodé vert sauge (72 000 CFA), livraison express vers Abidjan incluse.\n\nBien cordialement,\nMaryline',
          },
        ],
      },
      {
        id: 5,
        folder: 'drafts',
        unread: false,
        starred: false,
        lead_id: 8,
        from_name: 'MARYLINE',
        from_email: 'atelier@maryline.boutique',
        to_email: 'yasmin.ba@example.com',
        subject: 'Relance — Options de livraison Bobo-Dioulasso',
        preview: 'Bonjour Yasmin, nous pouvons organiser la livraison de votre sac et portefeuille dès demain…',
        date_label: 'Brouillon',
        created_at: isoDaysOffset(-0.9),
        messages: [
          {
            id: 1,
            author: 'MARYLINE',
            email: 'atelier@maryline.boutique',
            date: 'Brouillon',
            body: 'Bonjour Yasmin,\n\nNous pouvons organiser la livraison de votre sac et portefeuille noir à Bobo-Dioulasso dès demain après-midi. Dites-moi si ce créneau vous convient.\n\nMaryline',
          },
        ],
      },
    ],
    nextEmailId: 6,
    meetings: [
      {
        id: 1,
        title: 'Point d’équipe · Stratégie & Ventes',
        lead_id: 1,
        lead_name: 'Équipe MARYLINE',
        type: 'Groupe WhatsApp',
        location: 'Groupe WhatsApp équipe',
        date: isoDaysOffset(0).slice(0, 10),
        start_time: '10:00',
        end_time: '11:00',
        owner: 'MARYLINE',
        status: 'confirmé',
        notes: 'Point sur le groupe WhatsApp équipe : relances du jour et objectifs CA.',
      },
      {
        id: 2,
        title: 'Rencontre équipe & essayages',
        lead_id: 10,
        lead_name: 'Fatou, Aïcha, Moussa',
        type: 'À la boutique',
        location: 'À la boutique',
        date: isoDaysOffset(0).slice(0, 10),
        start_time: '16:00',
        end_time: '17:00',
        owner: 'Fatou',
        status: 'confirmé',
        notes: 'Rencontre physique à la boutique pour vérifier les arrivages.',
      },
      {
        id: 3,
        title: 'Coordination stock & arrivages',
        lead_id: 9,
        lead_name: 'Moussa',
        type: 'À la boutique',
        location: 'À la boutique',
        date: isoDaysOffset(1).slice(0, 10),
        start_time: '15:00',
        end_time: '16:00',
        owner: 'MARYLINE',
        status: 'planifié',
        notes: 'Point physique à la boutique avec Moussa sur les réassorts.',
      },
      {
        id: 4,
        title: 'Point visio partenariats & logistique',
        lead_id: 5,
        lead_name: 'Clara Martin',
        type: 'Google Meet',
        location: 'https://meet.google.com/abc-maryline',
        date: isoDaysOffset(2).slice(0, 10),
        start_time: '10:30',
        end_time: '11:00',
        owner: 'Aïcha',
        status: 'planifié',
        notes: 'Confirmer expéditions DHL et partenariats.',
      },
      {
        id: 5,
        title: 'Session physique équipe ventes',
        lead_id: 3,
        lead_name: 'Équipe commerciale',
        type: 'À la boutique',
        location: 'À la boutique',
        date: isoDaysOffset(3).slice(0, 10),
        start_time: '14:30',
        end_time: '15:15',
        owner: 'Fatou',
        status: 'planifié',
        notes: 'Rencontre physique à la boutique : organisation des portants.',
      },
    ],
    nextMeetingId: 6,
    notes: [
      {
        id: 1,
        title: 'Préférences clientes VIP · Capsule Lin',
        category: 'Collection',
        lead_id: 9,
        lead_name: 'Khady Ndiaye',
        author: 'MARYLINE',
        pinned: true,
        updated_at: isoDaysOffset(-0.3),
        content: 'Khady privilégie les coupes fluides écru et vert sauge en taille M.\n\nÀ prévoir pour le rendez-vous de vendredi :\n- Tailleur lin écru\n- Caftan brodé nouvelle série\n- Échantillons ceinture tressée',
      },
      {
        id: 2,
        title: 'Guide mensurations · Caftan brodé Abidjan',
        category: 'Sur mesure',
        lead_id: 10,
        lead_name: 'Sonia Kouassi',
        author: 'MARYLINE',
        pinned: true,
        updated_at: isoDaysOffset(-1),
        content: 'Longueur épaule-cheville : 142 cm.\nTour de taille ajusté avec ceinture amovible.\nExpédition express DHL prévue sous 48h après validation finale.',
      },
      {
        id: 3,
        title: 'Script de réponse Instagram Reels — Sacs à main',
        category: 'Vente',
        lead_id: 2,
        lead_name: 'Inès Koné',
        author: 'Aïcha',
        pinned: false,
        updated_at: isoDaysOffset(-1.5),
        content: 'Toujours envoyer les 3 photos (marron, camel, noir) + délai d’expédition vers Abidjan (72h) dès le premier échange.',
      },
      {
        id: 4,
        title: 'Checklist relance paniers en attente',
        category: 'Rendez-vous',
        lead_id: 5,
        lead_name: 'Clara Martin',
        author: 'Aïcha',
        pinned: false,
        updated_at: isoDaysOffset(-2.4),
        content: 'Relancer Clara Martin et Yasmin Ba avant 17h avec proposition de livraison sécurisée et photo du stock réel.',
      },
    ],
    nextNoteId: 5,
    whiteboards: [
      {
        id: 1,
        title: 'Planche Collection Lin · Décembre',
        description: 'Organisation visuelle des pièces phares et associations tenues',
        updated_at: isoDaysOffset(-0.2),
        items: [
          { id: 'n1', kind: 'sticky', x: 60, y: 60, w: 230, color: '#FEF3C7', title: 'Focus Capsule Lin', text: 'Mettre en avant la robe en lin bleu & écru sur WhatsApp et Reels cette semaine.' },
          { id: 'n2', kind: 'lead', x: 340, y: 60, w: 240, color: '#FFFFFF', lead_id: 1, title: 'Aminata Diallo', text: 'Robe en lin · 45 000 CFA · Échange en cours' },
          { id: 'n3', kind: 'lead', x: 340, y: 215, w: 240, color: '#FFFFFF', lead_id: 10, title: 'Sonia Kouassi', text: 'Caftan brodé · 72 000 CFA · À confirmer' },
          { id: 'n4', kind: 'sticky', x: 630, y: 60, w: 250, color: '#DCFCE7', title: 'Objectif semaine', text: 'Convertir 3 essayages showroom + sécuriser 2 livraisons Abidjan / Paris.' },
          { id: 'n5', kind: 'frame', x: 630, y: 235, w: 290, color: '#EEF2FF', title: 'Idées Reels & Stories', text: '1. Avant/Après retouche atelier · 2. Zoom matière lin naturel · 3. Essayage cliente VIP' },
        ],
        paths: [],
      },
      {
        id: 2,
        title: 'Parcours Cliente VIP & Fidélisation',
        description: 'Étapes clés de l’accueil showroom à la remise de commande',
        updated_at: isoDaysOffset(-2),
        items: [
          { id: 'v1', kind: 'sticky', x: 70, y: 70, w: 220, color: '#FCE7F3', title: '1. Accueil WhatsApp', text: 'Réponse sous 15 min avec photo portée et tarif transparent en CFA.' },
          { id: 'v2', kind: 'sticky', x: 340, y: 70, w: 220, color: '#E0F2FE', title: '2. Essayage ou Visio', text: 'Proposer un créneau showroom ou appel vidéo rapide.' },
          { id: 'v3', kind: 'sticky', x: 610, y: 70, w: 220, color: '#FEF3C7', title: '3. Suivi J+7', text: 'Message de satisfaction + invitation avant-première capsule.' },
        ],
        paths: [],
      },
    ],
    nextWhiteboardId: 3,
    products: [
      {
        id: 1,
        sku: 'ML-CHM-01',
        name: 'Chemise en lin col Mao',
        category: 'Chemises',
        price: 38000,
        cost_price: DEFAULT_DEMO_PRODUCT_COSTS[1],
        stock: 9,
        size_stocks: { ...DEFAULT_DEMO_PRODUCT_SIZE_STOCKS[1] },
        variants: 'S, M, L, XL · Écru, Bleu glacier, Beige sable',
        description: 'Chemise homme légère en lin naturel respirant à col officier, coupe droite atelier Ouaga 2000.',
        photos: [
          {
            id: 'chm1-1',
            url: '/assets/products/chemise_lin_blanc_1795951928064.jpg',
            colorName: 'Écru',
            colorHex: '#EFECE6',
          },
          {
            id: 'chm1-2',
            url: '',
            colorName: 'Bleu glacier',
            colorHex: '#93C5FD',
          },
          {
            id: 'chm1-3',
            url: '',
            colorName: 'Beige sable',
            colorHex: '#D6C3A5',
          },
        ],
        active: true,
        updated_at: isoDaysOffset(-0.5),
      },
      {
        id: 2,
        sku: 'ML-POL-02',
        name: 'Polo maille fine structuré',
        category: 'Polos',
        price: 34000,
        cost_price: DEFAULT_DEMO_PRODUCT_COSTS[2],
        stock: 6,
        size_stocks: { ...DEFAULT_DEMO_PRODUCT_SIZE_STOCKS[2] },
        variants: 'M, L, XL · Bleu glacier, Noir profond, Écru',
        description: 'Polo tricoté en coton peigné respirant avec col structuré sans boutons apparents.',
        photos: [
          {
            id: 'pol2-1',
            url: '/assets/products/polo_maille_bleu_1795951927476.jpg',
            colorName: 'Bleu glacier',
            colorHex: '#93C5FD',
          },
          {
            id: 'pol2-2',
            url: '',
            colorName: 'Noir profond',
            colorHex: '#18181B',
          },
          {
            id: 'pol2-3',
            url: '',
            colorName: 'Écru',
            colorHex: '#EFECE6',
          },
        ],
        active: true,
        updated_at: isoDaysOffset(-0.8),
      },
      {
        id: 3,
        sku: 'ML-TSH-03',
        name: 'T-shirt coton épais premium',
        category: 'T-shirts',
        price: 22000,
        cost_price: DEFAULT_DEMO_PRODUCT_COSTS[3],
        stock: 11,
        size_stocks: { ...DEFAULT_DEMO_PRODUCT_SIZE_STOCKS[3] },
        variants: 'S, M, L, XL · Vert sauge, Blanc cassé, Noir profond',
        description: 'Jersey 240g en coton bio peigné avec col rond côtelé renforcé et coupe moderne.',
        photos: [
          {
            id: 'tsh3-1',
            url: '/assets/products/tshirt_coton_sauge_1795951927964.jpg',
            colorName: 'Vert sauge',
            colorHex: '#84A98C',
          },
          {
            id: 'tsh3-2',
            url: '',
            colorName: 'Blanc cassé',
            colorHex: '#F3F4F6',
          },
          {
            id: 'tsh3-3',
            url: '',
            colorName: 'Noir profond',
            colorHex: '#18181B',
          },
        ],
        active: true,
        updated_at: isoDaysOffset(-1.4),
      },
      {
        id: 4,
        sku: 'ML-JEA-04',
        name: 'Jean selvedge coupe droite',
        category: 'Pantalons & Jeans',
        price: 49000,
        cost_price: DEFAULT_DEMO_PRODUCT_COSTS[4],
        stock: 5,
        size_stocks: { ...DEFAULT_DEMO_PRODUCT_SIZE_STOCKS[4] },
        variants: '30–36 · Bleu nuit, Noir profond, Beige sable',
        description: 'Denim japonais brut surpiqué ton sur ton et pantalon chino assorti sur commande.',
        photos: [
          {
            id: 'jea4-1',
            url: '/assets/products/pantalon_jean_indigo_1795951928966.jpg',
            colorName: 'Bleu nuit',
            colorHex: '#1E3A8A',
          },
          {
            id: 'jea4-2',
            url: '',
            colorName: 'Noir profond',
            colorHex: '#18181B',
          },
          {
            id: 'jea4-3',
            url: '',
            colorName: 'Beige sable',
            colorHex: '#D6C3A5',
          },
        ],
        active: true,
        updated_at: isoDaysOffset(-2),
      },
      {
        id: 5,
        sku: 'ML-ENS-05',
        name: 'Ensemble deux pièces lin homme',
        category: 'Ensembles lin',
        price: 74000,
        cost_price: DEFAULT_DEMO_PRODUCT_COSTS[5],
        stock: 3,
        size_stocks: { ...DEFAULT_DEMO_PRODUCT_SIZE_STOCKS[5] },
        variants: 'M, L, XL · Beige sable, Vert sauge, Écru',
        description: 'Chemise manches courtes boutonnée et pantalon à plis assortis en pur lin lavé.',
        photos: [
          {
            id: 'ens5-1',
            url: '/assets/products/ensemble_lin_beige_1795951929240.jpg',
            colorName: 'Beige sable',
            colorHex: '#D6C3A5',
          },
          {
            id: 'ens5-2',
            url: '',
            colorName: 'Vert sauge',
            colorHex: '#84A98C',
          },
          {
            id: 'ens5-3',
            url: '',
            colorName: 'Écru',
            colorHex: '#EFECE6',
          },
        ],
        active: true,
        updated_at: isoDaysOffset(-2.6),
      },
      {
        id: 6,
        sku: 'ML-CHA-06',
        name: 'Mocassins cuir grainé cognac',
        category: 'Chaussures',
        price: 65000,
        cost_price: DEFAULT_DEMO_PRODUCT_COSTS[6],
        stock: 2,
        size_stocks: { ...DEFAULT_DEMO_PRODUCT_SIZE_STOCKS[6] },
        variants: '40–45 · Marron cognac, Noir profond, Camel',
        description: 'Souliers cousus main en cuir pleine fleur doublé veau avec semelle souple.',
        photos: [
          {
            id: 'cha6-1',
            url: '/assets/products/chaussures_cuir_cognac_1795951929396.jpg',
            colorName: 'Marron cognac',
            colorHex: '#8B4513',
          },
          {
            id: 'cha6-2',
            url: '',
            colorName: 'Noir profond',
            colorHex: '#18181B',
          },
          {
            id: 'cha6-3',
            url: '',
            colorName: 'Camel',
            colorHex: '#C19A6B',
          },
        ],
        active: true,
        updated_at: isoDaysOffset(-3.2),
      },
      {
        id: 7,
        sku: 'ML-ACC-07',
        name: 'Ceinture & pochette cuir homme',
        category: 'Accessoires',
        price: 24000,
        cost_price: DEFAULT_DEMO_PRODUCT_COSTS[7],
        stock: 2,
        size_stocks: { ...DEFAULT_DEMO_PRODUCT_SIZE_STOCKS[7] },
        variants: 'Standard · Marron cognac, Noir profond, Doré',
        description: 'Coffret ceinture réversible boucle brossée et porte-cartes cuir véritable.',
        photos: [
          {
            id: 'acc7-1',
            url: '',
            colorName: 'Marron cognac',
            colorHex: '#8B4513',
          },
          {
            id: 'acc7-2',
            url: '',
            colorName: 'Noir profond',
            colorHex: '#18181B',
          },
          {
            id: 'acc7-3',
            url: '',
            colorName: 'Doré',
            colorHex: '#D4AF37',
          },
        ],
        active: true,
        updated_at: isoDaysOffset(-4),
      },
    ],
    nextProductId: 8,
    orders: [
      {
        id: 1,
        order_number: 'CMD-2026-101',
        lead_id: 1,
        customer_name: 'Aminata Diallo',
        customer_phone: '+226 70 00 00 01',
        channel: 'whatsapp',
        delivery_method: 'Showroom Ouaga 2000, Ouagadougou',
        status: 'en_preparation',
        expected_date: isoDaysOffset(1).slice(0, 10),
        created_at: isoDaysOffset(-0.3),
        notes: 'Préparer les coloris bleu et écru pour essayage.',
        items: [
          { product_id: 1, product_name: 'Robe en lin fluide', variant: 'M · bleu', qty: 1, unit_price: 45000 },
        ],
        total: 45000,
      },
      {
        id: 2,
        order_number: 'CMD-2026-102',
        lead_id: 10,
        customer_name: 'Sonia Kouassi',
        customer_phone: '+225 05 00 00 00 10',
        channel: 'whatsapp',
        delivery_method: 'Coursier Abidjan Cocody',
        status: 'retouche',
        expected_date: isoDaysOffset(2).slice(0, 10),
        created_at: isoDaysOffset(-1),
        notes: 'Ourlet ajusté à 142 cm avant expédition.',
        items: [
          { product_id: 2, product_name: 'Caftan brodé vert sauge', variant: 'L · vert sauge', qty: 1, unit_price: 72000 },
        ],
        total: 72000,
      },
      {
        id: 3,
        order_number: 'CMD-2026-103',
        lead_id: 3,
        customer_name: 'Mariam Sarr',
        customer_phone: '+226 70 00 00 03',
        channel: 'facebook_ads',
        delivery_method: 'Showroom Ouaga 2000, Ouagadougou',
        status: 'en_preparation',
        expected_date: isoDaysOffset(3).slice(0, 10),
        created_at: isoDaysOffset(-1.5),
        notes: 'Retrait en boutique vendredi.',
        items: [
          { product_id: 3, product_name: 'Ensemble deux pièces lin', variant: 'L · beige', qty: 1, unit_price: 62000 },
        ],
        total: 62000,
      },
      {
        id: 4,
        order_number: 'CMD-2026-104',
        lead_id: 5,
        customer_name: 'Clara Martin',
        customer_phone: '+33 6 00 00 00 05',
        channel: 'whatsapp',
        delivery_method: 'DHL Express Paris',
        status: 'expediee',
        stockDeducted: true,
        expected_date: isoDaysOffset(4).slice(0, 10),
        created_at: isoDaysOffset(-3),
        notes: 'Suivi DHL communiqué par WhatsApp.',
        items: [
          { product_id: 5, product_name: 'Robe de soirée satin', variant: 'S · noir', qty: 1, unit_price: 85000 },
        ],
        total: 85000,
      },
      {
        id: 5,
        order_number: 'CMD-2026-105',
        lead_id: 9,
        customer_name: 'Khady Ndiaye',
        customer_phone: '+226 70 00 00 09',
        channel: 'boutique',
        delivery_method: 'Showroom Ouaga 2000, Ouagadougou',
        status: 'livree',
        stockDeducted: true,
        expected_date: isoDaysOffset(-4).slice(0, 10),
        created_at: isoDaysOffset(-6),
        notes: 'Cliente VIP · remise en main propre.',
        items: [
          { product_id: 6, product_name: 'Tailleur complet écru', variant: 'M · écru', qty: 1, unit_price: 115000 },
        ],
        total: 115000,
      },
      {
        id: 6,
        order_number: 'CMD-2026-106',
        lead_id: 6,
        customer_name: 'Binta Fall',
        customer_phone: '+226 70 00 00 06',
        channel: 'boutique',
        delivery_method: 'Vente comptoir Ouagadougou',
        status: 'livree',
        stockDeducted: true,
        expected_date: isoDaysOffset(-5).slice(0, 10),
        created_at: isoDaysOffset(-7),
        notes: 'Payée en boutique.',
        items: [
          { product_id: 4, product_name: 'Sac à main cuir grainé', variant: 'Marron', qty: 1, unit_price: 28000 },
          { product_id: 7, product_name: 'Parure & sandales dorées', variant: 'Doré', qty: 1, unit_price: 19000 },
        ],
        total: 47000,
      },
      {
        id: 7,
        order_number: 'CMD-2026-107',
        lead_id: 9,
        customer_name: 'Khady Ndiaye',
        customer_phone: '+226 70 00 00 09',
        channel: 'boutique',
        delivery_method: 'Showroom Ouaga 2000, Ouagadougou',
        status: 'livree',
        stockDeducted: true,
        expected_date: isoDaysOffset(-18).slice(0, 10),
        created_at: isoDaysOffset(-20),
        notes: 'Commande VIP précédente.',
        items: [
          { product_id: 1, product_name: 'Chemise en lin col Mao', variant: 'M · Écru', qty: 2, unit_price: 36000 },
        ],
        total: 72000,
      },
      {
        id: 8,
        order_number: 'CMD-2026-108',
        lead_id: 9,
        customer_name: 'Khady Ndiaye',
        customer_phone: '+226 70 00 00 09',
        channel: 'whatsapp',
        delivery_method: 'Coursier Ouaga 2000',
        status: 'livree',
        stockDeducted: true,
        expected_date: isoDaysOffset(-32).slice(0, 10),
        created_at: isoDaysOffset(-35),
        notes: 'Première commande fidélité.',
        items: [
          { product_id: 5, product_name: 'Ensemble deux pièces lin homme', variant: 'M · Beige sable', qty: 1, unit_price: 74000 },
        ],
        total: 74000,
      },
      {
        id: 9,
        order_number: 'CMD-2026-109',
        lead_id: 13,
        customer_name: 'Oumou Diop',
        customer_phone: '+226 70 00 00 13',
        channel: 'boutique',
        delivery_method: 'Showroom Ouaga 2000, Ouagadougou',
        status: 'livree',
        stockDeducted: true,
        expected_date: isoDaysOffset(-62).slice(0, 10),
        created_at: isoDaysOffset(-64),
        notes: '2e commande — proche du palier VIP.',
        items: [
          { product_id: 5, product_name: 'Ensemble deux pièces lin homme', variant: 'L · Beige sable', qty: 1, unit_price: 74000 },
        ],
        total: 74000,
      },
    ],
    nextOrderId: 10,
    restockWaitlist: [
      {
        id: 1,
        product_id: 6,
        product_name: 'Mocassins cuir grainé cognac',
        lead_id: 7,
        customer_name: 'Eva Traoré',
        customer_phone: '+225 07 00 00 00 07',
        desired_size: '42',
        desired_color: 'Marron cognac',
        notes: 'Cherche absolument du 42 pour un cadeau à Ouagadougou.',
        status: 'waiting',
        created_at: isoDaysOffset(-2),
        notified_at: null,
        recorded_by: 'Fatou',
      },
      {
        id: 2,
        product_id: 5,
        product_name: 'Ensemble deux pièces lin homme',
        lead_id: 8,
        customer_name: 'Yasmin Ba',
        customer_phone: '+226 70 00 00 08',
        desired_size: 'XL',
        desired_color: 'Beige sable',
        notes: 'Veut être prévenue dès le prochain réassort XL en boutique.',
        status: 'waiting',
        created_at: isoDaysOffset(-1),
        notified_at: null,
        recorded_by: 'Aïcha',
      },
    ],
    nextRestockWaitlistId: 3,
    supportWhatsappNumber: '',
    settings: {
      initialized: true,
      demoMode: true,
      setupCompleted: false,
      boutique_name: 'MARYLINE',
      boutique_subtitle: DEFAULT_BOUTIQUE_SUBTITLE,
      currency: 'CFA',
      default_owner: 'MARYLINE',
      followup_alert_days: 7,
      whatsapp_autoreply: true,
      inbox_sound: false,
      business_phone: '',
      business_hours: 'Lun–Sam · 09h00 – 19h30',
      email_signature: 'Maryline · Atelier & Showroom Ouaga 2000, Ouagadougou',
    },
    integrations: [
      {
        id: 'n8n',
        name: 'Webhook n8n · Capture Leads',
        category: 'Automatisation',
        description: 'Réception et dédoublonnage automatique des prospects entrants via POST /api/webhook/n8n.',
        endpoint: '/api/webhook/n8n',
        connected: true,
        events_count: 142,
        last_sync: isoDaysOffset(-0.08),
      },
      {
        id: 'whatsapp',
        name: 'WhatsApp Business',
        category: 'Messagerie directe',
        description: 'Synchronisation des statuts, réponses rapides et notifications de commandes.',
        endpoint: 'Canal WhatsApp Showroom',
        connected: true,
        events_count: 89,
        last_sync: isoDaysOffset(-0.04),
      },
      {
        id: 'facebook_ads',
        name: 'Meta Ads · Formulaires',
        category: 'Acquisition',
        description: 'Remontée des prospects issus des campagnes sponsorisées Facebook & Instagram.',
        endpoint: 'Meta Lead Ads Sync',
        connected: true,
        events_count: 37,
        last_sync: isoDaysOffset(-0.5),
      },
      {
        id: 'instagram_reels',
        name: 'Instagram Reels Shopping',
        category: 'Social Commerce',
        description: 'Conversion des messages privés sur vos vidéos Reels en fiches prospects.',
        endpoint: 'Instagram DM Bridge',
        connected: true,
        events_count: 54,
        last_sync: isoDaysOffset(-0.2),
      },
    ],
    supportTickets: [
      {
        id: 1,
        subject: 'Synchroniser les nouveaux coloris Lin sur WhatsApp',
        category: 'Catalogue',
        priority: 'normale',
        status: 'ouvert',
        author: 'Fatou',
        created_at: isoDaysOffset(-0.5),
        description: 'Ajouter les photos du coloris vert sauge et écru dans les modèles de réponses rapides.',
      },
      {
        id: 2,
        subject: 'Vérifier le tarif DHL Paris pour commandes > 80 000 CFA',
        category: 'Livraison',
        priority: 'haute',
        status: 'ouvert',
        author: 'Aïcha',
        created_at: isoDaysOffset(-1.2),
        description: 'Mettre à jour la grille d’expédition internationale avant la collection de décembre.',
      },
      {
        id: 3,
        subject: 'Export mensuel des ventes gagnées en CFA',
        category: 'Comptabilité',
        priority: 'basse',
        status: 'resolu',
        author: 'MARYLINE',
        created_at: isoDaysOffset(-4),
        description: 'L’export CSV depuis la vue Prospects inclut désormais toutes les colonnes nécessaires.',
      },
    ],
    nextTicketId: 4,
    workers: TEAM_MEMBERS.map((member) => ({
      ...member,
      specialties: Array.isArray(member.specialties) ? [...member.specialties] : [],
      assignedLeadNames: Array.isArray(member.assignedLeadNames) ? [...member.assignedLeadNames] : [],
      permissions: normalizeMemberPermissions(member.permissions, member.space),
      pin: DEFAULT_MEMBER_PINS[member.id] || '1234',
      active: true,
    })),
    nextWorkerId: TEAM_MEMBERS.length + 1,
    mentorThreads: {},
    ...createInitialTeamChatState(),
    ...createInitialOrganicState(),
  }
}

function createBlankStore() {
  return {
    crmLeads: [],
    nextLeadId: 1,
    crmTasks: [],
    nextCrmTaskId: 1,
    interactions: [],
    nextInteractionId: 1,
    payments: [],
    nextPaymentId: 1,
    inboxItems: [],
    nextInboxId: 1,
    messageThreads: [],
    nextMessageId: 1,
    emails: [],
    nextEmailId: 1,
    meetings: [],
    nextMeetingId: 1,
    notes: [],
    nextNoteId: 1,
    whiteboards: [],
    nextWhiteboardId: 1,
    products: [],
    nextProductId: 1,
    orders: [],
    nextOrderId: 1,
    restockWaitlist: [],
    nextRestockWaitlistId: 1,
    supportWhatsappNumber: '',
    settings: {
      initialized: false,
      demoMode: false,
      setupCompleted: false,
      boutique_name: '',
      boutique_subtitle: '',
      currency: 'CFA',
      default_owner: '',
      followup_alert_days: 7,
      whatsapp_autoreply: true,
      inbox_sound: false,
      business_phone: '',
      business_hours: 'Lun–Sam · 09h00 – 19h30',
      email_signature: '',
    },
    integrations: [
      {
        id: 'n8n',
        name: 'Webhook n8n · Capture Leads',
        category: 'Automatisation',
        description: 'Réception et dédoublonnage automatique des prospects entrants via POST /api/webhook/n8n.',
        endpoint: '/api/webhook/n8n',
        connected: false,
        events_count: 0,
        last_sync: null,
      },
      {
        id: 'whatsapp',
        name: 'WhatsApp Business',
        category: 'Messagerie directe',
        description: 'Synchronisation des statuts, réponses rapides et notifications de commandes.',
        endpoint: 'Canal WhatsApp',
        connected: false,
        events_count: 0,
        last_sync: null,
      },
      {
        id: 'facebook_ads',
        name: 'Meta Ads · Formulaires',
        category: 'Acquisition',
        description: 'Remontée des prospects issus des campagnes sponsorisées Facebook & Instagram.',
        endpoint: 'Meta Lead Ads Sync',
        connected: false,
        events_count: 0,
        last_sync: null,
      },
      {
        id: 'instagram_reels',
        name: 'Instagram Reels Shopping',
        category: 'Social Commerce',
        description: 'Conversion des messages privés sur vos vidéos Reels en fiches prospects.',
        endpoint: 'Instagram DM Bridge',
        connected: false,
        events_count: 0,
        last_sync: null,
      },
    ],
    supportTickets: [],
    nextTicketId: 1,
    workers: [],
    nextWorkerId: 1,
    mentorThreads: {},
    teamMessages: [],
    nextTeamMessageId: 1,
    teamNotifications: [],
    nextTeamNotificationId: 1,
    organicPosts: [],
    nextOrganicPostId: 1,
    organicTestimonials: [],
    nextOrganicTestimonialId: 1,
    organicAdBenchmark: { metaSpendCfa: 0, metaAvgCpaCfa: 12500, pausedChannels: [] },
  }
}

function createInitialOrganicState() {
  const organicTestimonials = [
    {
      id: 1,
      customerName: 'Aminata Diallo',
      city: 'Ouagadougou',
      productId: 1,
      productName: 'Chemise en lin col Mao',
      rating: 5,
      quote: 'Tissu très frais pour la chaleur de Ouaga, coupe droite impeccable dès l’essayage.',
      sourceChannel: 'whatsapp',
      verifiedPurchase: true,
      approvedForSocial: true,
      createdBy: 'Fatou',
      createdAt: isoDaysOffset(-4),
    },
    {
      id: 2,
      customerName: 'Salimata Cissé',
      city: 'Abidjan',
      productId: 5,
      productName: 'Ensemble deux pièces lin homme',
      rating: 5,
      quote: 'Commandé en vidéo sur Insta et livré en 48h à Abidjan, finition atelier au top.',
      sourceChannel: 'instagram_reels',
      verifiedPurchase: true,
      approvedForSocial: true,
      createdBy: 'Aïcha',
      createdAt: isoDaysOffset(-9),
    },
    {
      id: 3,
      customerName: 'Moussa Kaboré',
      city: 'Ouagadougou',
      productId: 6,
      productName: 'Mocassins cuir grainé cognac',
      rating: 5,
      quote: 'Cuir souple dès le premier jour, zéro ampoule et très classe au bureau.',
      sourceChannel: 'boutique',
      verifiedPurchase: true,
      approvedForSocial: true,
      createdBy: 'Moussa',
      createdAt: isoDaysOffset(-2),
    },
  ]

  const organicPosts = [
    {
      id: 1,
      title: 'TikTok · Preuve client Chemise en lin col Mao',
      platform: 'tiktok',
      angle: 'testimonial_proof',
      productId: 1,
      productName: 'Chemise en lin col Mao',
      productPrice: 38000,
      testimonialId: 1,
      testimonialQuote: organicTestimonials[0].quote,
      testimonialAuthor: 'Aminata Diallo · Ouagadougou',
      hook: 'Pourquoi tout Ouaga demande cette chemise en lin',
      scriptBeats: [
        { time: '0–3s', label: 'Accroche arrêt de scroll', visual: 'Plan serré sur la chemise lin Écru en lumière naturelle', voiceover: '« Attends avant d’acheter ailleurs : regarde cette pièce MARYLINE. »' },
        { time: '3–9s', label: 'Preuve client vérifiée', visual: 'Incrustation avis Aminata Diallo (Ouagadougou)', voiceover: '« Voici ce qu’Aminata à Ouagadougou nous a écrit : Tissu très frais pour la chaleur de Ouaga. »' },
        { time: '9–14s', label: 'Offre claire & disponibilité', visual: '38 000 CFA · Tailles S, M, L, XL', voiceover: '« Tarif atelier 38 000 CFA, dispo dès maintenant au showroom Ouaga 2000. »' },
        { time: '14–18s', label: 'Conversion WhatsApp traçable', visual: 'Carte finale MARYLINE · Code TK-CHM01', voiceover: '« Écris-nous TK-CHM01 sur WhatsApp pour bloquer ta taille. »' },
      ],
      caption: 'Pourquoi tout Ouaga demande cette chemise en lin — Chemise en lin col Mao\n💎 Prix : 38 000 CFA · Code WhatsApp : TK-CHM01\n#TikTokBurkina #OuagaMode #MarylineBoutique',
      hashtags: ['#TikTokBurkina', '#OuagaMode', '#ModeHomme', '#MarylineBoutique'],
      trackingCode: 'TK-CHM01',
      styleId: 'drop',
      status: 'publie',
      assignedTo: 'Aïcha',
      scheduledDate: isoDaysOffset(-3).slice(0, 10),
      viewsCount: 4850,
      dmCount: 19,
      ordersCount: 3,
      revenueCfa: 114000,
      createdBy: 'Aïcha',
      createdAt: isoDaysOffset(-4),
      updatedAt: isoDaysOffset(-1),
    },
    {
      id: 2,
      title: 'Reels IG · Témoignage Abidjan Ensemble lin',
      platform: 'instagram_reels',
      angle: 'testimonial_proof',
      productId: 5,
      productName: 'Ensemble deux pièces lin homme',
      productPrice: 74000,
      testimonialId: 2,
      testimonialQuote: organicTestimonials[1].quote,
      testimonialAuthor: 'Salimata Cissé · Abidjan',
      hook: 'Commandé en vidéo, livré en 48h à Abidjan',
      scriptBeats: [
        { time: '0–3s', label: 'Accroche arrêt de scroll', visual: 'Défilé rapide coloris Beige sable & Vert sauge', voiceover: '« Commandé en vidéo, livré en 48h à Abidjan. »' },
        { time: '3–9s', label: 'Preuve client vérifiée', visual: 'Avis client vérifié Salimata Cissé (Abidjan)', voiceover: '« Finition atelier au top, prête à porter pour vos cérémonies. »' },
        { time: '9–14s', label: 'Offre claire & disponibilité', visual: '74 000 CFA · M, L · Stock limité', voiceover: '« 74 000 CFA, plus que quelques ensembles en M et L. »' },
        { time: '14–18s', label: 'Conversion WhatsApp traçable', visual: 'Code IG-ENS05', voiceover: '« Envoie IG-ENS05 sur WhatsApp. »' },
      ],
      caption: 'Commandé en vidéo, livré en 48h à Abidjan — Ensemble deux pièces lin homme\n💎 74 000 CFA · Code WhatsApp : IG-ENS05\n#ReelsMode #AtelierOuaga #Maryline',
      hashtags: ['#ReelsMode', '#AtelierOuaga', '#StyleAfricain', '#Maryline'],
      trackingCode: 'IG-ENS05',
      styleId: 'editorial',
      status: 'pret',
      assignedTo: 'Fatou',
      scheduledDate: isoDaysOffset(1).slice(0, 10),
      viewsCount: 0,
      dmCount: 0,
      ordersCount: 0,
      revenueCfa: 0,
      createdBy: 'MARYLINE',
      createdAt: isoDaysOffset(-1),
      updatedAt: isoDaysOffset(-1),
    },
    {
      id: 3,
      title: 'Reels FB · Défilé Veste Saharienne',
      platform: 'facebook_reels',
      angle: 'look_outfit',
      productId: 4,
      productName: 'Veste saharienne coton kaki',
      productPrice: 68000,
      testimonialId: null,
      testimonialQuote: '',
      testimonialAuthor: '',
      hook: 'Nouvelle veste saharienne arrivée au showroom',
      scriptBeats: [
        { time: '0–3s', label: 'Accroche', visual: 'Plan large sur portant showroom', voiceover: '« Nouvelle veste saharienne disponible. »' },
        { time: '3–9s', label: 'Détail matière & coloris', visual: 'Vue d’ensemble coton kaki', voiceover: '« Coupe classique coton. »' },
      ],
      caption: 'Nouvelle veste saharienne coton kaki · 68 000 CFA · Code FB-VST04\n#Ouagadougou #ModeMasculine',
      hashtags: ['#Ouagadougou', '#ModeMasculine', '#Maryline'],
      trackingCode: 'FB-VST04',
      styleId: 'obsidian',
      status: 'publie',
      assignedTo: 'Moussa',
      scheduledDate: isoDaysOffset(-5).slice(0, 10),
      viewsCount: 1840,
      dmCount: 1,
      ordersCount: 0,
      revenueCfa: 0,
      createdBy: 'Moussa',
      createdAt: isoDaysOffset(-5),
      updatedAt: isoDaysOffset(-2),
    },
  ]

  return {
    organicPosts,
    nextOrganicPostId: organicPosts.length + 1,
    organicTestimonials,
    nextOrganicTestimonialId: organicTestimonials.length + 1,
    organicAdBenchmark: { metaSpendCfa: 45000, metaAvgCpaCfa: 12500, pausedChannels: [] },
  }
}

function createInitialTeamChatState() {
  const membersById = Object.fromEntries(TEAM_MEMBERS.map((m) => [m.id, m]))
  const makeMsg = (id, channelId, senderId, recipientId, text, offsetDays) => {
    const sender = membersById[senderId] || TEAM_MEMBERS[0]
    return {
      id,
      channelId,
      senderId: sender.id,
      senderName: sender.name,
      senderShortName: sender.shortName,
      senderRole: sender.role,
      senderGradient: sender.gradient,
      recipientId: recipientId || null,
      text,
      createdAt: isoDaysOffset(offsetDays),
    }
  }

  const teamMessages = [
    makeMsg(
      1,
      TEAM_GENERAL_CHANNEL_ID,
      'fatou',
      null,
      'Bonjour toute l’équipe ! Le portant Capsule Lin (bleu glacier & écru) est prêt au showroom pour les essayages de cet après-midi.',
      -0.18
    ),
    makeMsg(
      2,
      TEAM_GENERAL_CHANNEL_ID,
      'aicha',
      null,
      'Point logistique Abidjan : le départ coursier est calé à 15h30, prévenez-moi ici si un autre colis doit partir aujourd’hui.',
      -0.11
    ),
    makeMsg(
      3,
      TEAM_GENERAL_CHANNEL_ID,
      'moussa',
      null,
      'Inventaire mis à jour : il reste 2 robes de soirée satin noir et 3 caftans brodés vert sauge en rayon.',
      -0.06
    ),
    makeMsg(
      4,
      getDirectChannelId('fatou', 'maryline'),
      'fatou',
      'maryline',
      'Maryline, Aminata Diallo vient de répondre : elle souhaite bloquer la robe en lin écru taille M jusqu’à 17h. Je valide la réservation ?',
      -0.05
    ),
    makeMsg(
      5,
      getDirectChannelId('aicha', 'maryline'),
      'aicha',
      'maryline',
      'Maryline, Clara Martin demande la confirmation du délai DHL express vers Paris avant midi pour sa robe de soirée.',
      -0.03
    ),
    makeMsg(
      6,
      getDirectChannelId('moussa', 'maryline'),
      'moussa',
      'maryline',
      'Bonjour Maryline, le coffret VIP de Khady Ndiaye est préparé et étiqueté au showroom Ouaga 2000.',
      -0.4
    ),
  ]

  const teamNotifications = [
    {
      id: 1,
      messageId: 2,
      channelId: TEAM_GENERAL_CHANNEL_ID,
      senderId: 'aicha',
      senderName: 'Aïcha Traoré',
      recipientId: 'maryline',
      title: 'Canal général · Aïcha Traoré',
      preview: 'Point logistique Abidjan : le départ coursier est calé à 15h30...',
      createdAt: teamMessages[1].createdAt,
      read: false,
    },
    {
      id: 2,
      messageId: 3,
      channelId: TEAM_GENERAL_CHANNEL_ID,
      senderId: 'moussa',
      senderName: 'Moussa Ndiaye',
      recipientId: 'maryline',
      title: 'Canal général · Moussa Ndiaye',
      preview: 'Inventaire mis à jour : il reste 2 robes de soirée satin noir...',
      createdAt: teamMessages[2].createdAt,
      read: false,
    },
    {
      id: 3,
      messageId: 4,
      channelId: getDirectChannelId('fatou', 'maryline'),
      senderId: 'fatou',
      senderName: 'Fatou Sow',
      recipientId: 'maryline',
      title: 'Message direct · Fatou Sow',
      preview: 'Maryline, Aminata Diallo vient de répondre : elle souhaite bloquer la robe en lin...',
      createdAt: teamMessages[3].createdAt,
      read: false,
    },
    {
      id: 4,
      messageId: 5,
      channelId: getDirectChannelId('aicha', 'maryline'),
      senderId: 'aicha',
      senderName: 'Aïcha Traoré',
      recipientId: 'maryline',
      title: 'Message direct · Aïcha Traoré',
      preview: 'Maryline, Clara Martin demande la confirmation du délai DHL express vers Paris...',
      createdAt: teamMessages[4].createdAt,
      read: false,
    },
  ]

  return {
    teamMessages,
    nextTeamMessageId: teamMessages.length + 1,
    teamNotifications,
    nextTeamNotificationId: teamNotifications.length + 1,
  }
}

function getSupabaseConfig() {
  const url = process.env.SUPABASE_URL?.trim()
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()

  if (!url && !serviceKey) {
    if (process.env.VERCEL === '1') {
      throw new Error('Configure SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY dans les variables d’environnement Vercel.')
    }
    return null
  }

  if (!url || !serviceKey) {
    throw new Error('SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY doivent être configurées ensemble.')
  }

  return { url: url.replace(/\/+$/, ''), serviceKey }
}

function getSupabaseStorageHeaders(config, contentType) {
  return {
    apikey: config.serviceKey,
    Authorization: `Bearer ${config.serviceKey}`,
    ...(contentType ? { 'Content-Type': contentType } : {}),
  }
}

export async function uploadTeamAudio(audioDataUri) {
  const config = getSupabaseConfig()
  if (!config) return null

  const { mimeType, bytes } = parseTeamAudioDataUri(audioDataUri)
  const extension = getTeamAudioExtension(mimeType)
  const bucketUrl = `${config.url}/storage/v1/bucket`
  const bucketResponse = await fetch(bucketUrl, {
    method: 'POST',
    headers: getSupabaseStorageHeaders(config, 'application/json'),
    body: JSON.stringify({
      id: SUPABASE_AUDIO_BUCKET,
      name: SUPABASE_AUDIO_BUCKET,
      public: false,
      file_size_limit: MAX_TEAM_AUDIO_BYTES,
      allowed_mime_types: ['audio/webm', 'audio/mp4', 'audio/ogg', 'audio/mpeg', 'audio/wav', 'audio/x-wav'],
    }),
  })
  if (!bucketResponse.ok) {
    const detail = await bucketResponse.text()
    if (!isExistingTeamAudioBucketResponse(bucketResponse.status, detail)) {
      throw new Error(`Impossible de préparer le stockage des vocaux (${bucketResponse.status}) : ${detail.slice(0, 200)}`)
    }
  }

  const objectPath = `${randomUUID()}.${extension}`
  const objectUrl = `${config.url}/storage/v1/object/${SUPABASE_AUDIO_BUCKET}/${objectPath}`
  const uploadResponse = await fetch(objectUrl, {
    method: 'POST',
    headers: {
      ...getSupabaseStorageHeaders(config, mimeType),
      'x-upsert': 'false',
      'cache-control': '3600',
    },
    body: bytes,
  })
  if (!uploadResponse.ok) {
    const detail = await uploadResponse.text()
    throw new Error(`Impossible d’enregistrer le vocal dans Supabase (${uploadResponse.status}) : ${detail.slice(0, 200)}`)
  }

  return objectPath
}

export async function getTeamMessageAudioPath(messageId, memberId) {
  const store = await getStore()
  const cleanMember = String(memberId || '').trim().toLowerCase()
  if (!store.workers.some((worker) => worker.id === cleanMember && worker.active !== false)) return null
  const message = store.teamMessages.find((item) => String(item.id) === String(messageId))
  if (
    !message ||
    (message.channelId !== TEAM_GENERAL_CHANNEL_ID && !isDirectChannelForMember(message.channelId, cleanMember))
  ) {
    return null
  }
  return message?.audioPath || null
}

export async function readTeamAudio(objectPath) {
  const config = getSupabaseConfig()
  if (!config) throw new Error('Le stockage Supabase des vocaux n’est pas configuré.')
  if (!/^[0-9a-f-]+\.(?:webm|mp4|ogg|mp3|wav)$/i.test(String(objectPath || ''))) {
    throw new Error('Le chemin du vocal est invalide.')
  }

  const response = await fetch(
    `${config.url}/storage/v1/object/${SUPABASE_AUDIO_BUCKET}/${objectPath}`,
    { headers: getSupabaseStorageHeaders(config) }
  )
  if (!response.ok) {
    const detail = await response.text()
    const error = new Error(`Impossible de récupérer le vocal dans Supabase (${response.status}) : ${detail.slice(0, 200)}`)
    error.status = response.status
    throw error
  }

  return {
    bytes: Buffer.from(await response.arrayBuffer()),
    mimeType: response.headers.get('content-type')?.split(';')[0] || 'application/octet-stream',
  }
}

async function supabaseRequest(config, method, query = '', body, prefer) {
  const response = await fetch(`${config.url}/rest/v1/${SUPABASE_TABLE}${query}`, {
    method,
    headers: {
      apikey: config.serviceKey,
      Authorization: `Bearer ${config.serviceKey}`,
      'Content-Type': 'application/json',
      ...(prefer ? { Prefer: prefer } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    cache: 'no-store',
  })

  if (!response.ok) {
    const message = await response.text()
    const error = new Error(`Supabase ${method} ${SUPABASE_TABLE} a échoué (${response.status}): ${message.slice(0, 300)}`)
    error.status = response.status
    throw error
  }

  if (response.status === 204) return []
  return response.json()
}

async function loadStoreFromSupabase(config) {
  const rows = await supabaseRequest(config, 'GET', '?id=eq.main&select=state,revision')
  if (rows.length) {
    const store = rows[0].state
    store[STORE_REVISION] = Number(rows[0].revision)
    return store
  }

  const initialStore = createBlankStore()
  try {
    const inserted = await supabaseRequest(
      config,
      'POST',
      '',
      { id: 'main', state: initialStore, revision: 1 },
      'return=representation'
    )
    if (inserted.length) {
      inserted[0].state[STORE_REVISION] = Number(inserted[0].revision)
      return inserted[0].state
    }
  } catch (error) {
    if (error.status !== 409) throw error
  }

  const latest = await supabaseRequest(config, 'GET', '?id=eq.main&select=state,revision')
  if (!latest.length) {
    throw new Error('La ligne de données CRM Supabase n’a pas pu être initialisée.')
  }
  latest[0].state[STORE_REVISION] = Number(latest[0].revision)
  return latest[0].state
}

async function saveStore(store = globalThis.__marylinCrmStore) {
  if (!store) return

  const config = getSupabaseConfig()
  if (config) {
    const revision = Number(store[STORE_REVISION])
    if (!Number.isInteger(revision) || revision < 1) {
      throw new Error('La version des données CRM Supabase est invalide. Rechargez la page et réessayez.')
    }

    const updated = await supabaseRequest(
      config,
      'PATCH',
      `?id=eq.main&revision=eq.${revision}&select=revision`,
      { state: store, revision: revision + 1, updated_at: new Date().toISOString() },
      'return=representation'
    )
    if (!updated.length) {
      throw new Error('Les données CRM ont changé dans une autre session. Actualisez la page puis réessayez.')
    }
    store[STORE_REVISION] = Number(updated[0].revision)
    return
  }

  try {
    fs.mkdirSync(STORE_DIR, { recursive: true })
    const tmpFile = `${STORE_FILE}.tmp`
    fs.writeFileSync(tmpFile, JSON.stringify(store), 'utf8')
    fs.renameSync(tmpFile, STORE_FILE)
  } catch (error) {
    throw new Error(`Impossible d’enregistrer la base CRM locale : ${error.message}`)
  }
}

function loadStoreFromDisk() {
  if (!fs.existsSync(STORE_FILE)) return null
  try {
    const raw = fs.readFileSync(STORE_FILE, 'utf8')
    const parsed = JSON.parse(raw)
    if (parsed && typeof parsed === 'object' && parsed.settings) {
      return parsed
    }
    throw new Error('Le fichier de données CRM local ne contient pas une base valide.')
  } catch (error) {
    throw new Error(`Impossible de lire la base CRM locale : ${error.message}`)
  }
}

async function getStore() {
  const config = getSupabaseConfig()
  let store

  if (config) {
    store = await loadStoreFromSupabase(config)
  } else if (!globalThis.__marylinCrmStore) {
    const fromDisk = loadStoreFromDisk()
    if (
      fromDisk &&
      fromDisk.settings?.initialized &&
      Array.isArray(fromDisk.workers) &&
      fromDisk.workers.length > 0
    ) {
      globalThis.__marylinCrmStore = fromDisk
    } else {
      globalThis.__marylinCrmStore = createInitialStore()
      await saveStore(globalThis.__marylinCrmStore)
    }
    store = globalThis.__marylinCrmStore
  } else {
    store = globalThis.__marylinCrmStore
  }

  if (!Array.isArray(store.workers) || store.workers.length === 0) {
    if (config) {
      store.workers = []
      store.nextWorkerId = 1
    } else {
      const seeded = createInitialStore()
      store.workers = seeded.workers
      store.nextWorkerId = seeded.nextWorkerId
    }
  } else {
    for (const w of store.workers) {
      w.permissions = normalizeMemberPermissions(w.permissions, w.space)
      if (!w.pin) {
        w.pin = DEFAULT_MEMBER_PINS[w.id] || '1234'
      }
    }
  }
  if (!store.settings || typeof store.settings !== 'object') {
    store.settings = createBlankStore().settings
  }
  if (LEGACY_BOUTIQUE_SUBTITLES.has(store.settings.boutique_subtitle)) {
    store.settings.boutique_subtitle = DEFAULT_BOUTIQUE_SUBTITLE
    await saveStore(store)
  }
  if (store.settings.initialized === undefined) {
    store.settings.initialized = store.workers.length > 0
  }
  if (!store.settings.currency) {
    store.settings.currency = 'CFA'
  }
  if (store.settings.business_phone === undefined) {
    store.settings.business_phone = ''
  }
  if (store.settings.business_hours === undefined) {
    store.settings.business_hours = 'Lun–Sam · 09h00 – 19h30'
  }
  if (!store.mentorThreads || typeof store.mentorThreads !== 'object') {
    store.mentorThreads = {}
  }
  if (!Array.isArray(store.teamMessages)) {
    store.teamMessages = []
    store.nextTeamMessageId = 1
  }
  if (!Array.isArray(store.teamNotifications)) {
    store.teamNotifications = []
    store.nextTeamNotificationId = 1
  }
  if (!Array.isArray(store.crmTasks)) {
    store.crmTasks = []
    store.nextCrmTaskId = 1
  }
  if (!Number.isInteger(store.nextCrmTaskId) || store.nextCrmTaskId < 1) {
    store.nextCrmTaskId = store.crmTasks.reduce((maxId, task) => Math.max(maxId, Number(task.id) || 0), 0) + 1
  }

  // Safely hydrate new Modules 2/3/4 fields on existing persisted stores without overwriting user edits
  if (Array.isArray(store.crmLeads)) {
    for (const lead of store.crmLeads) {
      if (!lead || typeof lead !== 'object') continue
      const demoPreset = lead.demo === 1 ? DEFAULT_DEMO_LEAD_PROFILES[lead.id] : null
      if (lead.buying_profile === undefined) {
        lead.buying_profile = demoPreset?.buying_profile || ''
      }
      if (!lead.style_profile || typeof lead.style_profile !== 'object') {
        lead.style_profile = normalizeStyleProfile(demoPreset?.style_profile)
      } else {
        lead.style_profile = normalizeStyleProfile(lead.style_profile)
      }
      if (!Array.isArray(lead.perks)) {
        lead.perks = (demoPreset?.perks || []).map((p) => ({
          id: p.id,
          type: p.type,
          label: p.label,
          value_cfa: p.value_cfa,
          notes: p.notes || '',
          date: isoDaysOffset(p.dateOffsetDays || -1),
          recorded_by: p.recorded_by || 'MARYLINE',
        }))
      }
    }
  }

  if (Array.isArray(store.products)) {
    for (const product of store.products) {
      if (!product || typeof product !== 'object') continue
      if (product.cost_price === undefined) {
        product.cost_price = DEFAULT_DEMO_PRODUCT_COSTS[product.id] ?? Math.round((Number(product.price) || 0) * 0.52)
      }
      if (!product.size_stocks || typeof product.size_stocks !== 'object') {
        const demoPreset = DEFAULT_DEMO_PRODUCT_SIZE_STOCKS[product.id]
        const demoPresetSum = demoPreset
          ? Object.values(demoPreset).reduce((s, n) => s + (Number(n) || 0), 0)
          : -1
        if (demoPreset && demoPresetSum === (Number(product.stock) || 0)) {
          product.size_stocks = { ...demoPreset }
        } else {
          product.size_stocks = normalizeProductSizeStocks(null, product.variants, product.stock)
        }
      } else {
        product.size_stocks = normalizeProductSizeStocks(product.size_stocks, product.variants, product.stock)
      }
    }
  }

  if (Array.isArray(store.orders)) {
    for (const order of store.orders) {
      if (!order || typeof order !== 'object') continue
      if ((order.status === 'expediee' || order.status === 'livree') && order.stockDeducted === undefined) {
        order.stockDeducted = true
      }
      const dispatchPreset = DEFAULT_DEMO_ORDER_DISPATCH[order.id]
      if (order.delivery_zone === undefined) {
        order.delivery_zone = dispatchPreset?.delivery_zone || inferOrderDeliveryZone(order)
      }
      if (order.courier_name === undefined) {
        order.courier_name = dispatchPreset?.courier_name || inferOrderCourier(order)
      }
      if (order.tracking_ref === undefined && dispatchPreset?.tracking_ref) {
        order.tracking_ref = dispatchPreset.tracking_ref
      }
      if (order.payment_status === undefined) {
        order.payment_status = order.status === 'livree' ? 'paid' : (dispatchPreset?.payment_status || 'cod')
      }
      if (order.payment_method === undefined) {
        order.payment_method = dispatchPreset?.payment_method || 'especes'
      }
      if (order.amount_paid === undefined) {
        if (order.status === 'livree' || order.payment_status === 'paid') {
          order.amount_paid = Math.max(0, Number(order.total) || 0)
        } else if (dispatchPreset?.amount_paid !== undefined) {
          order.amount_paid = dispatchPreset.amount_paid
        } else {
          order.amount_paid = 0
        }
      }
    }
  }

  let storeMigrated = false
  if (!Array.isArray(store.restockWaitlist)) {
    if (store.settings?.demoMode) {
      const seeded = createInitialStore()
      store.restockWaitlist = seeded.restockWaitlist
      store.nextRestockWaitlistId = seeded.nextRestockWaitlistId
    } else {
      store.restockWaitlist = []
      store.nextRestockWaitlistId = 1
    }
    storeMigrated = true
  }
  if (!Number.isInteger(store.nextRestockWaitlistId) || store.nextRestockWaitlistId < 1) {
    store.nextRestockWaitlistId = store.restockWaitlist.reduce((m, item) => Math.max(m, Number(item.id) || 0), 0) + 1
  }

  if (!Array.isArray(store.cashClosings)) {
    store.cashClosings = []
    store.nextCashClosingId = 1
  }

  if (!Array.isArray(store.organicPosts) || !Array.isArray(store.organicTestimonials)) {
    const seededOrganic = createInitialOrganicState()
    if (!Array.isArray(store.organicPosts)) {
      store.organicPosts = store.settings?.demoMode ? seededOrganic.organicPosts : []
      store.nextOrganicPostId = store.settings?.demoMode ? seededOrganic.nextOrganicPostId : 1
    }
    if (!Array.isArray(store.organicTestimonials)) {
      store.organicTestimonials = store.settings?.demoMode ? seededOrganic.organicTestimonials : []
      store.nextOrganicTestimonialId = store.settings?.demoMode ? seededOrganic.nextOrganicTestimonialId : 1
    }
    storeMigrated = true
  }
  if (!Number.isInteger(store.nextOrganicPostId) || store.nextOrganicPostId < 1) {
    store.nextOrganicPostId = store.organicPosts.reduce((m, item) => Math.max(m, Number(item.id) || 0), 0) + 1
  }
  if (!Number.isInteger(store.nextOrganicTestimonialId) || store.nextOrganicTestimonialId < 1) {
    store.nextOrganicTestimonialId = store.organicTestimonials.reduce((m, item) => Math.max(m, Number(item.id) || 0), 0) + 1
  }
  if (!store.organicAdBenchmark || typeof store.organicAdBenchmark !== 'object') {
    store.organicAdBenchmark = {
      metaSpendCfa: store.settings?.demoMode ? 45000 : 0,
      metaAvgCpaCfa: 12500,
      pausedChannels: [],
    }
    storeMigrated = true
  } else if (!Array.isArray(store.organicAdBenchmark.pausedChannels)) {
    store.organicAdBenchmark.pausedChannels = []
  }

  const replaceLegacyGeo = (text) => {
    if (typeof text !== 'string' || !text) return text
    return text
      .replace(/Showroom Plateau,\s*Dakar/gi, 'Showroom Ouaga 2000, Ouagadougou')
      .replace(/Atelier & Showroom Plateau,\s*Dakar/gi, 'Atelier & Showroom Ouaga 2000, Ouagadougou')
      .replace(/Vente comptoir Dakar/gi, 'Vente comptoir Ouagadougou')
      .replace(/Coursier Dakar Plateau/gi, 'Coursier Ouaga 2000')
      .replace(/Dakar Plateau/gi, 'Ouaga 2000')
      .replace(/showroom Plateau/gi, 'showroom Ouaga 2000')
      .replace(/atelier Plateau/gi, 'atelier Ouaga 2000')
      .replace(/\bDakar\b/g, 'Ouagadougou')
      .replace(/\bSénégal\b/g, 'Burkina Faso')
      .replace(/\bThiès\b/g, 'Bobo-Dioulasso')
      .replace(/\bSaint-Louis\b/g, 'Koudougou')
      .replace(/\+221 77 000 00 /g, '+226 70 00 00 ')
      .replace(/\+221 77 (\d{3}) (\d{2}) (\d{2})/g, '+226 70 $1 $2 $3')
  }

  const migrateFields = (obj, keys) => {
    if (!obj || typeof obj !== 'object') return
    for (const k of keys) {
      if (typeof obj[k] === 'string') {
        const next = replaceLegacyGeo(obj[k])
        if (next !== obj[k]) {
          obj[k] = next
          storeMigrated = true
        }
      } else if (Array.isArray(obj[k])) {
        obj[k] = obj[k].map((item) => {
          if (typeof item !== 'string') return item
          const next = replaceLegacyGeo(item)
          if (next !== item) storeMigrated = true
          return next
        })
      }
    }
  }

  for (const lead of store.crmLeads || []) {
    if (lead?.demo === 1) {
      migrateFields(lead, ['telephone', 'ville', 'pays', 'notes'])
    }
  }
  for (const order of store.orders || []) {
    migrateFields(order, ['customer_phone', 'delivery_method', 'notes'])
  }
  for (const meeting of store.meetings || []) {
    migrateFields(meeting, ['location', 'notes'])
  }
  for (const product of store.products || []) {
    migrateFields(product, ['description'])
  }
  for (const thread of store.messageThreads || []) {
    for (const msg of thread?.messages || []) {
      migrateFields(msg, ['text'])
    }
  }
  for (const email of store.emails || []) {
    migrateFields(email, ['subject', 'preview'])
    for (const msg of email?.messages || []) {
      migrateFields(msg, ['body'])
    }
  }
  for (const msg of store.teamMessages || []) {
    migrateFields(msg, ['text'])
  }
  for (const notif of store.teamNotifications || []) {
    migrateFields(notif, ['preview', 'title'])
  }
  for (const worker of store.workers || []) {
    migrateFields(worker, ['phone', 'location', 'title', 'role', 'bio', 'specialties'])
  }
  for (const note of store.notes || []) {
    migrateFields(note, ['title', 'content'])
  }
  for (const task of store.tasks || []) {
    migrateFields(task, ['title', 'description'])
  }
  for (const entry of store.restockWaitlist || []) {
    migrateFields(entry, ['notes', 'customer_phone'])
  }
  migrateFields(store.settings, ['email_signature'])

  if (storeMigrated && !config) {
    try {
      await saveStore(store)
    } catch {
      // Ignore save error during passive migration read
    }
  }

  return store
}

export const db = {
  prepare: () => ({
    get: () => null,
    all: () => [],
    run: () => ({ changes: 0 })
  })
}

export async function initDatabase() {
  return getStore()
}

export async function getDb() {
  return getStore()
}

export async function createLead(leadData) {
  const store = await getStore()

  if (!SOURCE_VALUES.includes(leadData.source)) throw new Error('Source de prospect invalide')
  if (leadData.statut && !STAGE_VALUES.includes(leadData.statut)) throw new Error('Étape de vente invalide')

  const fields = [
    'nom', 'telephone', 'email', 'source', 'statut', 'montant_potentiel',
    'probabilite', 'date_cloture_prevue', 'prochaine_action',
    'prochaine_relance', 'ville', 'pays', 'produit', 'variante',
    'responsable', 'notes', 'raison_perte', 'buying_profile'
  ]
  const normalizedPhone = (leadData.telephone || '').replace(/\D/g, '')
  const normalizedEmail = (leadData.email || '').trim().toLowerCase()
  const existing = store.crmLeads
    .filter((candidate) => candidate.demo === 0)
    .find((candidate) => {
      const candidatePhone = (candidate.telephone || '').replace(/\D/g, '')
      const candidateEmail = (candidate.email || '').trim().toLowerCase()
      return (normalizedPhone && candidatePhone === normalizedPhone) ||
        (normalizedEmail && candidateEmail === normalizedEmail)
    })

  if (existing) {
    const now = new Date().toISOString()
    const updates = fields.filter((field) => leadData[field] !== undefined && leadData[field] !== '')
    if (updates.length > 0 || leadData.style_profile) {
      for (const field of updates) {
        existing[field] = field === 'montant_potentiel' || field === 'probabilite'
          ? Number(leadData[field]) || 0
          : leadData[field]
      }
      if (leadData.style_profile && typeof leadData.style_profile === 'object') {
        existing.style_profile = normalizeStyleProfile({ ...existing.style_profile, ...leadData.style_profile })
      }
      existing.dernier_contact = now
      existing.date_maj = now
      await saveStore(store)
    }
    return existing.id
  }

  if (!leadData.telephone && !leadData.email) throw new Error('Un téléphone ou un e-mail est requis')

  const now = new Date().toISOString()
  const statut = leadData.statut || 'nouveau'
  const id = store.nextLeadId++
  const newLead = {
    id,
    nom: leadData.nom || '',
    telephone: leadData.telephone || '',
    email: leadData.email || '',
    source: leadData.source,
    statut,
    montant_potentiel: Number(leadData.montant_potentiel) || 0,
    probabilite: Number(leadData.probabilite ?? STAGE_PROBABILITIES[statut]),
    date_cloture_prevue: leadData.date_cloture_prevue || null,
    prochaine_action: leadData.prochaine_action || '',
    date_creation: now,
    date_maj: now,
    dernier_contact: now,
    prochaine_relance: leadData.prochaine_relance || isoDaysOffset(2),
    ville: leadData.ville || '',
    pays: leadData.pays || '',
    produit: leadData.produit || '',
    variante: leadData.variante || '',
    responsable: leadData.responsable || store.settings?.default_owner || 'Propriétaire',
    notes: leadData.notes || '',
    raison_perte: leadData.raison_perte || '',
    buying_profile: ['presse', 'style'].includes(leadData.buying_profile) ? leadData.buying_profile : '',
    style_profile: normalizeStyleProfile(leadData.style_profile),
    perks: [],
    date_cloture: statut === 'gagne' || statut === 'perdu' ? now : null,
    demo: 0
  }

  store.crmLeads.push(newLead)
  await saveStore(store)
  return id
}

export async function getLeads(filters = {}) {
  const store = await getStore()
  let results = store.crmLeads.slice()

  if (filters.source) {
    results = results.filter((lead) => lead.source === filters.source)
  }

  if (filters.statut) {
    results = results.filter((lead) => lead.statut === filters.statut)
  }

  if (filters.search) {
    const term = String(filters.search).toLowerCase()
    results = results.filter((lead) =>
      (lead.nom || '').toLowerCase().includes(term) ||
      (lead.telephone || '').toLowerCase().includes(term) ||
      (lead.email || '').toLowerCase().includes(term)
    )
  }

  results.sort((a, b) => {
    if (a.demo !== b.demo) return a.demo - b.demo
    return String(b.date_creation).localeCompare(String(a.date_creation))
  })

  return results
}

export async function getLeadById(id) {
  const store = await getStore()
  const numericId = Number(id)
  return store.crmLeads.find((lead) => lead.id === numericId) || null
}

export async function updateLead(id, updates) {
  const store = await getStore()
  const numericId = Number(id)
  const lead = store.crmLeads.find((item) => item.id === numericId)
  if (!lead) return

  const allowedFields = [
    'nom', 'telephone', 'email', 'source', 'statut', 'montant_potentiel',
    'probabilite', 'date_cloture_prevue', 'prochaine_action',
    'prochaine_relance', 'ville', 'pays', 'produit', 'variante',
    'responsable', 'notes', 'raison_perte', 'buying_profile', 'style_profile'
  ]
  const fields = Object.keys(updates).filter((key) => allowedFields.includes(key))
  if (updates.statut && updates.probabilite === undefined && !fields.includes('probabilite')) {
    fields.push('probabilite')
  }
  if (fields.length === 0 && !updates.touchContact) {
    throw new Error('Aucune information modifiable fournie')
  }
  if (updates.source && !SOURCE_VALUES.includes(updates.source)) throw new Error('Source de prospect invalide')
  if (updates.statut && !STAGE_VALUES.includes(updates.statut)) throw new Error('Étape de vente invalide')

  for (const field of fields) {
    if (field === 'probabilite' && updates.probabilite === undefined && updates.statut) {
      lead.probabilite = STAGE_PROBABILITIES[updates.statut]
    } else if (field === 'montant_potentiel' || field === 'probabilite') {
      lead[field] = Number(updates[field]) || 0
    } else if (field === 'buying_profile') {
      lead.buying_profile = ['presse', 'style'].includes(updates.buying_profile) ? updates.buying_profile : ''
    } else if (field === 'style_profile') {
      lead.style_profile = normalizeStyleProfile(updates.style_profile)
    } else {
      lead[field] = updates[field]
    }
  }

  const now = new Date().toISOString()
  lead.dernier_contact = now
  lead.date_maj = now
  if (updates.touchContact && !updates.prochaine_relance) {
    lead.prochaine_relance = isoDaysOffset(3)
  }
  if (updates.statut) {
    if (updates.statut === 'gagne' || updates.statut === 'perdu') {
      lead.date_cloture = lead.date_cloture || now
    } else {
      lead.date_cloture = null
    }
  }
  await saveStore(store)
}

export async function addCustomerPerk(id, perkData = {}) {
  const store = await getStore()
  const numericId = Number(id)
  const lead = store.crmLeads.find((item) => item.id === numericId)
  if (!lead) return null

  const label = String(perkData.label || '').trim()
  if (!label) throw new Error('Le libellé du cadeau ou de la remise est requis')
  const type = perkData.type === 'promo' ? 'promo' : 'cadeau'
  const valueCfa = Math.max(0, Number(perkData.value_cfa) || 0)

  if (!Array.isArray(lead.perks)) lead.perks = []
  const nextPerkId = lead.perks.reduce((maxId, p) => Math.max(maxId, Number(p.id) || 0), 0) + 1
  const perk = {
    id: nextPerkId,
    type,
    label,
    value_cfa: valueCfa,
    notes: String(perkData.notes || '').trim(),
    date: new Date().toISOString(),
    recorded_by: String(perkData.recorded_by || 'Équipe').trim(),
  }
  lead.perks.unshift(perk)
  lead.date_maj = new Date().toISOString()
  await saveStore(store)
  return lead
}

export async function deleteCustomerPerk(id, perkId) {
  const store = await getStore()
  const numericId = Number(id)
  const lead = store.crmLeads.find((item) => item.id === numericId)
  if (!lead) return null
  if (!Array.isArray(lead.perks)) lead.perks = []
  lead.perks = lead.perks.filter((p) => Number(p.id) !== Number(perkId))
  lead.date_maj = new Date().toISOString()
  await saveStore(store)
  return lead
}

export async function deleteLead(id) {
  const store = await getStore()
  const numericId = Number(id)
  store.crmLeads = store.crmLeads.filter((lead) => !(lead.id === numericId && lead.demo === 0))
  await saveStore(store)
}

export async function getCrmTasks() {
  const store = await getStore()
  return store.crmTasks
    .filter((task) => task.status === 'pending')
    .map((task) => {
      const lead = store.crmLeads.find((item) => item.id === task.lead_id)
      return {
        ...task,
        lead_name: lead?.nom || null,
        lead_phone: lead?.telephone || null,
      }
    })
    .sort((a, b) => String(a.due_at).localeCompare(String(b.due_at)))
}

export async function createCrmTask(taskData = {}) {
  const store = await getStore()
  const title = String(taskData.title || '').trim()
  const description = String(taskData.description || '').trim()
  const dueAt = new Date(taskData.dueAt)
  const assignedTo = String(taskData.assignedTo || '').trim()
  const priority = String(taskData.priority || 'normal')
  const kind = String(taskData.kind || 'task')
  const channel = String(taskData.channel || 'other')
  const leadId = taskData.leadId === '' || taskData.leadId == null ? null : Number(taskData.leadId)

  if (!title || title.length > 200) throw new Error('Le titre est requis et doit contenir au maximum 200 caractères.')
  if (!taskData.dueAt || Number.isNaN(dueAt.getTime())) throw new Error('Choisis une date et une heure valides.')
  if (description.length > 2000) throw new Error('La description doit contenir au maximum 2 000 caractères.')
  if (assignedTo.length > 120) throw new Error('Le nom du responsable est trop long.')
  if (!['task', 'followup'].includes(kind)) throw new Error('Le type sélectionné est invalide.')
  if (!['whatsapp', 'call', 'other'].includes(channel)) throw new Error('Le canal sélectionné est invalide.')
  if (!['low', 'normal', 'high'].includes(priority)) throw new Error('La priorité sélectionnée est invalide.')
  if (leadId !== null && (!Number.isInteger(leadId) || !store.crmLeads.some((lead) => lead.id === leadId))) {
    throw new Error('Le client ou prospect sélectionné est introuvable.')
  }

  const timestamp = new Date().toISOString()
  const task = {
    id: store.nextCrmTaskId++,
    title,
    description,
    lead_id: leadId,
    due_at: dueAt.toISOString(),
    assigned_to: assignedTo,
    kind,
    channel,
    priority,
    status: 'pending',
    created_at: timestamp,
    updated_at: timestamp,
    completed_at: null,
  }
  store.crmTasks.push(task)
  await saveStore(store)
  return task
}

export async function updateCrmTaskStatus(id, status) {
  const store = await getStore()
  if (!['pending', 'done', 'cancelled'].includes(status)) {
    throw new Error('Le statut sélectionné est invalide.')
  }
  const task = store.crmTasks.find((item) => item.id === Number(id))
  if (!task) return null

  task.status = status
  task.updated_at = new Date().toISOString()
  task.completed_at = status === 'done' ? task.updated_at : null
  await saveStore(store)
  return task
}

export async function getLeadStats() {
  const store = await getStore()
  const leads = store.crmLeads
  const nowMs = Date.now()
  const dayMs = 86400000

  let ouverts = 0
  let gagne = 0
  let perdu = 0
  let nouveaux = 0
  let commandes_en_attente = 0
  let chiffre_affaires = 0
  let pipeline = 0
  let pondere = 0
  let alerte = 0

  let gagne90 = 0
  let clos90 = 0
  let totalSignatureDays = 0
  let signatureCount = 0

  for (const lead of leads) {
    const isClosed = lead.statut === 'gagne' || lead.statut === 'perdu'
    const amount = Number(lead.montant_potentiel) || 0
    const prob = Number(lead.probabilite ?? 0)

    if (!isClosed) {
      ouverts++
      pipeline += amount
      pondere += (amount * prob) / 100
      const lastTouch = new Date(lead.dernier_contact || lead.date_creation).getTime()
      if (!Number.isNaN(lastTouch) && (nowMs - lastTouch) / dayMs >= 7) {
        alerte++
      }
    }
    if (lead.statut === 'gagne') {
      gagne++
      chiffre_affaires += amount
    }
    if (lead.statut === 'perdu') perdu++
    if (lead.statut === 'nouveau') nouveaux++
    if (lead.statut === 'commande_en_attente') commandes_en_attente++

    const closeTime = lead.date_cloture ? new Date(lead.date_cloture).getTime() : null
    const inLast90Days = closeTime === null || (!Number.isNaN(closeTime) && (nowMs - closeTime) / dayMs <= 90)
    if (inLast90Days) {
      if (lead.statut === 'gagne') {
        gagne90++
        clos90++
        if (closeTime !== null) {
          const createTime = new Date(lead.date_creation).getTime()
          if (!Number.isNaN(createTime)) {
            totalSignatureDays += Math.max(1, (closeTime - createTime) / dayMs)
            signatureCount++
          }
        }
      } else if (lead.statut === 'perdu') {
        clos90++
      }
    }
  }

  alerte += (store.crmTasks || []).filter((task) => {
    const dueAt = new Date(task.due_at).getTime()
    return task.status === 'pending' && Number.isFinite(dueAt) && dueAt < nowMs
  }).length

  return {
    total: leads.length,
    ouverts,
    gagne,
    perdu,
    nouveaux,
    commandes_en_attente,
    chiffre_affaires,
    pipeline,
    pondere,
    alerte,
    taux_conversion: clos90 ? (gagne90 * 100) / clos90 : 0,
    gagnes_90_jours: gagne90,
    fermes_90_jours: clos90,
    jours_signature: signatureCount ? Math.round(totalSignatureDays / signatureCount) : 0
  }
}

export async function addInteraction(leadId, interactionData) {
  const store = await getStore()
  const now = new Date().toISOString()
  const id = store.nextInteractionId++
  store.interactions.push({
    id,
    lead_id: Number(leadId),
    type: interactionData.type,
    contenu: interactionData.contenu || '',
    date_interaction: interactionData.date_interaction || now
  })
  const lead = store.crmLeads.find((item) => item.id === Number(leadId))
  if (lead) {
    lead.dernier_contact = now
    lead.date_maj = now
  }
  return id
}

export async function getInteractions(leadId) {
  const store = await getStore()
  return store.interactions
    .filter((item) => item.lead_id === Number(leadId))
    .sort((a, b) => String(b.date_interaction).localeCompare(String(a.date_interaction)))
}

export async function addPayment(leadId, paymentData) {
  const store = await getStore()
  const id = store.nextPaymentId++
  store.payments.push({
    id,
    lead_id: Number(leadId),
    montant: Number(paymentData.montant) || 0,
    devise: paymentData.devise || 'FCFA',
    date_paiement: paymentData.date_paiement || new Date().toISOString(),
    type_paiement: paymentData.type_paiement || '',
    reference: paymentData.reference || ''
  })
  return id
}

export async function getPayments(leadId) {
  const store = await getStore()
  return store.payments
    .filter((item) => item.lead_id === Number(leadId))
    .sort((a, b) => String(b.date_paiement).localeCompare(String(a.date_paiement)))
}

export async function getWorkspaceCounts() {
  const store = await getStore()
  const nowMs = Date.now()
  const dayMs = 86400000
  const overdueTasks = store.crmLeads.filter((lead) => {
    if (lead.statut === 'gagne' || lead.statut === 'perdu') return false
    const lastTouch = new Date(lead.dernier_contact || lead.date_creation).getTime()
    return !Number.isNaN(lastTouch) && (nowMs - lastTouch) / dayMs >= 7
  }).length

  const teamUnreadByMember = {}
  for (const w of store.workers) {
    teamUnreadByMember[w.id] = computeTeamUnreadState(store.teamNotifications, w.id).totalUnread
  }
  const ownerWorker = store.workers.find((w) => w.space === 'proprietaire')

  const waitlistEval = evaluateRestockWaitlist(
    store.restockWaitlist || [],
    store.products || [],
    store.orders || [],
    store.crmLeads || []
  )

  return {
    inboxUnread: store.inboxItems.filter((item) => item.unread && !item.archived).length,
    teamUnread: (ownerWorker ? teamUnreadByMember[ownerWorker.id] : 0) || 0,
    teamUnreadByMember,
    messagesUnread: store.messageThreads.reduce((sum, t) => sum + (Number(t.unread_count) || 0), 0),
    emailsUnread: store.emails.filter((e) => e.folder === 'inbox' && e.unread).length,
    meetingsUpcoming: store.meetings.filter((m) => m.status !== 'annulé' && m.status !== 'terminé').length,
    notesCount: store.notes.length,
    whiteboardsCount: store.whiteboards.length,
    overdueTasks,
    leadCount: store.crmLeads.length,
    demoLeadsCount: store.crmLeads.filter((l) => l.demo === 1).length,
    isDemoWorkspace: Boolean(store.settings?.demoMode) || store.crmLeads.some((l) => l.demo === 1),
    productsCount: store.products.length,
    lowStockCount: store.products.filter((p) => (Number(p.stock) || 0) <= 3).length,
    restockReadyCount: waitlistEval.summary.readyToNotifyCount,
    restockWaitingCount: waitlistEval.summary.totalWaiting,
    ordersActive: store.orders.filter((o) => o.status !== 'livree' && o.status !== 'annulee').length,
    openTickets: store.supportTickets.filter((t) => t.status !== 'resolu').length,
  }
}

// --- Inbox ---
export async function getInboxItems() {
  const store = await getStore()
  return store.inboxItems
    .slice()
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
}

export async function updateInboxItem(id, updates) {
  const store = await getStore()
  if (id === 'all' && updates.markAllRead) {
    for (const item of store.inboxItems) {
      if (!item.archived) item.unread = false
    }
    return getInboxItems()
  }
  const item = store.inboxItems.find((entry) => entry.id === Number(id))
  if (!item) return null
  if (updates.unread !== undefined) item.unread = Boolean(updates.unread)
  if (updates.archived !== undefined) item.archived = Boolean(updates.archived)
  return item
}

// --- Messages ---
export async function getMessageThreads() {
  const store = await getStore()
  return store.messageThreads
    .slice()
    .sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))
}

export async function sendMessageToThread(threadId, { text, author = 'Maryline' }) {
  const store = await getStore()
  const thread = store.messageThreads.find((t) => t.id === Number(threadId))
  if (!thread) throw new Error('Conversation introuvable')
  const cleanText = String(text || '').trim()
  if (!cleanText) throw new Error('Le message ne peut pas être vide')
  const now = new Date().toISOString()
  const message = {
    id: store.nextMessageId++,
    sender: 'team',
    author,
    text: cleanText,
    time: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
    created_at: now,
  }
  thread.messages.push(message)
  thread.unread_count = 0
  thread.updated_at = now
  if (thread.lead_id) {
    const lead = store.crmLeads.find((l) => l.id === thread.lead_id)
    if (lead) {
      lead.dernier_contact = now
      lead.date_maj = now
    }
  }
  return thread
}

export async function markThreadRead(threadId) {
  const store = await getStore()
  const thread = store.messageThreads.find((t) => t.id === Number(threadId))
  if (!thread) return null
  thread.unread_count = 0
  return thread
}

export async function createMessageThread({ contact_name, lead_id = null, channel = 'whatsapp', context = '', initial_text = '' }) {
  const store = await getStore()
  const now = new Date().toISOString()
  const cleanName = String(contact_name || '').trim()
  if (!cleanName) throw new Error('Nom du contact requis')
  const thread = {
    id: store.nextThreadId++,
    lead_id: lead_id ? Number(lead_id) : null,
    contact_name: cleanName,
    context: String(context || '').trim() || 'Nouvelle conversation',
    channel,
    unread_count: 0,
    updated_at: now,
    messages: initial_text.trim()
      ? [{
          id: store.nextMessageId++,
          sender: 'team',
          author: 'Maryline',
          text: initial_text.trim(),
          time: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
          created_at: now,
        }]
      : [],
  }
  store.messageThreads.unshift(thread)
  return thread
}

// --- Emails ---
export async function getEmails() {
  const store = await getStore()
  return store.emails
    .slice()
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
}

export async function createOrSendEmail({ to_email, subject, body, lead_id = null, folder = 'sent', from_name = 'MARYLINE' }) {
  const store = await getStore()
  const cleanTo = String(to_email || '').trim()
  const cleanSubject = String(subject || '').trim()
  const cleanBody = String(body || '').trim()
  if (!cleanTo || !cleanSubject || !cleanBody) {
    throw new Error('Destinataire, objet et message sont requis')
  }
  const now = new Date().toISOString()
  const email = {
    id: store.nextEmailId++,
    folder,
    unread: false,
    starred: false,
    lead_id: lead_id ? Number(lead_id) : null,
    from_name,
    from_email: 'atelier@maryline.boutique',
    to_email: cleanTo,
    subject: cleanSubject,
    preview: cleanBody.replace(/\s+/g, ' ').slice(0, 96),
    date_label: folder === 'drafts' ? 'Brouillon' : "Aujourd'hui",
    created_at: now,
    messages: [
      {
        id: 1,
        author: from_name,
        email: 'atelier@maryline.boutique',
        date: folder === 'drafts' ? 'Brouillon' : "Aujourd'hui",
        body: cleanBody,
      },
    ],
  }
  store.emails.unshift(email)
  return email
}

export async function updateEmailItem(id, updates) {
  const store = await getStore()
  const email = store.emails.find((e) => e.id === Number(id))
  if (!email) return null
  if (updates.unread !== undefined) email.unread = Boolean(updates.unread)
  if (updates.starred !== undefined) email.starred = Boolean(updates.starred)
  if (updates.folder) email.folder = updates.folder
  if (updates.replyBody) {
    const cleanReply = String(updates.replyBody).trim()
    if (!cleanReply) throw new Error('Le message de réponse est vide')
    const now = new Date().toISOString()
    email.messages.push({
      id: email.messages.length + 1,
      author: 'MARYLINE',
      email: 'atelier@maryline.boutique',
      date: "Aujourd'hui",
      body: cleanReply,
    })
    email.preview = cleanReply.replace(/\s+/g, ' ').slice(0, 96)
    email.date_label = "Aujourd'hui"
    email.created_at = now
    email.unread = false
  }
  return email
}

// --- Meetings ---
export async function getMeetings() {
  const store = await getStore()
  return (store.meetings || [])
    .map((m) => {
      let type = m.type || 'À la boutique'
      let location = m.location || 'À la boutique'
      if (/showroom/i.test(type)) type = 'À la boutique'
      if (/showroom/i.test(location)) location = 'À la boutique'
      return { ...m, type, location }
    })
    .slice()
    .sort((a, b) => `${a.date} ${a.start_time}`.localeCompare(`${b.date} ${b.start_time}`))
}

export async function createMeeting(data) {
  const store = await getStore()
  const title = String(data.title || '').trim()
  if (!title) throw new Error('Titre du rendez-vous requis')
  const type = data.type || 'À la boutique'
  const defaultLocation =
    type === 'Groupe WhatsApp'
      ? 'Groupe WhatsApp équipe'
      : type === 'Google Meet'
      ? 'https://meet.google.com/new'
      : 'À la boutique'
  const location = String(data.location || '').trim() || defaultLocation
  const meeting = {
    id: store.nextMeetingId++,
    title,
    lead_id: data.lead_id ? Number(data.lead_id) : null,
    lead_name: String(data.lead_name || '').trim(),
    type,
    location: location.replace(/showroom/gi, 'À la boutique'),
    date: data.date || isoDaysOffset(0).slice(0, 10),
    start_time: data.start_time || '15:00',
    end_time: data.end_time || '15:45',
    owner: data.owner || 'MARYLINE',
    status: data.status || 'planifié',
    notes: String(data.notes || '').trim(),
  }
  store.meetings.push(meeting)
  await saveStore(store)
  return meeting
}

export async function updateMeeting(id, updates) {
  const store = await getStore()
  const meeting = store.meetings.find((m) => m.id === Number(id))
  if (!meeting) return null
  for (const key of ['title', 'lead_id', 'lead_name', 'type', 'location', 'date', 'start_time', 'end_time', 'owner', 'status', 'notes']) {
    if (updates[key] !== undefined) meeting[key] = updates[key]
  }
  await saveStore(store)
  return meeting
}

export async function deleteMeeting(id) {
  const store = await getStore()
  store.meetings = store.meetings.filter((m) => m.id !== Number(id))
  await saveStore(store)
}

// --- Notes ---
export async function getNotes() {
  const store = await getStore()
  return store.notes
    .slice()
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0)
      return String(b.updated_at).localeCompare(String(a.updated_at))
    })
}

export async function createNote(data) {
  const store = await getStore()
  const now = new Date().toISOString()
  const note = {
    id: store.nextNoteId++,
    title: String(data.title || '').trim() || 'Note sans titre',
    category: data.category || 'Vente',
    lead_id: data.lead_id ? Number(data.lead_id) : null,
    lead_name: String(data.lead_name || '').trim(),
    author: data.author || 'MARYLINE',
    pinned: Boolean(data.pinned),
    updated_at: now,
    content: String(data.content || ''),
  }
  store.notes.unshift(note)
  await saveStore(store)
  return note
}

export async function updateNote(id, updates) {
  const store = await getStore()
  const note = store.notes.find((n) => n.id === Number(id))
  if (!note) return null
  for (const key of ['title', 'category', 'lead_id', 'lead_name', 'pinned', 'content']) {
    if (updates[key] !== undefined) note[key] = updates[key]
  }
  note.updated_at = new Date().toISOString()
  await saveStore(store)
  return note
}

export async function deleteNote(id) {
  const store = await getStore()
  store.notes = store.notes.filter((n) => n.id !== Number(id))
  await saveStore(store)
}

// --- Whiteboards ---
export async function getWhiteboards() {
  const store = await getStore()
  return store.whiteboards
    .slice()
    .sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))
}

export async function createWhiteboard(data) {
  const store = await getStore()
  const now = new Date().toISOString()
  const board = {
    id: store.nextWhiteboardId++,
    title: String(data.title || '').trim() || 'Nouveau tableau',
    description: String(data.description || '').trim() || 'Espace de création et planification visuelle',
    updated_at: now,
    items: Array.isArray(data.items) ? data.items : [],
    paths: Array.isArray(data.paths) ? data.paths : [],
  }
  store.whiteboards.unshift(board)
  return board
}

export async function updateWhiteboard(id, updates) {
  const store = await getStore()
  const board = store.whiteboards.find((b) => b.id === Number(id))
  if (!board) return null
  if (updates.title !== undefined) board.title = String(updates.title).trim() || board.title
  if (updates.description !== undefined) board.description = String(updates.description)
  if (Array.isArray(updates.items)) board.items = updates.items
  if (Array.isArray(updates.paths)) board.paths = updates.paths
  board.updated_at = new Date().toISOString()
  return board
}

export async function deleteWhiteboard(id) {
  const store = await getStore()
  if (store.whiteboards.length <= 1) return
  store.whiteboards = store.whiteboards.filter((b) => b.id !== Number(id))
}

// --- Products Catalog ---
export async function getProducts({ includeCosts = true } = {}) {
  const store = await getStore()
  return store.products
    .slice()
    .sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))
    .map((p) => {
      if (includeCosts) return { ...p }
      const { cost_price, ...publicProduct } = p
      return publicProduct
    })
}

export async function createProduct(data, { allowCostEdit = true } = {}) {
  const store = await getStore()
  const name = String(data.name || '').trim()
  if (!name) throw new Error('Le nom du produit est requis')
  const price = Math.max(0, Number(data.price) || 0)
  const rawStock = Math.max(0, Number(data.stock) || 0)
  const costPrice = allowCostEdit && data.cost_price !== undefined && data.cost_price !== '' && data.cost_price !== null
    ? Math.max(0, Number(data.cost_price) || 0)
    : null
  const id = store.nextProductId++
  const rawVariants = String(data.variants || '').trim() || 'S, M, L'
  const photos = normalizeProductPhotos(data.photos, rawVariants)
  const variants = photos.length > 0 ? syncColorsToVariants(rawVariants, photos) : rawVariants
  const sizeStocks = normalizeProductSizeStocks(data.size_stocks, variants, rawStock)
  const stock = data.size_stocks && typeof data.size_stocks === 'object'
    ? Object.values(sizeStocks).reduce((sum, qty) => sum + (Number(qty) || 0), 0)
    : rawStock
  const product = {
    id,
    sku: String(data.sku || '').trim() || `ML-ART-${String(id).padStart(2, '0')}`,
    name,
    category: data.category || 'Chemises',
    price,
    cost_price: costPrice,
    stock,
    size_stocks: sizeStocks,
    variants,
    description: String(data.description || '').trim(),
    photos,
    active: data.active !== false,
    updated_at: new Date().toISOString(),
  }
  store.products.unshift(product)
  await saveStore(store)
  if (!allowCostEdit) {
    const { cost_price, ...publicProduct } = product
    return publicProduct
  }
  return product
}

export async function updateProduct(id, updates, { allowCostEdit = true } = {}) {
  const store = await getStore()
  const product = store.products.find((p) => p.id === Number(id))
  if (!product) return null
  if (updates.name !== undefined) product.name = String(updates.name).trim() || product.name
  if (updates.sku !== undefined) product.sku = String(updates.sku).trim() || product.sku
  if (updates.category !== undefined) product.category = updates.category
  if (updates.price !== undefined) product.price = Math.max(0, Number(updates.price) || 0)
  if (allowCostEdit && updates.cost_price !== undefined) {
    product.cost_price = updates.cost_price === '' || updates.cost_price === null
      ? null
      : Math.max(0, Number(updates.cost_price) || 0)
  }
  if (updates.variants !== undefined) product.variants = String(updates.variants)
  if (updates.photos !== undefined) {
    product.photos = normalizeProductPhotos(updates.photos, product.variants)
    if (product.photos.length > 0 && updates.syncColors !== false) {
      product.variants = syncColorsToVariants(product.variants, product.photos)
    }
  }
  if (updates.size_stocks && typeof updates.size_stocks === 'object') {
    const normalizedSizes = normalizeProductSizeStocks(updates.size_stocks, product.variants, updates.stock ?? product.stock)
    product.size_stocks = normalizedSizes
    product.stock = Object.values(normalizedSizes).reduce((sum, qty) => sum + (Number(qty) || 0), 0)
  } else if (updates.stock !== undefined) {
    const nextTotal = Math.max(0, Number(updates.stock) || 0)
    const currentSizes = normalizeProductSizeStocks(product.size_stocks, product.variants, product.stock)
    const sizeKeys = Object.keys(currentSizes)
    let currentSum = sizeKeys.reduce((sum, k) => sum + (Number(currentSizes[k]) || 0), 0)
    if (sizeKeys.length > 0 && currentSum !== nextTotal) {
      while (currentSum < nextTotal) {
        const minKey = sizeKeys.reduce((best, k) => (currentSizes[k] < currentSizes[best] ? k : best), sizeKeys[0])
        currentSizes[minKey] += 1
        currentSum += 1
      }
      while (currentSum > nextTotal) {
        const maxKey = sizeKeys.reduce((best, k) => (currentSizes[k] > currentSizes[best] ? k : best), sizeKeys[0])
        if (currentSizes[maxKey] <= 0) break
        currentSizes[maxKey] -= 1
        currentSum -= 1
      }
    }
    product.size_stocks = currentSizes
    product.stock = nextTotal
  } else if (updates.variants !== undefined) {
    product.size_stocks = normalizeProductSizeStocks(product.size_stocks, product.variants, product.stock)
  }
  if (updates.description !== undefined) product.description = String(updates.description)
  if (updates.active !== undefined) product.active = Boolean(updates.active)
  product.updated_at = new Date().toISOString()
  await saveStore(store)
  if (!allowCostEdit) {
    const { cost_price, ...publicProduct } = product
    return publicProduct
  }
  return product
}

export async function deleteProduct(id) {
  const store = await getStore()
  store.products = store.products.filter((p) => p.id !== Number(id))
  await saveStore(store)
}

// --- Boutique Orders ---
export async function getOrders() {
  const store = await getStore()
  return store.orders
    .slice()
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
}

export async function createOrder(data, { allowBelowCost = false, canSeeExactMargins = false } = {}) {
  const store = await getStore()
  const customerName = String(data.customer_name || '').trim()
  if (!customerName) throw new Error('Le nom de la cliente est requis')
  const rawItems = Array.isArray(data.items) ? data.items : []
  if (rawItems.length === 0) throw new Error('Ajoutez au moins un article à la commande')

  const status = data.status || 'en_preparation'
  const shouldDeductPhysicalNow = status === 'expediee' || status === 'livree'

  const items = rawItems.map((item) => {
    const catalogProduct = item.product_id ? store.products.find((p) => p.id === Number(item.product_id)) : null
    const qty = Math.max(1, Number(item.qty) || 1)
    const unitPrice = item.unit_price !== undefined ? Math.max(0, Number(item.unit_price) || 0) : (catalogProduct?.price || 0)
    return {
      product_id: catalogProduct ? catalogProduct.id : null,
      product_name: catalogProduct ? catalogProduct.name : String(item.product_name || 'Article boutique'),
      variant: String(item.variant || '').trim() || 'Standard',
      qty,
      unit_price: unitPrice,
      catalog_price: catalogProduct ? Math.max(0, Number(catalogProduct.price) || 0) : unitPrice,
    }
  })

  const guardrail = evaluateOrderDiscountGuardrail(items, store.products, { canSeeExactMargins })
  if (guardrail.belowCost && !allowBelowCost) {
    throw new Error(guardrail.message || 'Remise bloquée : le prix descend sous le seuil de rentabilité.')
  }

  if (shouldDeductPhysicalNow) {
    for (const item of items) {
      if (!item.product_id) continue
      const catalogProduct = store.products.find((p) => p.id === Number(item.product_id))
      if (catalogProduct) {
        catalogProduct.stock = Math.max(0, (Number(catalogProduct.stock) || 0) - item.qty)
        catalogProduct.updated_at = new Date().toISOString()
      }
    }
  }

  const total = items.reduce((sum, it) => sum + it.qty * it.unit_price, 0)
  const id = store.nextOrderId++
  const now = new Date().toISOString()
  const rawPaymentStatus = ['paid', 'partial', 'cod'].includes(data.payment_status)
    ? data.payment_status
    : (status === 'livree' ? 'paid' : 'cod')
  const paymentMethod = normalizePaymentMethod(data.payment_method)
  const amountPaid =
    rawPaymentStatus === 'paid' || status === 'livree'
      ? total
      : rawPaymentStatus === 'partial'
        ? Math.min(total, Math.max(0, Number(data.amount_paid) || 0))
        : 0
  const deliveryMethod = String(data.delivery_method || '').trim() || 'Showroom Ouaga 2000, Ouagadougou'
  const deliveryZone = String(data.delivery_zone || '').trim() || inferOrderDeliveryZone({ delivery_method: deliveryMethod })
  const courierName = String(data.courier_name || '').trim() || inferOrderCourier({ delivery_method: deliveryMethod })

  const order = {
    id,
    order_number: `CMD-2026-${100 + id}`,
    lead_id: data.lead_id ? Number(data.lead_id) : null,
    customer_name: customerName,
    customer_phone: String(data.customer_phone || '').trim(),
    channel: data.channel || 'whatsapp',
    delivery_method: deliveryMethod,
    delivery_zone: deliveryZone,
    courier_name: courierName,
    tracking_ref: String(data.tracking_ref || '').trim(),
    payment_status: status === 'livree' ? 'paid' : rawPaymentStatus,
    payment_method: paymentMethod,
    amount_paid: amountPaid,
    collected_at: rawPaymentStatus === 'paid' || status === 'livree' ? now : null,
    delivered_at: status === 'livree' ? now : null,
    collected_by: rawPaymentStatus === 'paid' || status === 'livree' ? String(data.collected_by || '').trim() : '',
    status,
    stockDeducted: shouldDeductPhysicalNow,
    discount_cfa: guardrail.discountCfa || 0,
    discount_reason: String(data.discount_reason || '').trim(),
    expected_date: data.expected_date || isoDaysOffset(2).slice(0, 10),
    created_at: now,
    notes: String(data.notes || '').trim(),
    items,
    total,
  }
  store.orders.unshift(order)
  await saveStore(store)
  return order
}

export async function updateOrder(id, updates = {}) {
  const store = await getStore()
  const order = store.orders.find((o) => o.id === Number(id))
  if (!order) return null

  const now = new Date().toISOString()
  const isDeliverAndCollect = updates.action === 'deliver_and_collect'
  const nextStatus = isDeliverAndCollect ? 'livree' : updates.status

  if (nextStatus !== undefined) {
    const movesToShipped = nextStatus === 'expediee' || nextStatus === 'livree'
    const movesToCancelled = nextStatus === 'annulee'

    if (movesToShipped && !order.stockDeducted) {
      for (const item of Array.isArray(order.items) ? order.items : []) {
        if (!item.product_id) continue
        const prod = store.products.find((p) => p.id === Number(item.product_id))
        if (prod) {
          prod.stock = Math.max(0, (Number(prod.stock) || 0) - (Number(item.qty) || 1))
          prod.updated_at = now
        }
      }
      order.stockDeducted = true
    } else if (movesToCancelled && order.stockDeducted) {
      for (const item of Array.isArray(order.items) ? order.items : []) {
        if (!item.product_id) continue
        const prod = store.products.find((p) => p.id === Number(item.product_id))
        if (prod) {
          prod.stock = Math.max(0, (Number(prod.stock) || 0) + (Number(item.qty) || 1))
          prod.updated_at = now
        }
      }
      order.stockDeducted = false
    }
  }

  for (const key of ['delivery_method', 'delivery_zone', 'courier_name', 'tracking_ref', 'expected_date', 'notes', 'customer_phone']) {
    if (updates[key] !== undefined) order[key] = updates[key]
  }
  if (nextStatus !== undefined) {
    order.status = nextStatus
    if (nextStatus === 'livree' && !order.delivered_at) {
      order.delivered_at = now
    }
  }

  if (isDeliverAndCollect) {
    const method = normalizePaymentMethod(updates.payment_method || order.payment_method)
    order.payment_status = 'paid'
    order.payment_method = method
    order.amount_paid = Math.max(0, Number(order.total) || 0)
    order.collected_at = now
    order.delivered_at = now
    if (updates.collected_by) order.collected_by = String(updates.collected_by).trim()
  } else {
    if (updates.payment_method !== undefined) {
      order.payment_method = normalizePaymentMethod(updates.payment_method)
    }
    if (updates.payment_status !== undefined && ['cod', 'partial', 'paid'].includes(updates.payment_status)) {
      order.payment_status = updates.payment_status
      if (updates.payment_status === 'paid') {
        order.amount_paid = Math.max(0, Number(order.total) || 0)
        order.collected_at = order.collected_at || now
        if (updates.collected_by) order.collected_by = String(updates.collected_by).trim()
      } else if (updates.payment_status === 'cod') {
        order.amount_paid = 0
        order.collected_at = null
      }
    }
    if (updates.amount_paid !== undefined && order.payment_status !== 'paid') {
      order.amount_paid = Math.min(Math.max(0, Number(order.total) || 0), Math.max(0, Number(updates.amount_paid) || 0))
    }
    if (nextStatus === 'livree' && order.payment_status !== 'paid') {
      order.payment_status = 'paid'
      order.amount_paid = Math.max(0, Number(order.total) || 0)
      order.collected_at = order.collected_at || now
      if (updates.collected_by) order.collected_by = String(updates.collected_by).trim()
    }
  }

  await saveStore(store)
  return order
}

export async function deleteOrder(id) {
  const store = await getStore()
  store.orders = store.orders.filter((o) => o.id !== Number(id))
  await saveStore(store)
}

// --- Settings, Integrations & Support ---
export async function getSettings() {
  return { ...(await getStore()).settings }
}

export async function updateSettings(updates) {
  const store = await getStore()
  for (const key of ['boutique_name', 'boutique_subtitle', 'currency', 'default_owner', 'email_signature']) {
    if (updates[key] !== undefined) store.settings[key] = String(updates[key]).trim() || store.settings[key]
  }
  for (const optionalKey of ['business_phone', 'business_hours']) {
    if (updates[optionalKey] !== undefined) {
      store.settings[optionalKey] = String(updates[optionalKey]).trim()
    }
  }
  if (updates.followup_alert_days !== undefined) {
    store.settings.followup_alert_days = Math.max(1, Math.min(60, Number(updates.followup_alert_days) || 7))
  }
  if (updates.whatsapp_autoreply !== undefined) store.settings.whatsapp_autoreply = Boolean(updates.whatsapp_autoreply)
  if (updates.inbox_sound !== undefined) store.settings.inbox_sound = Boolean(updates.inbox_sound)
  await saveStore(store)
  return { ...store.settings }
}

export async function getIntegrations() {
  return (await getStore()).integrations.map((item) => ({ ...item }))
}

export async function updateIntegration(id, updates) {
  const store = await getStore()
  const item = store.integrations.find((i) => i.id === id)
  if (!item) return null
  if (updates.connected !== undefined) item.connected = Boolean(updates.connected)
  item.last_sync = new Date().toISOString()
  return { ...item }
}

export async function triggerIntegrationSync(id) {
  const store = await getStore()
  const item = store.integrations.find((i) => i.id === id)
  if (!item) return null
  item.connected = true
  item.events_count = (Number(item.events_count) || 0) + 1
  item.last_sync = new Date().toISOString()
  return { ...item }
}

export async function getSupportTickets() {
  return (await getStore()).supportTickets
    .slice()
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
}

export async function getSupportWhatsAppNumber() {
  const store = await getStore()
  return normalizeSupportWhatsAppNumber(store.supportWhatsappNumber || '')
}

export async function updateSupportWhatsAppNumber(value) {
  const store = await getStore()
  store.supportWhatsappNumber = normalizeSupportWhatsAppNumber(value || '')
  await saveStore(store)
  return store.supportWhatsappNumber
}

export async function createSupportTicket(data) {
  const store = await getStore()
  const subject = String(data.subject || '').trim()
  if (!subject) throw new Error('Le sujet du ticket est requis')
  const ticket = {
    id: store.nextTicketId++,
    subject,
    category: data.category || 'Boutique',
    priority: data.priority || 'normale',
    status: 'ouvert',
    author: String(data.author || 'MARYLINE').trim() || 'MARYLINE',
    created_at: new Date().toISOString(),
    description: String(data.description || '').trim(),
  }
  store.supportTickets.unshift(ticket)
  await saveStore(store)
  return ticket
}

export async function updateSupportTicket(id, updates) {
  const store = await getStore()
  const ticket = store.supportTickets.find((t) => t.id === Number(id))
  if (!ticket) return null
  if (updates.status !== undefined) ticket.status = updates.status
  if (updates.priority !== undefined) ticket.priority = updates.priority
  await saveStore(store)
  return ticket
}

// --- Workers / Team Directory ---
const WORKER_GRADIENTS = [
  'linear-gradient(135deg, #EEF2FF 0%, #E0E7FF 100%)',
  'linear-gradient(135deg, #DCFCE7 0%, #BBF7D0 100%)',
  'linear-gradient(135deg, #FCE7F3 0%, #FBCFE8 100%)',
  'linear-gradient(135deg, #FEF3C7 0%, #FDE68A 100%)',
  'linear-gradient(135deg, #E0F2FE 0%, #BAE6FD 100%)',
]

export async function getWorkers() {
  const store = await getStore()
  return store.workers.map((worker) => sanitizeWorkerPublic(worker))
}

export async function getLoginProfiles() {
  const store = await getStore()
  return store.workers
    .filter((w) => w.active !== false)
    .map((worker) => toLoginProfileSummary(worker))
}

export async function getWorkerPublicById(id) {
  const store = await getStore()
  const cleanId = String(id || '').trim().toLowerCase()
  if (!cleanId) return null
  const worker = store.workers.find((w) => w.id === cleanId)
  return worker ? sanitizeWorkerPublic(worker) : null
}

export async function getWorkspaceAuthStatus() {
  const store = await getStore()
  const initialized = Boolean(store.settings?.initialized && store.workers.length > 0)
  return {
    initialized,
    boutiqueName: store.settings?.boutique_name || '',
    boutiqueSubtitle: store.settings?.boutique_subtitle || '',
  }
}

export async function setupOwnerWorkspace(data = {}, { replaceDemo = false } = {}) {
  const currentStore = await getStore()
  if (currentStore.settings?.setupCompleted) {
    throw new Error('La configuration propriétaire a déjà été effectuée. Connectez-vous avec votre prénom et votre PIN.')
  }
  if (currentStore.settings?.initialized && currentStore.workers.length > 0 && !replaceDemo) {
    throw new Error('Cet espace entreprise est déjà configuré. Connectez-vous avec votre prénom et code PIN.')
  }

  const boutiqueName = String(data.boutiqueName || '').trim()
  const boutiqueSubtitle = String(data.boutiqueSubtitle || '').trim() || DEFAULT_BOUTIQUE_SUBTITLE
  const firstName = String(data.firstName || '').trim()
  const lastName = String(data.lastName || '').trim()
  const role = String(data.role || '').trim() || 'Propriétaire & Gérant(e)'
  const cleanPin = normalizePin(data.pin)

  if (!boutiqueName) {
    throw new Error('Veuillez saisir le nom de votre entreprise ou boutique.')
  }
  if (!firstName) {
    throw new Error('Veuillez saisir votre prénom.')
  }
  if (!isValidPin(cleanPin, { exactFour: true })) {
    throw new Error('Votre code PIN personnel doit contenir exactement 4 chiffres.')
  }

  if (replaceDemo && data.confirmReplaceDemo !== true) {
    throw new Error('Confirmez le remplacement des données de démonstration avant de continuer.')
  }

  const store = replaceDemo ? createBlankStore() : currentStore
  store[STORE_REVISION] = currentStore[STORE_REVISION]
  const slugBase = normalizeFirstNameKey(firstName).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'owner'
  const fullName = `${firstName}${lastName ? ` ${lastName}` : ''}`.trim()
  const domainSlug = normalizeFirstNameKey(boutiqueName).replace(/[^a-z0-9]+/g, '') || 'entreprise'

  const ownerPhone = String(data.phone || '').trim()
  store.settings = {
    ...store.settings,
    initialized: true,
    demoMode: false,
    setupCompleted: true,
    boutique_name: boutiqueName,
    boutique_subtitle: boutiqueSubtitle,
    business_phone: String(data.businessPhone || ownerPhone || store.settings?.business_phone || '').trim(),
    default_owner: firstName,
    email_signature: `${boutiqueName} · ${boutiqueSubtitle}`,
  }

  const owner = {
    id: slugBase,
    firstName,
    lastName,
    name: fullName,
    shortName: firstName,
    role,
    space: 'proprietaire',
    spaceLabel: 'Espace Propriétaire',
    title: `Direction · ${boutiqueName}`,
    email: `${slugBase}@${domainSlug}.local`,
    phone: ownerPhone,
    location: boutiqueSubtitle,
    workHours: '09:00 – 19:00',
    monthlyTargetCfa: 0,
    bio: `${role} de ${boutiqueName}.`,
    specialties: ['Direction générale', 'Gestion équipe'],
    assignedLeadNames: [],
    permissions: [...ALL_OWNER_PERMISSIONS],
    avatarColor: '#4F46E5',
    gradient: WORKER_GRADIENTS[0],
    badge: 'Propriétaire & Direction',
    pin: cleanPin,
    active: true,
  }

  const createdWorkers = [owner]
  let nextWorkerSeq = 2

  const initialAgents = Array.isArray(data.initialAgents) ? data.initialAgents : []
  for (const rawAgent of initialAgents) {
    const agentFirstName = String(rawAgent?.firstName || '').trim()
    if (!agentFirstName) continue
    const agentPhone = String(rawAgent?.phone || '').trim()
    const agentRole = String(rawAgent?.role || '').trim() || 'Conseillère Vente'
    const rawAgentPin = normalizePin(rawAgent?.pin || '1234')
    const agentPin = isValidPin(rawAgentPin, { exactFour: true }) ? rawAgentPin : '1234'
    const agentSlugBase = agentFirstName
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || `agent-${nextWorkerSeq}`
    let agentId = agentSlugBase
    let suffix = 2
    while (createdWorkers.some((w) => w.id === agentId)) {
      agentId = `${agentSlugBase}-${suffix++}`
    }
    createdWorkers.push({
      id: agentId,
      firstName: agentFirstName,
      lastName: '',
      name: agentFirstName,
      shortName: agentFirstName,
      role: agentRole,
      space: 'commercial',
      spaceLabel: 'Espace Commercial',
      title: 'Suivi commercial & relation client',
      email: `${agentId}@${domainSlug}.local`,
      phone: agentPhone,
      location: boutiqueSubtitle,
      workHours: '09:00 – 18:30',
      monthlyTargetCfa: 700000,
      bio: `Collaborateur commercial rattaché à ${boutiqueName}.`,
      specialties: ['Suivi clients', 'Relances WhatsApp'],
      assignedLeadNames: [],
      permissions: normalizeMemberPermissions(undefined, 'commercial'),
      avatarColor: '#059669',
      gradient: WORKER_GRADIENTS[(nextWorkerSeq - 1) % WORKER_GRADIENTS.length],
      badge: 'Agent Commercial',
      pin: agentPin,
      active: true,
    })
    nextWorkerSeq += 1
  }

  store.workers = createdWorkers
  store.nextWorkerId = nextWorkerSeq
  await saveStore(store)
  globalThis.__marylinCrmStore = store
  return sanitizeWorkerPublic(owner)
}

export async function loadDemoWorkspace() {
  const currentStore = await getStore()
  if (currentStore.settings?.setupCompleted) {
    throw new Error('L’espace propriétaire est déjà configuré. Les données de démonstration ne peuvent plus le remplacer.')
  }
  const demoStore = createInitialStore()
  demoStore.settings.demoMode = true
  demoStore.settings.setupCompleted = false
  demoStore[STORE_REVISION] = currentStore[STORE_REVISION]
  globalThis.__marylinCrmStore = demoStore
  await saveStore(demoStore)
  const owner = demoStore.workers.find((w) => w.space === 'proprietaire') || demoStore.workers[0]
  return sanitizeWorkerPublic(owner)
}

export async function clearDemoActivityKeepCatalog() {
  const store = await getStore()
  const owner = store.workers.find((w) => w.space === 'proprietaire') || createInitialStore().workers[0]
  store.crmLeads = []
  store.nextLeadId = 1
  store.interactions = []
  store.nextInteractionId = 1
  store.payments = []
  store.nextPaymentId = 1
  store.inboxItems = []
  store.nextInboxId = 1
  store.messageThreads = []
  store.nextMessageId = 1
  store.emails = []
  store.nextEmailId = 1
  store.meetings = []
  store.nextMeetingId = 1
  store.notes = []
  store.nextNoteId = 1
  store.whiteboards = []
  store.nextWhiteboardId = 1
  store.orders = []
  store.nextOrderId = 1
  store.supportTickets = []
  store.nextTicketId = 1
  store.mentorThreads = {}
  store.teamMessages = []
  store.nextTeamMessageId = 1
  store.teamNotifications = []
  store.nextTeamNotificationId = 1
  store.organicPosts = []
  store.nextOrganicPostId = 1
  store.organicTestimonials = []
  store.nextOrganicTestimonialId = 1
  store.organicAdBenchmark = { metaSpendCfa: 0, metaAvgCpaCfa: 12500 }
  store.settings = {
    ...store.settings,
    initialized: true,
    demoMode: false,
    boutique_name: store.settings?.boutique_name || 'MARYLINE',
    boutique_subtitle: store.settings?.boutique_subtitle || DEFAULT_BOUTIQUE_SUBTITLE,
    default_owner: store.settings?.default_owner || owner.firstName || 'MARYLINE',
  }
  await saveStore(store)
  return {
    ok: true,
    productsCount: Array.isArray(store.products) ? store.products.length : 0,
    workersCount: Array.isArray(store.workers) ? store.workers.length : 0,
  }
}

export async function resetWorkspaceToBlank() {
  return clearDemoActivityKeepCatalog()
}

export async function verifyWorkerCredentials({ firstName = '', memberId = '', pin = '' } = {}) {
  const store = await getStore()
  const cleanPin = normalizePin(pin)
  if (!isValidPin(cleanPin)) {
    return { ok: false, error: 'Code PIN à 4 chiffres invalide.' }
  }

  const activeWorkers = store.workers.filter((w) => w.active !== false)
  let matched = null

  if (String(firstName || '').trim()) {
    const key = normalizeFirstNameKey(firstName)
    matched = activeWorkers.find((w) => {
      const candidateKeys = [
        normalizeFirstNameKey(w.firstName),
        normalizeFirstNameKey(w.shortName),
        normalizeFirstNameKey(w.name),
      ].filter(Boolean)
      return candidateKeys.includes(key) && String(w.pin) === cleanPin
    })
  } else if (String(memberId || '').trim()) {
    const cleanId = String(memberId).trim().toLowerCase()
    matched = activeWorkers.find((w) => w.id === cleanId && String(w.pin) === cleanPin)
  }

  if (!matched) {
    return { ok: false, error: 'Prénom ou code PIN à 4 chiffres incorrect.' }
  }

  return { ok: true, member: sanitizeWorkerPublic(matched) }
}

export async function verifyWorkerPin(memberId, rawPin) {
  return verifyWorkerCredentials({ memberId, pin: rawPin })
}

export async function createWorker(data) {
  const store = await getStore()
  const firstName = String(data.firstName || '').trim()
  const lastName = String(data.lastName || '').trim()
  const fullName = String(data.name || `${firstName} ${lastName}`.trim()).trim()
  if (!firstName && !fullName) {
    throw new Error('Le prénom du collaborateur est requis')
  }

  const rawPin = data.pin !== undefined && data.pin !== null && String(data.pin).trim() !== ''
    ? normalizePin(data.pin)
    : '1234'
  if (!isValidPin(rawPin, { exactFour: true })) {
    throw new Error('Le code PIN personnel doit contenir exactement 4 chiffres.')
  }

  const resolvedFirstName = firstName || fullName.split(/\s+/)[0]
  const resolvedLastName = lastName || fullName.split(/\s+/).slice(1).join(' ')
  const slugBase = resolvedFirstName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || `agent-${store.nextWorkerId}`
  let id = slugBase
  let suffix = 2
  while (store.workers.some((w) => w.id === id)) {
    id = `${slugBase}-${suffix++}`
  }

  const space = data.space === 'proprietaire' ? 'proprietaire' : 'commercial'
  const permissions = normalizeMemberPermissions(data.permissions, space)
  const specialties = Array.isArray(data.specialties)
    ? data.specialties.map((s) => String(s).trim()).filter(Boolean)
    : String(data.specialties || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
  const brandSlug = normalizeFirstNameKey(store.settings?.boutique_name || 'boutique').replace(/[^a-z0-9]+/g, '') || 'boutique'

  const worker = {
    id,
    firstName: resolvedFirstName,
    lastName: resolvedLastName,
    name: fullName || `${resolvedFirstName} ${resolvedLastName}`.trim(),
    shortName: resolvedFirstName,
    role: String(data.role || '').trim() || (space === 'proprietaire' ? 'Propriétaire' : 'Agent commercial'),
    space,
    spaceLabel: space === 'proprietaire' ? 'Espace Propriétaire' : 'Espace Commercial',
    title: String(data.title || '').trim() || 'Suivi commercial & relation client',
    email: String(data.email || '').trim() || `${slugBase}@${brandSlug}.local`,
    phone: String(data.phone || '').trim() || '',
    location: String(data.location || '').trim() || (store.settings?.boutique_subtitle || 'Showroom'),
    workHours: String(data.workHours || '').trim() || '09:00 – 18:30',
    monthlyTargetCfa: Math.max(0, Number(data.monthlyTargetCfa) || 700000),
    bio: String(data.bio || '').trim() || `Collaborateur commercial rattaché à ${store.settings?.boutique_name || 'l’entreprise'}.`,
    specialties: specialties.length > 0 ? specialties : ['Suivi clients', 'Relances WhatsApp'],
    assignedLeadNames: [],
    permissions,
    avatarColor: space === 'proprietaire' ? '#4F46E5' : '#059669',
    gradient: WORKER_GRADIENTS[(store.nextWorkerId++) % WORKER_GRADIENTS.length],
    badge: space === 'proprietaire' ? 'Propriétaire & Direction' : 'Agent Commercial',
    pin: rawPin,
    active: true,
  }

  store.workers.push(worker)
  await saveStore(store)
  return sanitizeWorkerPublic(worker)
}

export async function updateWorker(id, updates) {
  const store = await getStore()
  const worker = store.workers.find((w) => w.id === String(id))
  if (!worker) return null

  if (updates.pin !== undefined && String(updates.pin).trim() !== '') {
    const cleanPin = normalizePin(updates.pin)
    if (!isValidPin(cleanPin, { exactFour: true })) {
      throw new Error('Le code PIN personnel doit contenir exactement 4 chiffres.')
    }
    worker.pin = cleanPin
  }

  if (updates.firstName !== undefined) {
    const clean = String(updates.firstName).trim()
    if (clean) {
      worker.firstName = clean
      worker.shortName = clean
    }
  }
  if (updates.lastName !== undefined) {
    worker.lastName = String(updates.lastName).trim()
  }
  if (updates.firstName !== undefined || updates.lastName !== undefined) {
    worker.name = `${worker.firstName} ${worker.lastName}`.trim()
  } else if (updates.name !== undefined && String(updates.name).trim()) {
    worker.name = String(updates.name).trim()
  }
  if (updates.role !== undefined && String(updates.role).trim()) worker.role = String(updates.role).trim()
  if (updates.space !== undefined) {
    worker.space = updates.space === 'proprietaire' ? 'proprietaire' : 'commercial'
    worker.spaceLabel = worker.space === 'proprietaire' ? 'Espace Propriétaire' : 'Espace Commercial'
    worker.badge = worker.space === 'proprietaire' ? 'Propriétaire & Direction' : 'Agent Commercial'
  }
  if (updates.permissions !== undefined || updates.space !== undefined) {
    worker.permissions = normalizeMemberPermissions(
      updates.permissions !== undefined ? updates.permissions : worker.permissions,
      worker.space
    )
  }
  if (updates.title !== undefined) worker.title = String(updates.title).trim() || worker.title
  if (updates.email !== undefined) worker.email = String(updates.email).trim() || worker.email
  if (updates.phone !== undefined) worker.phone = String(updates.phone).trim() || worker.phone
  if (updates.location !== undefined) worker.location = String(updates.location).trim() || worker.location
  if (updates.workHours !== undefined) worker.workHours = String(updates.workHours).trim() || worker.workHours
  if (updates.monthlyTargetCfa !== undefined) {
    worker.monthlyTargetCfa = Math.max(0, Number(updates.monthlyTargetCfa) || 0)
  }
  if (updates.bio !== undefined) worker.bio = String(updates.bio).trim()
  if (updates.specialties !== undefined) {
    worker.specialties = Array.isArray(updates.specialties)
      ? updates.specialties.map((s) => String(s).trim()).filter(Boolean)
      : String(updates.specialties || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
  }

  await saveStore(store)
  return sanitizeWorkerPublic(worker)
}

export async function deleteWorker(id) {
  const store = await getStore()
  const target = store.workers.find((w) => w.id === String(id))
  if (!target) return false
  if (target.space === 'proprietaire') {
    throw new Error('Le compte propriétaire principal ne peut pas être supprimé.')
  }
  store.workers = store.workers.filter((w) => w.id !== String(id))
  await saveStore(store)
  return true
}

// --- Isolated Private AI Mentor Threads (per memberId) ---
export async function getMentorThread(memberId) {
  const store = await getStore()
  const cleanId = String(memberId || '').trim().toLowerCase()
  if (!cleanId) return []
  const list = store.mentorThreads[cleanId]
  return Array.isArray(list)
    ? list.map((m) => ({
        ...m,
        actions: Array.isArray(m.actions) ? m.actions.map((a) => ({ ...a })) : [],
      }))
    : []
}

export async function appendMentorMessages(memberId, newMessages = []) {
  const store = await getStore()
  const cleanId = String(memberId || '').trim().toLowerCase()
  if (!cleanId) return []
  if (!Array.isArray(store.mentorThreads[cleanId])) {
    store.mentorThreads[cleanId] = []
  }
  const existing = store.mentorThreads[cleanId]
  for (const msg of newMessages) {
    if (!msg || !msg.text) continue
    existing.push({
      id: msg.id || `${msg.role || 'msg'}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role: msg.role === 'assistant' ? 'assistant' : 'user',
      text: String(msg.text),
      model: msg.model || null,
      actions: Array.isArray(msg.actions) ? msg.actions.map((a) => ({ ...a })) : [],
      createdAt: msg.createdAt || new Date().toISOString(),
    })
  }
  if (existing.length > 80) {
    store.mentorThreads[cleanId] = existing.slice(-80)
  }
  await saveStore(store)
  return store.mentorThreads[cleanId].map((m) => ({
    ...m,
    actions: Array.isArray(m.actions) ? m.actions.map((a) => ({ ...a })) : [],
  }))
}

export async function updateMentorMessageActions(memberId, messageId, nextActions = []) {
  const store = await getStore()
  const cleanId = String(memberId || '').trim().toLowerCase()
  if (!cleanId || !Array.isArray(store.mentorThreads[cleanId])) return null
  const msg = store.mentorThreads[cleanId].find((item) => item.id === messageId)
  if (!msg) return null
  msg.actions = Array.isArray(nextActions) ? nextActions.map((a) => ({ ...a })) : []
  await saveStore(store)
  return {
    ...msg,
    actions: msg.actions.map((a) => ({ ...a })),
  }
}

export async function clearMentorThread(memberId) {
  const store = await getStore()
  const cleanId = String(memberId || '').trim().toLowerCase()
  if (!cleanId) return
  store.mentorThreads[cleanId] = []
  await saveStore(store)
}

// --- Internal Team Chat & In-Site Notifications ---
export async function getTeamChatSnapshot(memberId = '') {
  const store = await getStore()
  const fallbackId = store.workers[0]?.id || ''
  const cleanMember = String(memberId || fallbackId).trim().toLowerCase()
  const members = await getWorkers()

  const visibleMessages = store.teamMessages
    .filter((msg) => msg.channelId === TEAM_GENERAL_CHANNEL_ID || isDirectChannelForMember(msg.channelId, cleanMember))
    .slice()
    .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))
    .map(({ audioPath, ...msg }) => audioPath
      ? { ...msg, audioUrl: `/api/team-chat/audio?id=${encodeURIComponent(msg.id)}` }
      : msg)

  const memberNotifications = store.teamNotifications
    .filter((n) => String(n.recipientId || '').toLowerCase() === cleanMember)
    .slice()
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))

  const unreadState = computeTeamUnreadState(store.teamNotifications, cleanMember)

  return {
    activeMemberId: cleanMember,
    members,
    messages: visibleMessages,
    notifications: memberNotifications,
    unreadState,
  }
}

export async function sendTeamChatMessage({
  senderId,
  channelId,
  recipientId,
  text,
  type = 'text',
  audioUrl = null,
  audioPath = null,
  duration = 0,
}) {
  const store = await getStore()
  const cleanSenderId = String(senderId || '').trim().toLowerCase()
  const cleanText = String(text || '').trim()
  if (!cleanText && !audioUrl && !audioPath) throw new Error('Le message ne peut pas être vide')
  if (
    type === 'audio' &&
    !audioPath &&
    (typeof audioUrl !== 'string' || !audioUrl.startsWith('data:audio/'))
  ) {
    throw new Error('Le vocal n’a pas été enregistré correctement. Autorisez le micro puis réessayez.')
  }

  const sender = store.workers.find((w) => w.id === cleanSenderId)
  if (!sender) throw new Error('Expéditeur introuvable dans l’équipe')

  let resolvedChannelId = TEAM_GENERAL_CHANNEL_ID
  let resolvedRecipientId = null

  if (channelId && channelId !== TEAM_GENERAL_CHANNEL_ID) {
    const cleanRecipientId = String(recipientId || '').trim().toLowerCase()
    const targetId = cleanRecipientId || (isDirectChannelForMember(channelId, cleanSenderId)
      ? channelId.slice(3).split('::').find((id) => id !== cleanSenderId)
      : '')
    if (!targetId) throw new Error('Destinataire requis pour un message direct')
    const recipient = store.workers.find((w) => w.id === targetId)
    if (!recipient) throw new Error('Agent commercial destinataire introuvable')
    resolvedRecipientId = recipient.id
    resolvedChannelId = getDirectChannelId(sender.id, recipient.id)
  } else if (recipientId && String(recipientId).trim().toLowerCase() !== 'all') {
    const recipient = store.workers.find((w) => w.id === String(recipientId).trim().toLowerCase())
    if (!recipient) throw new Error('Agent commercial destinataire introuvable')
    resolvedRecipientId = recipient.id
    resolvedChannelId = getDirectChannelId(sender.id, recipient.id)
  }

  const now = new Date().toISOString()
  const resolvedText = cleanText || (type === 'audio' ? '🎤 Message vocal' : '')
  const messageId = store.nextTeamMessageId++
  const message = {
    id: messageId,
    channelId: resolvedChannelId,
    senderId: sender.id,
    senderName: sender.name,
    senderShortName: sender.shortName || sender.firstName || sender.name,
    senderRole: sender.role,
    senderGradient: sender.gradient,
    recipientId: resolvedRecipientId,
    type: type === 'audio' ? 'audio' : 'text',
    audioUrl: type === 'audio'
      ? audioPath
        ? `/api/team-chat/audio?id=${encodeURIComponent(messageId)}`
        : audioUrl
      : null,
    ...(type === 'audio' && audioPath ? { audioPath } : {}),
    duration: Math.max(1, Number(duration) || 4),
    text: resolvedText,
    createdAt: now,
  }
  store.teamMessages.push(message)

  const targetIds = buildTeamNotificationTargetIds({
    channelId: resolvedChannelId,
    senderId: sender.id,
    recipientId: resolvedRecipientId,
    members: store.workers,
  })

  const preview = cleanText.length > 90 ? `${cleanText.slice(0, 87)}...` : cleanText
  const createdNotifications = targetIds.map((targetId) => {
    const notif = {
      id: store.nextTeamNotificationId++,
      messageId: message.id,
      channelId: resolvedChannelId,
      senderId: sender.id,
      senderName: sender.name,
      recipientId: targetId,
      title: resolvedChannelId === TEAM_GENERAL_CHANNEL_ID
        ? `Canal général · ${sender.name}`
        : `Message direct · ${sender.name}`,
      preview,
      createdAt: now,
      read: false,
    }
    store.teamNotifications.unshift(notif)
    return notif
  })

  await saveStore(store)

  emitTeamChatEvent('message:created', {
    message,
    notifications: createdNotifications,
  })

  return {
    message,
    notifications: createdNotifications,
  }
}

export async function markTeamChannelRead({ memberId, channelId, notificationId, markAllRead = false }) {
  const store = await getStore()
  const cleanMember = String(memberId || '').trim().toLowerCase()
  if (!cleanMember) throw new Error('Identifiant du collaborateur requis')

  let updatedCount = 0
  for (const notif of store.teamNotifications) {
    if (String(notif.recipientId || '').toLowerCase() !== cleanMember || notif.read) continue
    if (markAllRead) {
      notif.read = true
      updatedCount++
    } else if (notificationId !== undefined && Number(notif.id) === Number(notificationId)) {
      notif.read = true
      updatedCount++
    } else if (channelId && notif.channelId === channelId) {
      notif.read = true
      updatedCount++
    }
  }

  const unreadState = computeTeamUnreadState(store.teamNotifications, cleanMember)
  if (updatedCount > 0) {
    await saveStore(store)
    emitTeamChatEvent('notifications:read', {
      memberId: cleanMember,
      channelId: channelId || null,
      notificationId: notificationId || null,
      markAllRead: Boolean(markAllRead),
      unreadState,
    })
  }

  return unreadState
}

// --- Module: Clôture de Caisse du Soir Persistée ---
export async function getCashClosings() {
  const store = await getStore()
  return (store.cashClosings || [])
    .slice()
    .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))
}

export async function createCashClosing(payload = {}, member = null) {
  const store = await getStore()
  if (!Array.isArray(store.cashClosings)) {
    store.cashClosings = []
    store.nextCashClosingId = 1
  }

  const id = store.nextCashClosingId ? store.nextCashClosingId++ : (store.cashClosings.length + 1)
  const agentName = member?.name || payload.agent_name || 'Commercial Showroom'

  const closing = {
    id,
    date: payload.date || new Date().toISOString().slice(0, 10),
    created_at: new Date().toISOString(),
    agent_id: member?.id || payload.agent_id || 'anonymous',
    agent_name: agentName,
    denominations: payload.denominations || {},
    counted_cash: Math.max(0, Number(payload.counted_cash) || 0),
    starting_float: Math.max(0, Number(payload.starting_float) || 0),
    cash_expenses: Math.max(0, Number(payload.cash_expenses) || 0),
    net_cash_sales: Math.max(0, Number(payload.net_cash_sales) || 0),
    wave_total: Math.max(0, Number(payload.wave_total) || 0),
    orange_money_total: Math.max(0, Number(payload.orange_money_total) || 0),
    card_total: Math.max(0, Number(payload.card_total) || 0),
    total_collected: Math.max(0, Number(payload.total_collected) || 0),
    crm_expected_total: Math.max(0, Number(payload.crm_expected_total) || 0),
    discrepancy: Number(payload.discrepancy) || 0,
    status: payload.status || 'perfect',
    orders_count: Math.max(0, Number(payload.orders_count) || 0),
    notes: String(payload.notes || '').trim(),
    whatsapp_report: String(payload.whatsapp_report || '').trim(),
  }

  store.cashClosings.unshift(closing)
  await saveStore(store)
  return closing
}

// --- Module 5: Liste d'Attente Réassort (Back-in-Stock Alerts) ---
export async function getRestockWaitlist() {
  const store = await getStore()
  return (store.restockWaitlist || [])
    .slice()
    .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))
}

export async function createRestockWaitlistEntry(data = {}, member = null) {
  const store = await getStore()
  if (!Array.isArray(store.restockWaitlist)) {
    store.restockWaitlist = []
    store.nextRestockWaitlistId = 1
  }

  const productId = data.product_id ? Number(data.product_id) : null
  const product = productId ? store.products.find((p) => p.id === productId) : null
  if (!product && !String(data.product_name || '').trim()) {
    throw new Error('Veuillez sélectionner un article pour la liste d’attente.')
  }

  let lead = data.lead_id ? store.crmLeads.find((l) => l.id === Number(data.lead_id)) : null
  const customerName = String(data.customer_name || lead?.nom || '').trim()
  const customerPhone = String(data.customer_phone || lead?.telephone || '').trim()

  if (!customerName && !customerPhone) {
    throw new Error('Renseignez le nom ou le téléphone WhatsApp de la cliente.')
  }

  const desiredSize = String(data.desired_size || '').trim().toUpperCase()
  const desiredColor = String(data.desired_color || '').trim()
  const notes = String(data.notes || '').trim()
  const now = new Date().toISOString()

  if (!lead && data.create_lead && customerPhone) {
    const newLeadId = await createLead({
      nom: customerName || 'Cliente réassort',
      telephone: customerPhone,
      source: 'boutique',
      statut: 'a_contacter',
      montant_potentiel: product ? Number(product.price) || 0 : 0,
      produit: product?.name || String(data.product_name || '').trim(),
      variante: [desiredSize, desiredColor].filter(Boolean).join(' · '),
      ville: 'Ouagadougou',
      pays: 'Burkina Faso',
      responsable: member?.shortName || member?.name || 'MARYLINE',
      prochaine_action: `Prévenir dès réassort (${desiredSize || 'Standard'})`,
      notes: notes || 'Ajoutée depuis la liste d’attente réassort.',
    })
    lead = store.crmLeads.find((l) => l.id === Number(newLeadId)) || null
  }

  const id = store.nextRestockWaitlistId++
  const entry = {
    id,
    product_id: product ? product.id : productId,
    product_name: product?.name || String(data.product_name || '').trim(),
    lead_id: lead ? lead.id : (data.lead_id ? Number(data.lead_id) : null),
    customer_name: customerName || 'Cliente boutique',
    customer_phone: customerPhone,
    desired_size: desiredSize,
    desired_color: desiredColor,
    notes,
    status: 'waiting',
    created_at: now,
    notified_at: null,
    recorded_by: member?.shortName || member?.name || String(data.recorded_by || 'MARYLINE'),
  }

  store.restockWaitlist.unshift(entry)
  await saveStore(store)
  return entry
}

export async function updateRestockWaitlistEntry(id, updates = {}) {
  const store = await getStore()
  if (!Array.isArray(store.restockWaitlist)) return null
  const entry = store.restockWaitlist.find((item) => item.id === Number(id))
  if (!entry) return null

  if (updates.status !== undefined && ['waiting', 'notified', 'converted'].includes(updates.status)) {
    entry.status = updates.status
    if (updates.status === 'notified') {
      entry.notified_at = new Date().toISOString()
    } else if (updates.status === 'waiting') {
      entry.notified_at = null
    }
  }
  if (updates.desired_size !== undefined) entry.desired_size = String(updates.desired_size).trim().toUpperCase()
  if (updates.desired_color !== undefined) entry.desired_color = String(updates.desired_color).trim()
  if (updates.notes !== undefined) entry.notes = String(updates.notes).trim()
  if (updates.customer_name !== undefined) entry.customer_name = String(updates.customer_name).trim() || entry.customer_name
  if (updates.customer_phone !== undefined) entry.customer_phone = String(updates.customer_phone).trim()

  await saveStore(store)
  return entry
}

export async function deleteRestockWaitlistEntry(id) {
  const store = await getStore()
  if (!Array.isArray(store.restockWaitlist)) return
  store.restockWaitlist = store.restockWaitlist.filter((item) => item.id !== Number(id))
  await saveStore(store)
}

export async function getOrganicStudioData() {
  const store = await getStore()
  return {
    posts: Array.isArray(store.organicPosts) ? store.organicPosts : [],
    testimonials: Array.isArray(store.organicTestimonials) ? store.organicTestimonials : [],
    benchmark: store.organicAdBenchmark || { metaSpendCfa: 0, metaAvgCpaCfa: 12500 },
  }
}

export async function createOrganicPost(data = {}, member = null) {
  const store = await getStore()
  if (!Array.isArray(store.organicPosts)) store.organicPosts = []
  if (!Number.isInteger(store.nextOrganicPostId) || store.nextOrganicPostId < 1) {
    store.nextOrganicPostId = 1
  }

  const now = new Date().toISOString()
  const platform = ['tiktok', 'instagram_reels', 'facebook_reels'].includes(data.platform)
    ? data.platform
    : 'tiktok'
  const status = ['brouillon', 'pret', 'publie', 'en_pause'].includes(data.status) ? data.status : 'pret'

  const post = {
    id: store.nextOrganicPostId++,
    title: String(data.title || `${platform.toUpperCase()} · ${data.productName || 'Contenu court'}`).trim(),
    platform,
    angle: String(data.angle || 'testimonial_proof').trim(),
    productId: data.productId ? Number(data.productId) : null,
    productName: String(data.productName || 'Collection MARYLINE').trim(),
    productPrice: Math.max(0, Number(data.productPrice) || 0),
    testimonialId: data.testimonialId ? Number(data.testimonialId) : null,
    testimonialQuote: String(data.testimonialQuote || '').trim(),
    testimonialAuthor: String(data.testimonialAuthor || '').trim(),
    hook: String(data.hook || '').trim(),
    scriptBeats: Array.isArray(data.scriptBeats) ? data.scriptBeats.slice(0, 6) : [],
    caption: String(data.caption || '').trim(),
    hashtags: Array.isArray(data.hashtags) ? data.hashtags.map((h) => String(h).trim()).filter(Boolean) : [],
    trackingCode: String(data.trackingCode || '').trim(),
    styleId: String(data.styleId || 'editorial').trim(),
    status,
    assignedTo: String(data.assignedTo || member?.shortName || member?.name || 'MARYLINE').trim(),
    scheduledDate: String(data.scheduledDate || now.slice(0, 10)).trim(),
    viewsCount: Math.max(0, Number(data.viewsCount) || 0),
    dmCount: Math.max(0, Number(data.dmCount) || 0),
    ordersCount: Math.max(0, Number(data.ordersCount) || 0),
    revenueCfa: Math.max(0, Number(data.revenueCfa) || 0),
    createdBy: member?.shortName || member?.name || String(data.createdBy || 'MARYLINE'),
    createdAt: now,
    updatedAt: now,
  }

  store.organicPosts.unshift(post)
  await saveStore(store)
  return post
}

export async function updateOrganicPost(id, updates = {}) {
  const store = await getStore()
  if (!Array.isArray(store.organicPosts)) return null
  const post = store.organicPosts.find((item) => item.id === Number(id))
  if (!post) return null

  if (updates.status !== undefined && ['brouillon', 'pret', 'publie', 'en_pause'].includes(updates.status)) {
    post.status = updates.status
  }
  if (updates.title !== undefined) post.title = String(updates.title).trim() || post.title
  if (updates.hook !== undefined) post.hook = String(updates.hook).trim()
  if (updates.caption !== undefined) post.caption = String(updates.caption).trim()
  if (updates.assignedTo !== undefined) post.assignedTo = String(updates.assignedTo).trim()
  if (updates.scheduledDate !== undefined) post.scheduledDate = String(updates.scheduledDate).trim()
  if (updates.viewsCount !== undefined) post.viewsCount = Math.max(0, Number(updates.viewsCount) || 0)
  if (updates.dmCount !== undefined) post.dmCount = Math.max(0, Number(updates.dmCount) || 0)
  if (updates.ordersCount !== undefined) post.ordersCount = Math.max(0, Number(updates.ordersCount) || 0)
  if (updates.revenueCfa !== undefined) post.revenueCfa = Math.max(0, Number(updates.revenueCfa) || 0)
  post.updatedAt = new Date().toISOString()

  await saveStore(store)
  return post
}

export async function deleteOrganicPost(id) {
  const store = await getStore()
  if (!Array.isArray(store.organicPosts)) return
  store.organicPosts = store.organicPosts.filter((item) => item.id !== Number(id))
  await saveStore(store)
}

export async function createOrganicTestimonial(data = {}, member = null) {
  const store = await getStore()
  if (!Array.isArray(store.organicTestimonials)) store.organicTestimonials = []
  if (!Number.isInteger(store.nextOrganicTestimonialId) || store.nextOrganicTestimonialId < 1) {
    store.nextOrganicTestimonialId = 1
  }

  const quote = String(data.quote || '').trim()
  if (!quote) {
    throw new Error('Veuillez saisir le témoignage du client.')
  }

  const product = data.productId
    ? store.products.find((p) => p.id === Number(data.productId))
    : null

  const ratingNum = Math.round(Number(data.rating ?? 5))
  const item = {
    id: store.nextOrganicTestimonialId++,
    customerName: String(data.customerName || 'Client vérifié').trim(),
    city: String(data.city || 'Ouagadougou').trim(),
    productId: product ? product.id : (data.productId ? Number(data.productId) : null),
    productName: product?.name || String(data.productName || 'Collection MARYLINE').trim(),
    rating: Math.min(5, Math.max(1, Number.isFinite(ratingNum) ? ratingNum : 5)),
    quote,
    sourceChannel: String(data.sourceChannel || 'whatsapp').trim(),
    verifiedPurchase: data.verifiedPurchase !== false,
    approvedForSocial: data.approvedForSocial !== false,
    createdBy: member?.shortName || member?.name || String(data.createdBy || 'MARYLINE'),
    createdAt: new Date().toISOString(),
  }

  store.organicTestimonials.unshift(item)
  await saveStore(store)
  return item
}

export async function updateOrganicTestimonial(id, updates = {}) {
  const store = await getStore()
  if (!Array.isArray(store.organicTestimonials)) return null
  const item = store.organicTestimonials.find((t) => t.id === Number(id))
  if (!item) return null

  if (updates.customerName !== undefined) item.customerName = String(updates.customerName).trim() || item.customerName
  if (updates.city !== undefined) item.city = String(updates.city).trim() || item.city
  if (updates.quote !== undefined && String(updates.quote).trim()) item.quote = String(updates.quote).trim()
  if (updates.rating !== undefined) {
    const r = Math.round(Number(updates.rating))
    if (Number.isFinite(r)) item.rating = Math.min(5, Math.max(1, r))
  }
  if (updates.approvedForSocial !== undefined) item.approvedForSocial = Boolean(updates.approvedForSocial)

  await saveStore(store)
  return item
}

export async function deleteOrganicTestimonial(id) {
  const store = await getStore()
  if (!Array.isArray(store.organicTestimonials)) return
  store.organicTestimonials = store.organicTestimonials.filter((item) => item.id !== Number(id))
  await saveStore(store)
}

export async function updateOrganicBenchmark(updates = {}) {
  const store = await getStore()
  const current = store.organicAdBenchmark || { metaSpendCfa: 0, metaAvgCpaCfa: 12500, pausedChannels: [] }
  const currentPaused = Array.isArray(current.pausedChannels) ? [...current.pausedChannels] : []

  let nextPaused = currentPaused
  if (Array.isArray(updates.pausedChannels)) {
    nextPaused = Array.from(new Set(updates.pausedChannels.map((v) => String(v).trim()).filter(Boolean)))
  } else if (updates.toggleChannelKey) {
    const chKey = String(updates.toggleChannelKey).trim()
    if (nextPaused.includes(chKey)) {
      nextPaused = nextPaused.filter((k) => k !== chKey)
    } else if (chKey) {
      nextPaused.push(chKey)
    }
  }

  store.organicAdBenchmark = {
    metaSpendCfa: updates.metaSpendCfa !== undefined
      ? Math.max(0, Number(updates.metaSpendCfa) || 0)
      : current.metaSpendCfa,
    metaAvgCpaCfa: updates.metaAvgCpaCfa !== undefined
      ? Math.max(1000, Number(updates.metaAvgCpaCfa) || 12500)
      : current.metaAvgCpaCfa,
    pausedChannels: nextPaused,
  }
  await saveStore(store)
  return store.organicAdBenchmark
}


