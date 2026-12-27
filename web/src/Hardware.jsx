// ESP32 settings. Off by default, so the app runs with the simulator only.
import { useEffect, useState } from 'react'
import { api, auth } from './api.js'
import { notify } from './toast.jsx'

export default function Hardware() {
  const [c, setC] = useState({ enabled: false, address: '', key: '', pins: { window: 25, lock: 26, ac: 27 } })
  const [note, setNote] = useState('')
  const head = () => ({ 'X-Token': auth.session?.token || '' })
  useEffect(() => {
    if (!auth.session) return setNote('Log in on the "My car" tab first.')
    api('/esp32', undefined, head()).then(s => { setC({ ...s, key: '' }); setNote(s.has_key ? 'A key is saved.' : 'Not configured yet.') }).catch(e => setNote(e.message))
  }, [])
  const result = (msg, kind) => { setNote(msg); notify(msg, kind) }
  const save = () => api('/esp32', c, head()).then(() => result('Saved.', 'good')).catch(e => result(e.message, 'warn'))
  const test = () => { setNote('Testing...'); api('/esp32/status', undefined, head()).then(r => result(r.reply, 'good')).catch(e => result(e.message, 'warn')) }

  return <main><section>
    <h2>ESP32 module</h2>
    <p><label><input type="checkbox" checked={c.enabled} onChange={e => setC({ ...c, enabled: e.target.checked })} /> Send commands to the ESP32</label></p>
    <p>Board IP address<br /><input value={c.address} placeholder="192.168.1.50" onChange={e => setC({ ...c, address: e.target.value })} /></p>
    <p>Shared key (16+ characters)<br /><input type="password" value={c.key} placeholder="leave empty to keep" onChange={e => setC({ ...c, key: e.target.value })} /></p>
    {Object.keys(c.pins).map(n => <p key={n}>{n} pin <input type="number" value={c.pins[n]} onChange={e => setC({ ...c, pins: { ...c.pins, [n]: +e.target.value } })} /></p>)}
    <button onClick={save}>Save</button><button onClick={test}>Test connection</button>
    <p><small>{note}</small></p>
    <small>For a bench prototype with LEDs only, not a real car.</small>
  </section></main>
}
