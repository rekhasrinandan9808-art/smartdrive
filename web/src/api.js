import { Capacitor } from '@capacitor/core'
import { TextToSpeech } from '@capacitor-community/text-to-speech'
import { accountHeader, signOut, session } from './account.js'
import { SERVER } from './config.js'

export const isApp = Capacitor.isNativePlatform()
// In a browser the dev server forwards /api. The Android app needs the laptop's address.
let server = ''
try { server = (isApp && (localStorage.serverOverride || SERVER)) || localStorage.server || '' } catch { /* blocked */ }
if (isApp && !server) server = 'https://smartdrive-b6xy.onrender.com'   // the laptop, seen from the Android emulator
export const getServer = () => server
export function setServer(url) {
  server = url.trim().replace(/\/+$/, '')
  try {
    localStorage.server = server
    server && server !== SERVER ? localStorage.serverOverride = server : localStorage.removeItem('serverOverride')
  } catch { /* blocked */ }
  if (!server) server = SERVER
}
export const url = path => server + '/api' + path

export const auth = { session: null }   // shared by the car and ESP32 tabs
export async function api(path, body, headers = {}) {
  const all = { ...headers, ...await accountHeader() }
  const res = await fetch(url(path), body === undefined ? { headers: all } : {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...all }, body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (data.detail === 'sign in required') {
    // Sign out only if the token refused is the current one. A late reply from before sign-in is ignored.
    if (all['X-Account'] && all['X-Account'] === session()?.access) signOut()
    else if (!session()) dispatchEvent(new Event('account'))
  }
  if (!res.ok) throw Object.assign(new Error(data.detail || 'Server not reachable'), { status: res.status })
  return data
}
export function say(text) {
  if (isApp) TextToSpeech.speak({ text, lang: 'en-IN' }).catch(() => {})
  else window.speechSynthesis?.speak(new SpeechSynthesisUtterance(text))
}
