// The signed-in account (Supabase Auth, over plain HTTPS: no extra library).
// The server's answer is remembered, so the first request after opening the app is already signed.
let config = { login: false }, renewing = null
try { config = JSON.parse(localStorage.accountConfig) || config } catch { /* first run */ }
export const setConfig = c => {
  config = c
  try { localStorage.accountConfig = JSON.stringify(c) } catch { /* blocked */ }
}
export const loginOn = () => config.login

export function session() { try { return JSON.parse(localStorage.account) || null } catch { return null } }
function keep(s) {
  try { s ? localStorage.account = JSON.stringify(s) : localStorage.removeItem('account') } catch { /* blocked */ }
}
export function signOut() {
  keep(null)
  try { localStorage.removeItem('vehicle'); localStorage.removeItem('vehicleSkipped') } catch { /* blocked */ }
  dispatchEvent(new Event('account'))
}

async function supabase(path, body) {
  const res = await fetch(config.url + '/auth/v1/' + path, {
    method: 'POST', headers: { apikey: config.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw Object.assign(new Error(data.msg || data.error_description || 'Login failed'), { status: res.status })
  if (data.access_token) {
    keep({ email: data.user?.email, access: data.access_token, refresh: data.refresh_token, expires: Date.now() / 1000 + data.expires_in })
    dispatchEvent(new Event('account'))
  }
  return data
}
export const signIn = (email, password) => supabase('token?grant_type=password', { email, password })
export const signUp = (email, password) => supabase('signup', { email, password })

// Header that proves to our server who is signed in. Renews an old token first.
export async function accountHeader() {
  let s = session()
  if (!s) return {}
  if (s.expires < Date.now() / 1000 + 60) {
    renewing ||= supabase('token?grant_type=refresh_token', { refresh_token: s.refresh })
      .catch(e => { if (e.status === 400 || e.status === 401) signOut() })
      .finally(() => { renewing = null })
    await renewing
    s = session()
  }
  return s ? { 'X-Account': s.access } : {}
}

// Google sign-in happens in the phone's own browser, which then returns to the app.
// A one-time secret (PKCE) means another app cannot use the returned code.
const APP_LINK = 'com.nexgen.smartdrive://login'
const base64url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
export async function googleSignIn(inApp) {
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(48)))
  const challenge = base64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)))
  localStorage.verifier = verifier
  const back = encodeURIComponent(inApp ? APP_LINK : location.origin + '/')
  location.href = `${config.url}/auth/v1/authorize?provider=google&redirect_to=${back}&code_challenge=${challenge}&code_challenge_method=s256`
}
export async function finishGoogle(link) {
  const params = new URL(link).searchParams, code = params.get('code'), verifier = localStorage.verifier
  if (params.get('error_description')) throw new Error(params.get('error_description'))
  if (!code || !verifier) return
  localStorage.removeItem('verifier')
  await supabase('token?grant_type=pkce', { auth_code: code, code_verifier: verifier })
}
