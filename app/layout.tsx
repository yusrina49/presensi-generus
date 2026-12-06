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
    <html lang="id" className="h-full bg-[#F0F9FF]">
      <body
        className={`${inter.className} h-full antialiased text-[#0F172A] bg-[#F0F9FF] selection:bg-emerald-200/70 selection:text-[#065F46]`}
      >
        <SessionTimeout />
        {children}
      </body>
    </html>
  )
}
