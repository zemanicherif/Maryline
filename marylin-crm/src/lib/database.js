import { open } from 'sqlite'
import sqlite3 from 'sqlite3'

// Initialisation de la base de données SQLite
export async function initDatabase() {
  const db = await open({
    filename: './marylin-crm.db',
    driver: sqlite3.Database
  })

  // Création des tables une par une pour éviter les erreurs de syntaxe
  await db.exec(`
    CREATE TABLE IF NOT EXISTS leads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nom TEXT NOT NULL,
      telephone TEXT UNIQUE,
      email TEXT UNIQUE,
      source TEXT NOT NULL CHECK(source IN ('facebook', 'whatsapp', 'walk-in')),
      statut TEXT NOT NULL DEFAULT 'nouveau' CHECK(statut IN ('nouveau', 'interesse', 'essayage', 'achat', 'inactif')),
      montant_potentiel REAL DEFAULT 0,
      date_creation DATETIME DEFAULT CURRENT_TIMESTAMP,
      date_maj DATETIME DEFAULT CURRENT_TIMESTAMP,
      dernier_contact DATETIME,
      notes TEXT
    )
  `)

  await db.exec(`
    CREATE TABLE IF NOT EXISTS crm_leads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nom TEXT DEFAULT '',
      telephone TEXT DEFAULT '',
      email TEXT DEFAULT '',
      source TEXT NOT NULL,
      statut TEXT NOT NULL DEFAULT 'nouveau',
      montant_potentiel REAL DEFAULT 0,
      date_creation TEXT DEFAULT CURRENT_TIMESTAMP,
      date_maj TEXT DEFAULT CURRENT_TIMESTAMP,
      dernier_contact TEXT,
      prochaine_relance TEXT,
      ville TEXT DEFAULT '',
      pays TEXT DEFAULT '',
      produit TEXT DEFAULT '',
      variante TEXT DEFAULT '',
      probabilite INTEGER DEFAULT 10,
      date_cloture_prevue TEXT,
      date_cloture TEXT,
      prochaine_action TEXT DEFAULT '',
      responsable TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      raison_perte TEXT DEFAULT '',
      demo INTEGER NOT NULL DEFAULT 0
    )
  `)

  const columns = await db.all('PRAGMA table_info(crm_leads)')
  const existingColumns = new Set(columns.map((column) => column.name))
  const optionalColumns = {
    probabilite: 'INTEGER DEFAULT 10',
    date_cloture_prevue: 'TEXT',
    date_cloture: 'TEXT',
    prochaine_action: "TEXT DEFAULT ''"
  }
  for (const [name, definition] of Object.entries(optionalColumns)) {
    if (!existingColumns.has(name)) {
      await db.exec(`ALTER TABLE crm_leads ADD COLUMN ${name} ${definition}`)
    }
  }

  await db.run(`
    DELETE FROM crm_leads
    WHERE demo = 1
      AND id NOT IN (
        SELECT MIN(id) FROM crm_leads WHERE demo = 1 GROUP BY telephone
      )
  `)

  await db.run(`
    UPDATE crm_leads
    SET date_cloture = date_creation
    WHERE demo = 1 AND statut IN ('gagne', 'perdu') AND date_cloture IS NULL
  `)

  await db.run(`
    UPDATE crm_leads
    SET
      probabilite = CASE statut
        WHEN 'nouveau' THEN 10
        WHEN 'a_contacter' THEN 20
        WHEN 'discussion' THEN 40
        WHEN 'commande_a_confirmer' THEN 60
        WHEN 'commande_en_attente' THEN 80
        WHEN 'gagne' THEN 100
        WHEN 'perdu' THEN 0
      END,
      date_cloture_prevue = COALESCE(date_cloture_prevue, datetime('now', '+7 days')),
      prochaine_action = CASE
        WHEN prochaine_action = '' THEN COALESCE(produit, 'Reprendre contact avec la cliente')
        ELSE prochaine_action
      END
    WHERE demo = 1
  `)

  const crmLeadCount = await db.get('SELECT COUNT(*) AS count FROM crm_leads')
  if (crmLeadCount.count === 0) {
    const examples = [
      ['Aminata Diallo', '+221 77 000 00 01', 'whatsapp', 'discussion', 45000, 1, 40, 'Robe en lin', 'M · bleu', 'Répondre sur les couleurs disponibles', 'Fatou', 'Cliente fictive · préfère être contactée en fin de journée'],
      ['Inès Koné', '+225 07 00 00 00 02', 'instagram_reels', 'a_contacter', 28000, 2, 20, 'Sac à main', 'Marron', 'Envoyer le catalogue des sacs', 'Aïcha', 'Cliente fictive'],
      ['Mariam Sarr', '+221 77 000 00 03', 'facebook_ads', 'commande_a_confirmer', 62000, 3, 60, 'Ensemble deux pièces', 'L · beige', 'Confirmer la taille et la livraison', 'Fatou', 'Cliente fictive · livraison internationale à confirmer'],
      ['Nadia Mensah', '+233 20 000 00 04', 'tiktok_reels', 'nouveau', 19000, 1, 10, 'Accessoires', 'Doré', 'Répondre à sa demande', 'Moussa', 'Cliente fictive'],
      ['Clara Martin', '+33 6 00 00 00 05', 'whatsapp', 'commande_en_attente', 85000, 9, 80, 'Robe de soirée', 'S · noir', 'Vérifier la disponibilité avant la commande', 'Aïcha', 'Cliente fictive · exemples de données uniquement'],
      ['Binta Fall', '+221 77 000 00 06', 'boutique', 'gagne', 35000, 5, 100, 'Chemise', 'M · blanc', 'Commande remise en boutique', 'Moussa', 'Commande fictive · vente de démonstration'],
      ['Eva Traoré', '+225 07 00 00 00 07', 'instagram_reels', 'perdu', 22000, 16, 0, 'Sandales', '39 · camel', 'Taille indisponible', 'Fatou', 'Prospect fictif · taille indisponible'],
      ['Yasmin Ba', '+221 77 000 00 08', 'facebook_ads', 'discussion', 54000, 11, 40, 'Sac et portefeuille', 'Noir', 'Proposer les options de livraison', 'Aïcha', 'Cliente fictive · à relancer']
    ]

    for (const [nom, telephone, source, statut, montant, daysAgo, probabilite, produit, variante, prochaine_action, responsable, notes] of examples) {
      await db.run(
        `INSERT INTO crm_leads
          (nom, telephone, source, statut, montant_potentiel, probabilite,
           date_creation, dernier_contact, prochaine_relance, date_cloture_prevue,
           date_cloture, produit, variante, prochaine_action, responsable, notes, demo)
         VALUES (?, ?, ?, ?, ?, ?, datetime('now', ?), datetime('now', ?),
           datetime('now', '+1 day'), datetime('now', '+7 days'),
           CASE WHEN ? IN ('gagne', 'perdu') THEN datetime('now', ?) ELSE NULL END,
           ?, ?, ?, ?, ?, 1)`,
        [nom, telephone, source, statut, montant, probabilite, `-${daysAgo} days`, `-${daysAgo} days`, statut, `-${daysAgo} days`, produit, variante, prochaine_action, responsable, notes]
      )
    }
  }

  await db.exec(`
    CREATE TABLE IF NOT EXISTS interactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id INTEGER NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('appel', 'message', 'email', 'rendez-vous')),
      contenu TEXT,
      date_interaction DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE
    )
  `)

  await db.exec(`
    CREATE TABLE IF NOT EXISTS paiements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id INTEGER NOT NULL,
      montant REAL NOT NULL,
      devise TEXT DEFAULT 'FCFA',
      date_paiement DATETIME DEFAULT CURRENT_TIMESTAMP,
      type_paiement TEXT,
      reference TEXT,
      FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE
    )
  `)

  // Index
  await db.exec(`CREATE INDEX IF NOT EXISTS idx_leads_telephone ON leads(telephone)`)
  await db.exec(`CREATE INDEX IF NOT EXISTS idx_leads_email ON leads(email)`)
  await db.exec(`CREATE INDEX IF NOT EXISTS idx_leads_statut ON leads(statut)`)
  await db.exec(`CREATE INDEX IF NOT EXISTS idx_leads_source ON leads(source)`)

  // Trigger pour mettre à jour date_maj automatiquement
  await db.exec(`
    CREATE TRIGGER IF NOT EXISTS update_leads_date_maj
    AFTER UPDATE ON leads
    FOR EACH ROW
    BEGIN
      UPDATE leads SET date_maj = CURRENT_TIMESTAMP WHERE id = NEW.id;
    END
  `)

  // Trigger pour marquer comme inactif après 7 jours sans contact
  await db.exec(`
    CREATE TRIGGER IF NOT EXISTS check_inactivity
    AFTER UPDATE ON leads
    FOR EACH ROW
    WHEN NEW.dernier_contact IS NOT NULL
      AND DATE('now') > DATE(NEW.dernier_contact, '+7 days')
      AND NEW.statut IN ('nouveau', 'interesse', 'essayage')
    BEGIN
      UPDATE leads SET statut = 'inactif' WHERE id = NEW.id;
    END
  `)

  return db
}

