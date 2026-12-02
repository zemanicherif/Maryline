import OwnerSetupScreen from '../components/OwnerSetupScreen'

export default function OwnerSetupPage() {
  async function createWorkspace(payload) {
    const response = await fetch('/api/auth/setup-owner', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const data = await response.json()
    if (!response.ok) {
      throw new Error(data.error || 'Impossible de créer l’espace propriétaire.')
    }

    window.location.assign('/')
  }

  return <OwnerSetupScreen onSetup={createWorkspace} replaceDemo />
}
