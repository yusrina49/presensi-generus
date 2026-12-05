'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import {
  ArrowLeft,
  LogIn,
  Lock,
  User,
  Eye,
  EyeOff,
  AlertCircle,
} from 'lucide-react'

export default function LoginPage() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [usernameError, setUsernameError] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [loading, setLoading] = useState(false)

  const router = useRouter()
  const supabase = createClient()

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg('')
    setUsernameError('')
    setPasswordError('')

    const cleanUsername = username.trim().toLowerCase()
    let hasFieldError = false

    if (!cleanUsername) {
      setUsernameError('Username wajib diisi.')
      hasFieldError = true
    }

    if (!password) {
      setPasswordError('Password wajib diisi.')
      hasFieldError = true
    }

    if (hasFieldError) {
      setErrorMsg('Lengkapi username dan password terlebih dahulu.')
      return
    }

    setLoading(true)

    // Ubah username menjadi format email tiruan di balik layar
    const formattedEmail = `${cleanUsername}@presensi.local`

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: formattedEmail,
        password,
      })

      if (error) {
        const msg = error.message.toLowerCase()
        if (msg.includes('fetch') || msg.includes('network')) {
          setErrorMsg('Koneksi terputus. Periksa jaringan internet lalu coba lagi.')
        } else {
          setErrorMsg('Username atau password salah. Pastikan penulisan sudah benar.')
          setPasswordError('Periksa kembali password Anda.')
        }
        setLoading(false)
      } else {
        router.push('/admin/scan')
        router.refresh()
      }
    } catch {
      setErrorMsg('Terjadi kendala saat menghubungkan ke sistem. Coba lagi.')
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-4xl bg-slate-900 rounded-2xl shadow-2xl border border-slate-800 overflow-hidden grid grid-cols-1 md:grid-cols-2">
        
        {/* Sisi Kiri: Kalimat Selamat Datang & Identitas (Desktop) */}
        <div className="hidden md:flex flex-col justify-between bg-gradient-to-br from-blue-950 via-slate-900 to-emerald-950 p-9 text-white relative overflow-hidden border-r border-slate-800">
          <div className="absolute -top-16 -left-16 w-48 h-48 bg-emerald-500/15 rounded-full blur-2xl" />
          <div className="absolute -bottom-16 -right-16 w-56 h-56 bg-blue-500/20 rounded-full blur-2xl" />

          <div className="relative z-10">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-xs font-medium mb-6">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              Presensi Generus Tamantirto
            </span>

            <h2 className="text-3xl font-bold leading-tight mb-3 text-white">
              Selamat datang kembali
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Masuk untuk mengelola presensi kegiatan, data generus, dan rekapitulasi kehadiran dengan lebih cepat dan rapi.
            </p>
          </div>

          <div className="relative z-10 pt-6 border-t border-slate-800 text-xs text-slate-400">
            Panel Admin &bull; Generus Tamantirto 2026
          </div>
        </div>

        {/* Sisi Kanan: Form Login */}
        <div className="p-6 sm:p-9 flex flex-col justify-center bg-slate-900">
          <div className="mb-5">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-400 hover:text-emerald-400 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Kembali ke Beranda
            </Link>
          </div>

          <div className="mb-6">
            <p className="md:hidden text-xs font-semibold uppercase tracking-wider text-emerald-400 mb-1">
              Selamat datang kembali
            </p>
            <div className="flex items-center gap-3 mb-2">
              <div className="p-2.5 bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 rounded-xl">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-white">
                  Login Admin Presensi
                </h1>
              </div>
            </div>
            <p className="text-sm text-slate-400">
              Masuk untuk mengelola presensi generus
            </p>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="mb-4 p-3 rounded-xl bg-red-950/60 border border-red-800/70 text-red-300 text-sm flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleLogin} noValidate className="space-y-4">
            {/* Username */}
            <div>
              <label
                htmlFor="username"
                className="block text-sm font-medium text-slate-300 mb-1"
              >
                Username
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="username"
                  type="text"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value)
                    if (usernameError) setUsernameError('')
                  }}
                  className={`w-full pl-10 pr-3.5 py-2.5 border rounded-xl text-sm text-white placeholder:text-slate-500 outline-none transition focus:ring-2 ${
                    usernameError
                      ? 'border-red-500 focus:ring-red-500/30 bg-red-950/30'
                      : 'border-slate-700 focus:ring-emerald-500 focus:border-emerald-500 bg-slate-950/70 focus:bg-slate-950'
                  }`}
                  placeholder="Masukkan username (contoh: admin)"
                  autoComplete="username"
                />
              </div>
              {usernameError && (
                <p className="mt-1 text-xs text-red-400">{usernameError}</p>
              )}
            </div>

            {/* Password + Toggle Lihat/Sembunyikan */}
            <div>
              <label
                htmlFor="password"
                className="block text-sm font-medium text-slate-300 mb-1"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value)
                    if (passwordError) setPasswordError('')
                  }}
                  className={`w-full pl-10 pr-11 py-2.5 border rounded-xl text-sm text-white placeholder:text-slate-500 outline-none transition focus:ring-2 ${
                    passwordError
                      ? 'border-red-500 focus:ring-red-500/30 bg-red-950/30'
                      : 'border-slate-700 focus:ring-emerald-500 focus:border-emerald-500 bg-slate-950/70 focus:bg-slate-950'
                  }`}
                  placeholder="••••••••"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={
                    showPassword ? 'Sembunyikan password' : 'Lihat password'
                  }
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-emerald-400 p-1 rounded-md transition"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
              {passwordError && (
                <p className="mt-1 text-xs text-red-400">{passwordError}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white rounded-xl font-medium flex items-center justify-center gap-2 disabled:bg-slate-700 disabled:text-slate-400 transition shadow-lg shadow-emerald-950/60"
            >
              <LogIn className="w-4 h-4" />
              {loading ? 'Memproses...' : 'Masuk Sistem'}
            </button>
          </form>
        </div>

      </div>
    </div>
  )
}
