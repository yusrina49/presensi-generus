import Link from 'next/link'
import { QrCode, ClipboardList, LogIn, Sparkles } from 'lucide-react'

const MENU_ITEMS = [
  {
    href: '/login',
    title: 'Portal Admin / Petugas',
    badge: 'Masuk',
    icon: LogIn,
    isPrimary: true,
  },
  {
    href: '/rekap',
    title: 'Lihat Rekap Kehadiran',
    badge: 'Publik',
    icon: ClipboardList,
    iconColor: 'text-teal-400',
    isPrimary: false,
  },
  {
    href: '/qrcode',
    title: 'Portal Kartu QR Code',
    badge: 'Cetak',
    icon: QrCode,
    iconColor: 'text-amber-400',
    isPrimary: false,
  },
]

export default function HomePage() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-900 via-slate-900 to-slate-950 flex flex-col justify-between text-slate-100 font-sans">
      {/* Header Identitas */}
      <header className="pt-8 sm:pt-12 text-center px-4">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold uppercase tracking-wider mb-4">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Sistem Kehadiran Digital</span>
        </div>
        <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white">
          GENERUS TAMANTIRTO
        </h1>
        <p className="text-slate-400 mt-2 text-sm sm:text-base max-w-md mx-auto">
          Portal Layanan Presensi, Kartu QR Code &amp; Rekapitulasi Data Kehadiran
        </p>
      </header>

      {/* Tombol Utama */}
      <main className="max-w-md w-full mx-auto px-4 py-6 sm:py-8">
        <div className="bg-slate-800/70 backdrop-blur-md rounded-2xl shadow-2xl p-6 sm:p-8 border border-slate-700/80 space-y-4">
          {MENU_ITEMS.map((item) => {
            const Icon = item.icon
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`w-full flex items-center justify-between p-4 rounded-xl font-semibold transition-all duration-200 transform hover:-translate-y-0.5 ${
                  item.isPrimary
                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-950/50'
                    : 'bg-slate-700/70 hover:bg-slate-700 text-slate-100 border border-slate-600 hover:border-slate-500'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className={`w-5 h-5 ${item.iconColor || ''}`} />
                  {item.title}
                </span>
                <span
                  className={`text-xs px-2.5 py-1 rounded-md ${
                    item.isPrimary
                      ? 'bg-emerald-700/70 text-emerald-100'
                      : 'bg-slate-800/90 text-slate-400'
                  }`}
                >
                  {item.badge}
                </span>
              </Link>
            )
          })}
        </div>
      </main>

      {/* Footer */}
      <footer className="pb-6 text-center text-xs text-slate-500">
        Generus Tamantirto {new Date().getFullYear()}
      </footer>
    </div>
  )
}
