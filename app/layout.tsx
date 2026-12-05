import type { Metadata, Viewport } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'
import SessionTimeout from './session-timeout'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  title: 'Presensi Generus Tamantirto',
  description: 'Sistem Pengelolaan Kehadiran & Data Generus',
  manifest: '/manifest.json',
  icons: {
    icon: '/icon.svg',
    apple: '/icon.svg',
  },
}

export const viewport: Viewport = {
  themeColor: '#059669',
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="id" className="h-full bg-slate-950">
      <body
        className={`${inter.className} h-full antialiased text-slate-100 bg-slate-950 selection:bg-emerald-500/30 selection:text-emerald-200`}
      >
        <SessionTimeout />
        {children}
      </body>
    </html>
  )
}
