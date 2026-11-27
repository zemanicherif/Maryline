import './globals.css'

export const metadata = {
  title: 'MARYLINE · Gestion des prospects',
  description: 'Suivi commercial de MARYLINE',
}

export default function RootLayout({ children }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  )
}