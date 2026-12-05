import { NextResponse, type NextRequest } from 'next/server'
import { createServerClient } from '@supabase/ssr'

const IDLE_TIMEOUT_MS = 60 * 60 * 1000 // 60 menit (ubah sesuai kebutuhan)
const LAST_ACTIVITY_COOKIE = 'presensi_last_activity'

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({
    request: { headers: request.headers },
  })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const {
    data: { user },
  } = await supabase.auth.getUser()

  const isAdminRoute = request.nextUrl.pathname.startsWith('/admin')

  if (isAdminRoute) {
    if (!user) {
      return NextResponse.redirect(new URL('/login', request.url))
    }

    const now = Date.now()
    const rawLastActivity = request.cookies.get(LAST_ACTIVITY_COOKIE)?.value
    const lastActivity = rawLastActivity ? Number(rawLastActivity) : NaN

    // Jika cookie belum ada, anggap aktivitas baru dimulai (bukan langsung dianggap idle)
    const isIdle =
      typeof lastActivity === 'number' &&
      !Number.isNaN(lastActivity) &&
      now - lastActivity >= IDLE_TIMEOUT_MS

    if (isIdle) {
      const redirectResponse = NextResponse.redirect(new URL('/login', request.url))
      redirectResponse.cookies.delete(LAST_ACTIVITY_COOKIE)
      return redirectResponse
    }

    response.cookies.set(LAST_ACTIVITY_COOKIE, String(now), {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: Math.floor(IDLE_TIMEOUT_MS / 1000),
    })
  }

  return response
}

export const config = {
  matcher: ['/admin/:path*'],
}
