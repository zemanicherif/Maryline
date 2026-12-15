import {
  createOrganicPost,
  createOrganicTestimonial,
  deleteOrganicPost,
  deleteOrganicTestimonial,
  getLeads,
  getOrders,
  getOrganicStudioData,
  getProducts,
  getSettings,
  getWorkerPublicById,
  getWorkers,
  updateOrganicBenchmark,
  updateOrganicPost,
  updateOrganicTestimonial,
} from '../../../lib/database'
import { canViewMargins, memberHasPermission } from '../../../lib/auth-session'
import { getSessionMemberIdFromRequest } from '../../../lib/server-auth'
import { buildWeeklyAdaptationBrief, computeOrganicImpactMetrics } from '../../../lib/organic-studio'

async function buildFullPayload(allowMargins = false) {
  const [studio, products, leads, orders, workers, settings] = await Promise.all([
    getOrganicStudioData(),
    getProducts({ includeCosts: allowMargins }),
    getLeads(),
    getOrders(),
    getWorkers(),
    getSettings(),
  ])

  const impact = computeOrganicImpactMetrics({
    leads,
    orders,
    posts: studio.posts,
    testimonials: studio.testimonials,
    benchmark: studio.benchmark,
  })

  const weeklyBrief = buildWeeklyAdaptationBrief({
    posts: studio.posts,
    leads,
    orders,
    products,
    benchmark: studio.benchmark,
  })

  return {
    posts: studio.posts,
    testimonials: studio.testimonials,
    benchmark: studio.benchmark,
    products,
    workers: workers.map((w) => ({
      id: w.id,
      name: w.name,
      shortName: w.shortName,
      role: w.role,
    })),
    brand: {
      boutiqueName: settings?.boutique_name || 'MARYLINE',
      boutiqueSubtitle: settings?.boutique_subtitle || 'FP ONLINE STORE',
      businessPhone: settings?.business_phone || '',
    },
    impact,
    weeklyBrief,
  }
}

export default async function handler(req, res) {
  try {
    const memberId = getSessionMemberIdFromRequest(req)
    const member = memberId ? await getWorkerPublicById(memberId) : null
    if (!member) {
      return res.status(401).json({ error: 'Session non authentifiée' })
    }
    if (!memberHasPermission(member, 'organic')) {
      return res.status(403).json({ error: 'Accès non autorisé au module Contenus Organiques.' })
    }

    const allowMargins = canViewMargins(member)

    if (req.method === 'GET') {
      const payload = await buildFullPayload(allowMargins)
      return res.status(200).json(payload)
    }

    if (req.method === 'POST') {
      const { action, ...body } = req.body || {}
      if (action === 'create_testimonial') {
        const testimonial = await createOrganicTestimonial(body, member)
        const payload = await buildFullPayload(allowMargins)
        return res.status(201).json({ testimonial, ...payload })
      }

      const post = await createOrganicPost(body, member)
      const payload = await buildFullPayload(allowMargins)
      return res.status(201).json({ post, ...payload })
    }

    if (req.method === 'PATCH') {
      const { action, id, ...updates } = req.body || {}
      if (action === 'update_benchmark' || action === 'toggle_pause_channel') {
        const benchmark = await updateOrganicBenchmark(
          action === 'toggle_pause_channel' ? { toggleChannelKey: updates.channelKey } : updates
        )
        const payload = await buildFullPayload(allowMargins)
        return res.status(200).json({ benchmark, ...payload })
      }
      if (action === 'update_testimonial') {
        if (!id) return res.status(400).json({ error: 'Identifiant témoignage requis' })
        const testimonial = await updateOrganicTestimonial(id, updates)
        if (!testimonial) return res.status(404).json({ error: 'Témoignage introuvable' })
        const payload = await buildFullPayload(allowMargins)
        return res.status(200).json({ testimonial, ...payload })
      }

      if (!id) return res.status(400).json({ error: 'Identifiant contenu requis' })
      const post = await updateOrganicPost(id, updates)
      if (!post) return res.status(404).json({ error: 'Contenu introuvable' })
      const payload = await buildFullPayload(allowMargins)
      return res.status(200).json({ post, ...payload })
    }

    if (req.method === 'DELETE') {
      const { action, id } = req.body || {}
      if (!id) return res.status(400).json({ error: 'Identifiant requis' })
      if (action === 'delete_testimonial') {
        await deleteOrganicTestimonial(id)
      } else {
        await deleteOrganicPost(id)
      }
      const payload = await buildFullPayload(allowMargins)
      return res.status(200).json(payload)
    }

    res.setHeader('Allow', ['GET', 'POST', 'PATCH', 'DELETE'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  } catch (error) {
    console.error('API Organic Error:', error)
    return res.status(400).json({ error: error.message || 'Erreur studio organique' })
  }
}
