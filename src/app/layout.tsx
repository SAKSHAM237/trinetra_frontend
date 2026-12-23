import type { Metadata, Viewport } from 'next'
import { Inter, JetBrains_Mono, Noto_Sans_Devanagari } from 'next/font/google'
import './globals.css'
import { GlobalShell } from '@/components/shell/GlobalShell'

const interSans = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
})

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
  display: 'swap',
})

const notoDevanagari = Noto_Sans_Devanagari({
  subsets: ['devanagari'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-hindi',
  display: 'swap',
})

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000')

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  colorScheme: 'light dark',
  themeColor: '#1E2420',
}

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: 'TRINETRA | Sovereign Cyber Safety & Scam Defense Console',
    template: '%s | TRINETRA',
  },
  description:
    'Check suspicious SMS or WhatsApp messages, verify links, spot edited photos or deepfake videos, check leaked data, and prepare cybercrime complaints (1930).',
  applicationName: 'TRINETRA',
  category: 'cybersecurity',
  keywords: [
    'TRINETRA',
    'scam checker',
    'phishing',
    'deepfake verifier',
    '1930 helpline',
    'cybercrime India',
    'BNS 2023',
    'BSA 2023',
  ],
  authors: [{ name: 'TRINETRA Cyber Defense' }],
  creator: 'TRINETRA Cyber Defense',
  publisher: 'TRINETRA',
  alternates: {
    canonical: '/',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  openGraph: {
    type: 'website',
    locale: 'en_IN',
    url: '/',
    siteName: 'TRINETRA',
    title: 'TRINETRA | Sovereign Cyber Safety & Scam Defense Console',
    description:
      'Free, privacy-first tools to detect SMS & WhatsApp scams, inspect deepfakes, strip photo GPS metadata, and draft BNS 2023 cybercrime complaints.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'TRINETRA | Sovereign Cyber Safety & Scam Defense Console',
    description:
      'Check suspicious links, spot AI deepfakes, remove hidden photo GPS data, and draft 1930 cybercrime complaints.',
  },
  formatDetection: {
    telephone: false,
  },
}

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${interSans.variable} ${jetbrainsMono.variable} ${notoDevanagari.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('trinetra-theme');if(t==='dark'){document.documentElement.classList.add('dark');document.documentElement.style.colorScheme='dark';}else{document.documentElement.classList.remove('dark');document.documentElement.style.colorScheme='light';}}catch(e){document.documentElement.classList.remove('dark');}})();`,
          }}
        />
      </head>
      <body className={`${interSans.className} antialiased bg-[#F7F6F2] text-[#1C201D] dark:bg-[#0D120F] dark:text-[#F1F5F3] transition-colors duration-200`}>
        <GlobalShell>{children}</GlobalShell>
      </body>
    </html>
  )
}