// Connexion à la base de données
let dbPromise = null
export async function getDb() {
  if (!dbPromise) {
    dbPromise = initDatabase().catch((error) => {
      dbPromise = null
      throw error
    })
  }
  return dbPromise
}

// Fonctions utilitaires
export async function createLead(leadData) {
  const db = await getDb()

  const sourceValues = ['whatsapp', 'facebook_ads', 'instagram_reels', 'tiktok_reels', 'boutique']
  const stageValues = ['nouveau', 'a_contacter', 'discussion', 'commande_a_confirmer', 'commande_en_attente', 'gagne', 'perdu']
  if (!sourceValues.includes(leadData.source)) throw new Error('Source de prospect invalide')
  if (leadData.statut && !stageValues.includes(leadData.statut)) throw new Error('Étape de vente invalide')

  const fields = [
    'nom', 'telephone', 'email', 'source', 'statut', 'montant_potentiel',
    'probabilite', 'date_cloture_prevue', 'prochaine_action',
    'prochaine_relance', 'ville', 'pays', 'produit', 'variante',
    'responsable', 'notes', 'raison_perte'
  ]
  const normalizedPhone = (leadData.telephone || '').replace(/\D/g, '')
  const normalizedEmail = (leadData.email || '').trim().toLowerCase()
  const candidates = await db.all('SELECT * FROM crm_leads WHERE demo = 0')
  const existing = candidates.find((candidate) => {
    const candidatePhone = (candidate.telephone || '').replace(/\D/g, '')
    const candidateEmail = (candidate.email || '').trim().toLowerCase()
    return (normalizedPhone && candidatePhone === normalizedPhone) ||
      (normalizedEmail && candidateEmail === normalizedEmail)
  })

  if (existing) {
    const updates = fields.filter((field) => leadData[field] !== undefined && leadData[field] !== '')
    if (updates.length > 0) {
      await db.run(
        `UPDATE crm_leads SET ${updates.map((field) => `${field} = ?`).join(', ')},
          dernier_contact = CURRENT_TIMESTAMP, date_maj = CURRENT_TIMESTAMP WHERE id = ?`,
        [...updates.map((field) => leadData[field]), existing.id]
      )
    }
    return existing.id
  } else {
    if (!leadData.telephone && !leadData.email) throw new Error('Un téléphone ou un e-mail est requis')

    const result = await db.run(
      `INSERT INTO crm_leads
        (nom, telephone, email, source, statut, montant_potentiel, probabilite,
         date_cloture_prevue, prochaine_action, dernier_contact, prochaine_relance,
         ville, pays, produit, variante, responsable, notes, raison_perte, date_cloture)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?, ?, ?, ?, ?, ?, ?, ?,
         CASE WHEN ? IN ('gagne', 'perdu') THEN CURRENT_TIMESTAMP ELSE NULL END)`,
      [
        leadData.nom || '', leadData.telephone || '', leadData.email || '',
        leadData.source, leadData.statut || 'nouveau',
        Number(leadData.montant_potentiel) || 0, Number(leadData.probabilite ?? ({
          nouveau: 10, a_contacter: 20, discussion: 40,
          commande_a_confirmer: 60, commande_en_attente: 80,
          gagne: 100, perdu: 0
        }[leadData.statut || 'nouveau'])),
        leadData.date_cloture_prevue || null, leadData.prochaine_action || '',
        leadData.prochaine_relance || null,
        leadData.ville || '', leadData.pays || '', leadData.produit || '',
        leadData.variante || '', leadData.responsable || '',
        leadData.notes || '', leadData.raison_perte || '',
        leadData.statut || 'nouveau'
      ]
    )
    return result.lastID
  }
}

