'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

// Maksimal 2 jam idle untuk sesi presensi
const IDLE_TIMEOUT_MS = 2 * 60 * 60 * 1000
const IDLE_TIMEOUT_SEC = Math.floor(IDLE_TIMEOUT_MS / 1000)

// Batas minimal tulis ulang storage/cookie agar tidak membebani browser saat scroll
const ACTIVITY_THROTTLE_MS = 15 * 1000

const LAST_ACTIVITY_COOKIE = 'presensi_last_activity'
const LAST_ACTIVITY_STORAGE_KEY = 'presensi_last_activity'

function updateActivityTimestamp(timestamp: number) {
  try {
    localStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, String(timestamp))
  } catch {
    // Abaikan jika storage diblokir/penuh
  }

  const secureFlag =
    typeof window !== 'undefined' && window.location.protocol === 'https:'
      ? '; Secure'
      : ''

  document.cookie = `${LAST_ACTIVITY_COOKIE}=${timestamp}; Max-Age=${IDLE_TIMEOUT_SEC}; Path=/; SameSite=Lax${secureFlag}`
}

export default function SessionTimeout() {
  const router = useRouter()

  useEffect(() => {
    const supabase = createClient()
    let timeoutId: ReturnType<typeof setTimeout> | undefined
    let hasSession = false
    let lastWriteAt = 0
    let isSigningOut = false

    const clearTimeoutAndActivity = () => {
      if (timeoutId) {
        clearTimeout(timeoutId)
        timeoutId = undefined
      }
      try {
        localStorage.removeItem(LAST_ACTIVITY_STORAGE_KEY)
      } catch {
        // Abaikan jika storage diblokir
      }
      document.cookie = `${LAST_ACTIVITY_COOKIE}=; Max-Age=0; Path=/; SameSite=Lax`
    }

    const signOutForInactivity = async () => {
      if (isSigningOut) return
      isSigningOut = true
      clearTimeoutAndActivity()
      await supabase.auth.signOut()
      router.replace('/login')
      router.refresh()
    }

    const scheduleTimeout = () => {
      if (timeoutId) {
        clearTimeout(timeoutId)
        timeoutId = undefined
      }
      if (!hasSession || isSigningOut) return

      const rawLastActivity = localStorage.getItem(LAST_ACTIVITY_STORAGE_KEY)
      const lastActivity = Number(rawLastActivity)

      // Jika timestamp belum ada/kosong, inisialisasi ulang alih-alih langsung logout
      if (!rawLastActivity || Number.isNaN(lastActivity) || lastActivity <= 0) {
        const now = Date.now()
        updateActivityTimestamp(now)
        lastWriteAt = now
        timeoutId = setTimeout(() => void signOutForInactivity(), IDLE_TIMEOUT_MS)
        return
      }

      const elapsed = Date.now() - lastActivity
      const remaining = IDLE_TIMEOUT_MS - elapsed

      if (remaining <= 0) {
        void signOutForInactivity()
        return
      }

      timeoutId = setTimeout(() => void signOutForInactivity(), remaining)
    }

    const handleActivity = () => {
      if (!hasSession || isSigningOut) return
      const now = Date.now()
      if (now - lastWriteAt < ACTIVITY_THROTTLE_MS) return

      lastWriteAt = now
      updateActivityTimestamp(now)
      scheduleTimeout()
    }

    const handleStorage = (event: StorageEvent) => {
      if (event.key !== LAST_ACTIVITY_STORAGE_KEY || !hasSession) return
      if (!event.newValue) {
        clearTimeoutAndActivity()
        return
      }
      scheduleTimeout()
    }

    const initialize = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession()

      hasSession = Boolean(session)
      if (!hasSession) return

      const existing = localStorage.getItem(LAST_ACTIVITY_STORAGE_KEY)
      if (!existing) {
        const now = Date.now()
        updateActivityTimestamp(now)
        lastWriteAt = now
      }
      scheduleTimeout()
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      hasSession = Boolean(session)
      if (hasSession) {
        isSigningOut = false
        if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION') {
          const now = Date.now()
          updateActivityTimestamp(now)
          lastWriteAt = now
        }
        scheduleTimeout()
      } else {
        clearTimeoutAndActivity()
      }
    })

    const activityEvents = ['mousedown', 'keydown', 'touchstart', 'scroll'] as const
    activityEvents.forEach((event) =>
      window.addEventListener(event, handleActivity, { passive: true })
    )
    window.addEventListener('storage', handleStorage)

    void initialize()

    return () => {
      subscription.unsubscribe()
      if (timeoutId) clearTimeout(timeoutId)
      activityEvents.forEach((event) =>
        window.removeEventListener(event, handleActivity)
      )
      window.removeEventListener('storage', handleStorage)
    }
  }, [router])

  return null
}
