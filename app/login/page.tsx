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
    <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-4xl bg-white rounded-2xl shadow-lg border border-slate-200/80 overflow-hidden grid grid-cols-1 md:grid-cols-2">
        
        {/* Sisi Kiri: Kalimat Selamat Datang & Identitas (Desktop) */}
        <div className="hidden md:flex flex-col justify-between bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-800 p-9 text-white relative overflow-hidden">
          <div className="absolute -top-16 -left-16 w-48 h-48 bg-white/10 rounded-full blur-2xl" />
          <div className="absolute -bottom-16 -right-16 w-56 h-56 bg-blue-400/20 rounded-full blur-2xl" />

          <div className="relative z-10">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-xs font-medium mb-6">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              Presensi Generus Tamantirto
            </span>

            <h2 className="text-3xl font-bold leading-tight mb-3">
              Selamat datang kembali
            </h2>
            <p className="text-sm text-blue-100 leading-relaxed">
              Masuk untuk mengelola presensi kegiatan, data generus, dan rekapitulasi kehadiran dengan lebih cepat dan rapi.
            </p>
          </div>

          <div className="relative z-10 pt-6 border-t border-white/15 text-xs text-blue-200">
            Panel Admin &bull; Generus Tamantirto
          </div>
        </div>

        {/* Sisi Kanan: Form Login */}
        <div className="p-6 sm:p-9 flex flex-col justify-center">
          <div className="mb-5">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-blue-600 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Kembali ke Beranda
            </Link>
          </div>

          <div className="mb-6">
            <p className="md:hidden text-xs font-semibold uppercase tracking-wider text-blue-600 mb-1">
              Selamat datang kembali
            </p>
            <div className="flex items-center gap-3 mb-2">
              <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-800">
                  Login Admin Presensi
                </h1>
              </div>
            </div>
            <p className="text-sm text-slate-500">
              Masuk untuk mengelola presensi generus
            </p>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleLogin} noValidate className="space-y-4">
            {/* Username */}
            <div>
              <label
                htmlFor="username"
                className="block text-sm font-medium text-slate-700 mb-1"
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
                  className={`w-full pl-10 pr-3.5 py-2.5 border rounded-xl text-sm text-stone-800 outline-none transition focus:ring-2 ${
                    usernameError
                      ? 'border-red-500 focus:ring-red-500/30 bg-red-50/30'
                      : 'border-slate-300 focus:ring-blue-500 focus:border-blue-500 bg-slate-50/50 focus:bg-white'
                  }`}
                  placeholder="Masukkan username (contoh: admin)"
                  autoComplete="username"
                />
              </div>
              {usernameError && (
                <p className="mt-1 text-xs text-red-600">{usernameError}</p>
              )}
            </div>

            {/* Password + Toggle Lihat/Sembunyikan */}
            <div>
              <label
                htmlFor="password"
                className="block text-sm font-medium text-slate-700 mb-1"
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
                  className={`w-full pl-10 pr-11 py-2.5 border rounded-xl text-sm text-stone-800 outline-none transition focus:ring-2 ${
                    passwordError
                      ? 'border-red-500 focus:ring-red-500/30 bg-red-50/30'
                      : 'border-slate-300 focus:ring-blue-500 focus:border-blue-500 bg-slate-50/50 focus:bg-white'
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
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 rounded-md transition"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
              {passwordError && (
                <p className="mt-1 text-xs text-red-600">{passwordError}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-blue-600 text-white rounded-xl font-medium hover:bg-blue-700 active:bg-blue-800 flex items-center justify-center gap-2 disabled:bg-gray-400 transition shadow-sm"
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