export async function getLeads(filters = {}) {
  const db = await getDb()
  let query = 'SELECT * FROM crm_leads WHERE 1=1'
  const params = []

  if (filters.source) {
    query += ' AND source = ?'
    params.push(filters.source)
  }

  if (filters.statut) {
    query += ' AND statut = ?'
    params.push(filters.statut)
  }

  if (filters.search) {
    query += ' AND (nom LIKE ? OR telephone LIKE ? OR email LIKE ?)'
    const searchTerm = `%${filters.search}%`
    params.push(searchTerm, searchTerm, searchTerm)
  }

  query += ' ORDER BY demo DESC, date_creation DESC'

  return db.all(query, params)
}

export async function getLeadById(id) {
  const db = await getDb()
  return db.get('SELECT * FROM crm_leads WHERE id = ?', [id])
}

export async function updateLead(id, updates) {
  const db = await getDb()
  const allowedFields = [
    'nom', 'telephone', 'email', 'source', 'statut', 'montant_potentiel',
    'probabilite', 'date_cloture_prevue', 'prochaine_action',
    'prochaine_relance', 'ville', 'pays', 'produit', 'variante',
    'responsable', 'notes', 'raison_perte'
  ]
  const fields = Object.keys(updates).filter((key) => allowedFields.includes(key))
  if (updates.statut && updates.probabilite === undefined) fields.push('probabilite')
  if (fields.length === 0) throw new Error('Aucune information modifiable fournie')
  const sourceValues = ['whatsapp', 'facebook_ads', 'instagram_reels', 'tiktok_reels', 'boutique']
  const stageValues = ['nouveau', 'a_contacter', 'discussion', 'commande_a_confirmer', 'commande_en_attente', 'gagne', 'perdu']
  if (updates.source && !sourceValues.includes(updates.source)) throw new Error('Source de prospect invalide')
  if (updates.statut && !stageValues.includes(updates.statut)) throw new Error('Étape de vente invalide')
  const stageProbabilities = {
    nouveau: 10, a_contacter: 20, discussion: 40,
    commande_a_confirmer: 60, commande_en_attente: 80,
    gagne: 100, perdu: 0
  }
  const values = fields.map((field) => {
    if (field === 'probabilite' && updates.probabilite === undefined && updates.statut) {
      return stageProbabilities[updates.statut]
    }
    return updates[field]
  })

  const setClause = fields.map(field => `${field} = ?`).join(', ')

  await db.run(
    `UPDATE crm_leads SET ${setClause}, dernier_contact = CURRENT_TIMESTAMP,
      date_maj = CURRENT_TIMESTAMP,
      date_cloture = CASE
        WHEN ? IN ('gagne', 'perdu') THEN COALESCE(date_cloture, CURRENT_TIMESTAMP)
        WHEN ? IS NOT NULL THEN NULL
        ELSE date_cloture
      END
      WHERE id = ?`,
    [...values, updates.statut || null, updates.statut || null, id]
  )
}

