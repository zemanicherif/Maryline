'use client'

import { useState } from 'react'

export default function LeadForm({ onSubmit, onCancel, initialData = null }) {
  const [formData, setFormData] = useState(initialData || {
    nom: '',
    telephone: '',
    email: '',
    source: 'walk-in',
    statut: 'nouveau',
    montant_potentiel: '',
    notes: ''
  })

  const handleSubmit = (e) => {
    e.preventDefault()

    const leadData = {
      nom: formData.nom,
      telephone: formData.telephone,
      email: formData.email,
      source: formData.source,
      statut: formData.statut,
      montant_potentiel: parseFloat(formData.montant_potentiel) || 0,
      notes: formData.notes
    }

    onSubmit(leadData)
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 bg-white p-6 rounded-lg shadow-sm border border-gray-200">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label htmlFor="nom" className="block text-sm font-medium text-gray-700 mb-1">
            Nom complet *
          </label>
          <input
            type="text"
            id="nom"
            required
            value={formData.nom}
            onChange={(e) => setFormData({...formData, nom: e.target.value})}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            placeholder="Ex: Jean Dupont"
          />
        </div>

        <div>
          <label htmlFor="telephone" className="block text-sm font-medium text-gray-700 mb-1">
            Téléphone *
          </label>
          <input
            type="tel"
            id="telephone"
            required
            value={formData.telephone}
            onChange={(e) => setFormData({...formData, telephone: e.target.value})}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            placeholder="Ex: +221 77 123 45 67"
          />
        </div>

        <div>
          <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">
            Email
          </label>
          <input
            type="email"
            id="email"
            value={formData.email}
            onChange={(e) => setFormData({...formData, email: e.target.value})}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            placeholder="Ex: jean@email.com"
          />
        </div>

        <div>
          <label htmlFor="source" className="block text-sm font-medium text-gray-700 mb-1">
            Source *
          </label>
          <select
            id="source"
            required
            value={formData.source}
            onChange={(e) => setFormData({...formData, source: e.target.value})}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          >
            <option value="facebook">Facebook Ads</option>
            <option value="whatsapp">WhatsApp</option>
            <option value="walk-in">Boutique (Walk-in)</option>
          </select>
        </div>

        <div>
          <label htmlFor="statut" className="block text-sm font-medium text-gray-700 mb-1">
            Statut *
          </label>
          <select
            id="statut"
            required
            value={formData.statut}
            onChange={(e) => setFormData({...formData, statut: e.target.value})}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          >
            <option value="nouveau">Nouveau</option>
            <option value="interesse">Intéressé</option>
            <option value="essayage">Essayage</option>
            <option value="achat">Achat</option>
            <option value="inactif">Inactif</option>
          </select>
        </div>

        <div>
          <label htmlFor="montant_potentiel" className="block text-sm font-medium text-gray-700 mb-1">
            Montant potentiel (FCFA)
          </label>
          <input
            type="number"
            id="montant_potentiel"
            min="0"
            step="100"
            value={formData.montant_potentiel}
            onChange={(e) => setFormData({...formData, montant_potentiel: e.target.value})}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            placeholder="0"
          />
        </div>
      </div>

      <div>
        <label htmlFor="notes" className="block text-sm font-medium text-gray-700 mb-1">
          Notes
        </label>
        <textarea
          id="notes"
          rows={3}
          value={formData.notes}
          onChange={(e) => setFormData({...formData, notes: e.target.value})}
          className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          placeholder="Préférences, tailles, remarques..."
        />
      </div>

      <div className="flex justify-end gap-3 pt-4">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 transition-colors"
          >
            Annuler
          </button>
        )}
        <button
          type="submit"
          className="px-6 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors"
        >
          {initialData ? 'Mettre à jour' : 'Ajouter'}
        </button>
      </div>
    </form>
  )
}