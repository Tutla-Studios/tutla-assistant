import { type NextRequest, NextResponse } from 'next/server'
import { siteUrl } from '@/lib/site/urls'

export async function GET(request: NextRequest) {
  // Not request.url: behind a proxy that holds the server's own address, not the public one.
  const target = new URL(`${siteUrl()}/api/auth/callback/tutla`)
  target.search = request.nextUrl.search
  return NextResponse.redirect(target)
}
