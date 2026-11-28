import { Html, Head, Main, NextScript } from 'next/document'

export default function Document() {
  return (
    <Html lang="fr">
      <Head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=Manrope:wght@400;500;600;700&family=Outfit:wght@500;600;700&display=swap"
          rel="stylesheet"
        />
        <meta name="description" content="Suivi commercial, pipeline prospects et relances clients — MARYLINE" />
      </Head>
      <body className="bg-[#dcdfe4]">
        <div
          aria-hidden="true"
          className="fixed inset-0 z-0 pointer-events-none overflow-hidden bg-[#dcdfe4]"
        >
          <img
            src="/assets/aistudio/image_b4b6f492.png"
            alt=""
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-[50%_46%] scale-[1.03] select-none"
          />
          <img
            src="/assets/aistudio/image_b4b6f492.png"
            alt=""
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-[76%_44%] -scale-x-100 scale-y-[1.08] opacity-75 blur-[6px] select-none [mask-image:radial-gradient(ellipse_at_12%_48%,black_0%,rgba(0,0,0,0.65)_30%,transparent_62%)]"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 14% 24%, rgba(255,255,255,0.45) 0%, transparent 42%), radial-gradient(circle at 82% 18%, rgba(167,243,208,0.22) 0%, transparent 48%)',
            }}
          />
        </div>
        <Main />
        <NextScript />
      </body>
    </Html>
  )
}