export async function deleteLead(id) {
  const db = await getDb()
  await db.run('DELETE FROM crm_leads WHERE id = ? AND demo = 0', [id])
}

export async function getLeadStats() {
  const db = await getDb()

  const stats = await db.get(`
    SELECT
      COUNT(*) as total,
      SUM(CASE WHEN statut NOT IN ('gagne', 'perdu') THEN 1 ELSE 0 END) as ouverts,
      SUM(CASE WHEN statut = 'gagne' THEN 1 ELSE 0 END) as gagne,
      SUM(CASE WHEN statut = 'perdu' THEN 1 ELSE 0 END) as perdu,
      SUM(CASE WHEN statut = 'nouveau' THEN 1 ELSE 0 END) as nouveaux,
      SUM(CASE WHEN statut = 'commande_en_attente' THEN 1 ELSE 0 END) as commandes_en_attente,
      SUM(CASE WHEN statut = 'gagne' THEN montant_potentiel ELSE 0 END) as chiffre_affaires,
      SUM(CASE WHEN statut NOT IN ('gagne', 'perdu') THEN montant_potentiel ELSE 0 END) as pipeline,
      SUM(CASE WHEN statut NOT IN ('gagne', 'perdu')
        THEN montant_potentiel * COALESCE(probabilite, 0) / 100.0 ELSE 0 END) as pondere,
      SUM(CASE WHEN statut NOT IN ('gagne', 'perdu')
        AND julianday('now') - julianday(COALESCE(dernier_contact, date_creation)) >= 7
        THEN 1 ELSE 0 END) as alerte
    FROM crm_leads
  `)

  const conversion = await db.get(`
    SELECT
      COUNT(CASE WHEN statut = 'gagne' THEN 1 END) as gagne,
      COUNT(CASE WHEN statut IN ('gagne', 'perdu') THEN 1 END) as clos,
      AVG(CASE WHEN statut = 'gagne' AND date_cloture IS NOT NULL
        THEN julianday(date_cloture) - julianday(date_creation) END) as jours_signature
    FROM crm_leads
    WHERE date_cloture IS NULL OR julianday(date_cloture) >= julianday('now', '-90 days')
  `)

  return {
    total: stats.total || 0,
    ouverts: stats.ouverts || 0,
    gagne: stats.gagne || 0,
    perdu: stats.perdu || 0,
    nouveaux: stats.nouveaux || 0,
    commandes_en_attente: stats.commandes_en_attente || 0,
    chiffre_affaires: stats.chiffre_affaires || 0,
    pipeline: stats.pipeline || 0,
    pondere: stats.pondere || 0,
    alerte: stats.alerte || 0,
    taux_conversion: conversion.clos ? conversion.gagne * 100 / conversion.clos : 0,
    gagnes_90_jours: conversion.gagne || 0,
    fermes_90_jours: conversion.clos || 0,
    jours_signature: Math.round(conversion.jours_signature || 0)
  }
}

