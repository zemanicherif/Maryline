import Head from 'next/head'
import { SidebarProvider } from '../lib/sidebar-context'
import { TeamSessionProvider } from '../lib/team-session-context'
import '../app/globals.css'

export default function App({ Component, pageProps }) {
  return (
    <SidebarProvider>
      <TeamSessionProvider>
        <Head>
          <title>MARYLINE · CRM Commercial & Assistant IA</title>
          <meta name="viewport" content="width=device-width, initial-scale=1" />
        </Head>
        <div className="liquid-glass-shell min-h-screen relative z-10">
          <Component {...pageProps} />
        </div>
      </TeamSessionProvider>
    </SidebarProvider>
  )
}
