'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { QrCode, Users, Calendar, ClipboardList, LogOut, ShieldCheck } from 'lucide-react'

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const supabase = createClient()

  const handleLogout = async () => {
    await supabase.auth.signOut()
    router.push('/')
    router.refresh()
  }

  const navItems = [
    { name: 'Scan / Manual', href: '/admin/scan', icon: QrCode },
    { name: 'Data Generus', href: '/admin/generus', icon: Users },
    { name: 'Data Acara', href: '/admin/acara', icon: Calendar },
    { name: 'Rekap Edit', href: '/admin/rekap-edit', icon: ClipboardList },
  ]

  return (
    <div className="min-h-screen w-full max-w-none bg-gradient-to-b from-[#F0F9FF] via-[#F4FAFD] to-[#ECFDF5]/60 flex flex-col font-sans text-[#0F172A]">
      {/* Header & Navbar Admin */}
      <header className="bg-white/95 backdrop-blur-md text-[#0F172A] shadow-2xs sticky top-0 z-50 border-b border-[#BAE6FD]">
        <div className="w-full max-w-none px-4 sm:px-6 lg:px-8">
          {/* Baris Atas: Branding, Navigasi & Tombol Logout */}
          <div className="flex items-center justify-between h-16 gap-3">
            <Link href="/" className="flex items-center gap-2.5 shrink-0">
              <div className="w-9 h-9 rounded-xl bg-[#ECFDF5] border border-emerald-200 flex items-center justify-center text-[#059669]">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div className="leading-none">
                <h1 className="font-bold text-sm sm:text-base tracking-tight text-[#0F172A] whitespace-nowrap">
                  GENERUS TAMANTIRTO
                </h1>
                <p className="text-[10px] text-[#047857] mt-1 tracking-wider uppercase font-semibold whitespace-nowrap">
                  Panel Admin
                </p>
              </div>
            </Link>

            {/* Navigasi Desktop */}
            <nav className="hidden lg:flex items-center gap-1.5">
              {navItems.map((item) => {
                const Icon = item.icon
                const isActive = pathname === item.href || pathname?.startsWith(`${item.href}/`)
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm whitespace-nowrap shrink-0 transition ${
                      isActive
                        ? 'bg-[#ECFDF5] text-[#047857] border border-emerald-300 font-semibold shadow-2xs'
                        : 'text-[#475569] font-medium border border-transparent hover:bg-[#F0F9FF] hover:text-[#0F172A]'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-[#059669]' : 'text-[#64748B]'
                      }`}
                    />
                    <span>{item.name}</span>
                  </Link>
                )
              })}
            </nav>

            {/* Logout Button */}
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition border border-rose-200 cursor-pointer"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>Logout</span>
            </button>
          </div>

          {/* Baris Bawah: Navigasi Khusus Tablet & HP */}
          <nav className="lg:hidden flex items-center overflow-x-auto py-2 gap-1.5 border-t border-sky-100">
            {navItems.map((item) => {
              const Icon = item.icon
              const isActive = pathname === item.href || pathname?.startsWith(`${item.href}/`)
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs whitespace-nowrap shrink-0 transition ${
                    isActive
                      ? 'bg-[#ECFDF5] text-[#047857] border border-emerald-300 font-semibold'
                      : 'text-[#475569] font-medium bg-[#F0F9FF] hover:bg-sky-100/70 hover:text-[#0F172A]'
                  }`}
                >
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isActive ? 'text-[#059669]' : 'text-[#64748B]'
                    }`}
                  />
                  <span>{item.name}</span>
                </Link>
              )
            })}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-none">{children}</main>

      {/* Footer */}
      <footer className="bg-white/80 border-t border-[#BAE6FD] py-4 text-center text-xs text-[#475569]">
        Generus Tamantirto 2026
      </footer>
    </div>
  )
}
