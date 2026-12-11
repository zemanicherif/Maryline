import Head from 'next/head'
import { SidebarProvider } from '../lib/sidebar-context'
import { TeamSessionProvider, useTeamSession } from '../lib/team-session-context'
import { ThemeProvider } from '../lib/theme-context'
import '../app/globals.css'

function AppFrame({ Component, pageProps }) {
  const teamSession = useTeamSession()
  const brandTitle = teamSession?.boutiqueName
    ? `${teamSession.boutiqueName} · CRM Commercial & Mentor IA`
    : 'CRM Commercial & Mentor IA'

  return (
    <>
      <Head>
        <title>{brandTitle}</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>
      <div className="liquid-glass-shell min-h-screen relative z-10">
        <Component {...pageProps} />
      </div>
    </>
  )
}

export default function App({ Component, pageProps }) {
  return (
    <ThemeProvider>
      <SidebarProvider>
        <TeamSessionProvider>
          <AppFrame Component={Component} pageProps={pageProps} />
        </TeamSessionProvider>
      </SidebarProvider>
    </ThemeProvider>
  )
}
