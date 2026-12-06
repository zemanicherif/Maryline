import OwnerSetupScreen from '../components/OwnerSetupScreen'
import { setClientSessionToken } from '../lib/client-auth'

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
    if (data.sessionToken) {
      setClientSessionToken(data.sessionToken)
    }

    window.location.assign('/')
  }

  return <OwnerSetupScreen onSetup={createWorkspace} replaceDemo />
}
