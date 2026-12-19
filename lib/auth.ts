export const ADMIN_COOKIE = 'admin_session'
export const ADMIN_SESSION_SECONDS = 8 * 60 * 60

const encoder = new TextEncoder()

function secret() {
  const s = process.env.AUTH_SECRET
  if (!s || s.length < 32) throw new Error('AUTH_SECRET ortam değişkeni en az 32 karakter olmalı')
  return s
}

async function hmac(value: string) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret()), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
  ])
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(value)))
  return btoa(String.fromCharCode(...sig)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

async function sign(value: string) {
  return value + '.' + (await hmac(value))
}

async function unsign(token: string | undefined): Promise<string | null> {
  const i = token?.lastIndexOf('.') ?? -1
  if (i < 1) return null
  const value = token!.slice(0, i)
  try {
    return safeEqual(token!.slice(i + 1), await hmac(value)) ? value : null
  } catch (err) {
    console.error(err)
    return null
  }
}

export async function checkAdminPassword(password: unknown) {
  const expected = process.env.ADMIN_PASSWORD
  if (!expected || typeof password !== 'string') return false
  return safeEqual(await hmac('pw:' + password), await hmac('pw:' + expected))
}

export async function createAdminSession(now = Date.now()) {
  return sign('admin:' + (now + ADMIN_SESSION_SECONDS * 1000))
}

export async function isAdminSession(token: string | undefined) {
  const value = await unsign(token)
  return !!value?.startsWith('admin:') && Number(value.slice(6)) > Date.now()
}

export async function isAdminRequest(req: { cookies: { get(name: string): { value: string } | undefined } }) {
  return isAdminSession(req.cookies.get(ADMIN_COOKIE)?.value)
}

export async function signCustomerId(id: number, sessionId?: string) {
  return sign('customer:' + id + (sessionId ? ':' + sessionId : ''))
}

export async function orderOwner(token: string | undefined) {
  const value = await unsign(token)
  if (!value?.startsWith('customer:')) return null
  const [, id, sessionId] = value.split(':')
  return { customerId: Number(id), sessionId: sessionId ?? null }
}

export async function customerIdFrom(token: string | undefined) {
  return (await orderOwner(token))?.customerId ?? null
}
