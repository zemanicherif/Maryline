import {
  createWhatsAppTeamReminder,
  getWhatsAppTeamReminders,
  updateWhatsAppTeamReminderStatus,
} from '../../../lib/whatsapp-service'
import { getWhatsAppMemberFromRequest } from '../../../lib/whatsapp-auth'
import { isWhatsAppDemoMode, whatsAppDemoStore } from '../../../lib/whatsapp-demo'

export default async function handler(req, res) {
  try {
    const member = await getWhatsAppMemberFromRequest(req)
    if (!member) return res.status(401).json({ error: 'Connexion requise.' })

    if (req.method === 'GET') {
      const customerId = String(req.query.customerId || '')
      if (!isWhatsAppDemoMode()
        && (!process.env.SUPABASE_URL?.trim() || !process.env.SUPABASE_SERVICE_ROLE_KEY?.trim())) {
        return res.status(200).json({ reminders: [], available: false, demo: false })
      }
      const reminders = isWhatsAppDemoMode()
        ? whatsAppDemoStore.getTeamReminders(customerId || undefined)
        : await getWhatsAppTeamReminders(customerId || undefined)
      return res.status(200).json({ reminders, available: true, demo: isWhatsAppDemoMode() })
    }

    if (req.method === 'POST') {
      const reminder = isWhatsAppDemoMode()
        ? whatsAppDemoStore.createTeamReminder({
            customerId: String(req.body?.customerId || ''),
            title: req.body?.title,
            remindAt: req.body?.remindAt,
            memberId: member.id,
          })
        : await createWhatsAppTeamReminder({
            customerId: String(req.body?.customerId || ''),
            title: req.body?.title,
            remindAt: req.body?.remindAt,
            memberId: member.id,
          })
      return res.status(201).json({ reminder, demo: isWhatsAppDemoMode() })
    }

    if (req.method === 'PATCH') {
      const id = String(req.body?.id || '')
      const status = String(req.body?.status || '')
      if (!id) return res.status(400).json({ error: 'Identifiant de rappel requis.' })
      const reminder = isWhatsAppDemoMode()
        ? whatsAppDemoStore.updateTeamReminderStatus(id, status)
        : await updateWhatsAppTeamReminderStatus(id, status)
      if (!reminder) return res.status(404).json({ error: 'Rappel introuvable ou déjà traité.' })
      return res.status(200).json({ reminder, demo: isWhatsAppDemoMode() })
    }

    res.setHeader('Allow', ['GET', 'POST', 'PATCH'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  } catch (error) {
    console.error('WhatsApp team reminders API error:', error)
    return res.status(error.status || 400).json({
      error: error.message || 'Impossible de gérer ce rappel d’équipe.',
    })
  }
}
