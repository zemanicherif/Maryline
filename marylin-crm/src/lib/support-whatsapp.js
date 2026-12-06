export function normalizeSupportWhatsAppNumber(value) {
  const raw = String(value || '').trim()
  if (!raw) return ''

  const digits = raw.replace(/\D/g, '')
  if (digits.length < 8 || digits.length > 15) {
    const error = new Error('Entrez un numéro WhatsApp international avec indicatif pays.')
    error.status = 400
    throw error
  }
  return digits
}

export function buildSupportWhatsAppUrl(ticket, phoneNumber) {
  const phone = normalizeSupportWhatsAppNumber(phoneNumber)
  if (!phone) return ''

  const message = [
    'Nouvelle demande d’assistance Maryline',
    `Sujet : ${ticket.subject}`,
    `Catégorie : ${ticket.category}`,
    `Priorité : ${ticket.priority}`,
    `Détails : ${ticket.description || 'Aucun détail ajouté.'}`,
    `Demandée par : ${ticket.author}`,
    `Référence : #${ticket.id}`,
  ].join('\n')

  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`
}
