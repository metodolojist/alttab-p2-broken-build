import { NextResponse, type NextRequest } from 'next/server'
import { isAdminRequest } from '@/lib/auth'

const PUBLIC_PATHS = ['/admin/login', '/api/admin/session']

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl
  if (PUBLIC_PATHS.includes(pathname) || (await isAdminRequest(req))) return NextResponse.next()
  if (pathname.startsWith('/api/')) return NextResponse.json({ error: 'Yetkisiz' }, { status: 401 })
  return NextResponse.redirect(new URL('/admin/login', req.url))
}

export const config = {
  matcher: ['/admin/:path*', '/api/admin/:path*'],
}
