import { Capacitor } from '@capacitor/core'
import { TextToSpeech } from '@capacitor-community/text-to-speech'

export const isApp = Capacitor.isNativePlatform()
// In a browser the dev server forwards /api. The Android app needs the laptop's address.
let server = ''
try { server = localStorage.server || '' } catch { /* blocked */ }
if (isApp && !server) server = 'http://10.0.2.2:8000'   // the laptop, seen from the Android emulator
export const getServer = () => server
export function setServer(url) {
  server = url.trim().replace(/\/+$/, '')
  try { localStorage.server = server } catch { /* blocked */ }
}
export const url = path => server + '/api' + path

export const auth = { session: null }   // shared by the car and ESP32 tabs
export async function api(path, body, headers = {}) {
  const res = await fetch(url(path), body === undefined ? { headers } : {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw Object.assign(new Error(data.detail || 'Server not reachable'), { status: res.status })
  return data
}
export function say(text) {
  if (isApp) TextToSpeech.speak({ text, lang: 'en-IN' }).catch(() => {})
  else window.speechSynthesis?.speak(new SpeechSynthesisUtterance(text))
}