export async function addInteraction(leadId, interactionData) {
  const db = await getDb()

  // Ajouter l'interaction
  const result = await db.run(
    `INSERT INTO interactions (lead_id, type, contenu, date_interaction)
    VALUES (?, ?, ?, ?)`,
    [leadId, interactionData.type, interactionData.contenu, interactionData.date_interaction || new Date()]
  )

  // Mettre à jour le dernier contact du lead
  await db.run(
    `UPDATE leads SET dernier_contact = ?, date_maj = CURRENT_TIMESTAMP WHERE id = ?`,
    [new Date(), leadId]
  )

  return result.lastID
}

export async function getInteractions(leadId) {
  const db = await getDb()
  return db.all('SELECT * FROM interactions WHERE lead_id = ? ORDER BY date_interaction DESC', [leadId])
}

export async function addPayment(leadId, paymentData) {
  const db = await getDb()

  const result = await db.run(
    `INSERT INTO paiements (lead_id, montant, devise, date_paiement, type_paiement, reference)
    VALUES (?, ?, ?, ?, ?, ?)`,
    [leadId, paymentData.montant, paymentData.devise || 'FCFA', paymentData.date_paiement || new Date(), paymentData.type_paiement, paymentData.reference]
  )

  return result.lastID
}

export async function getPayments(leadId) {
  const db = await getDb()
  return db.all('SELECT * FROM paiements WHERE lead_id = ? ORDER BY date_paiement DESC', [leadId])
}