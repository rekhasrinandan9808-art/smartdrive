// Part B: owner login, voice and button commands, anti-theft, offline queue.
import { useEffect, useRef, useState } from 'react'
import DriveView from './DriveView.jsx'
import Track from './Track.jsx'
import Health from './Health.jsx'
import Icon from './icons.jsx'
import { notify } from './toast.jsx'
import { api, say, isApp, auth as login_ } from './api.js'
import { SpeechRecognition } from '@capacitor-community/speech-recognition'

const WORDS = [
  [/open.*window/, 'open_window'], [/close.*window/, 'close_window'],
  [/unlock/, 'unlock_doors'], [/lock/, 'lock_doors'],
  [/(\bac\b|a\.c|air).*off|off.*(\bac\b|air)/, 'ac_off'], [/\bac\b|a\.c|air con|climate/, 'ac_on'],
]
const EFFECT = {
  open_window: { windowOpen: true }, close_window: { windowOpen: false },
  lock_doors: { locked: true }, unlock_doors: { locked: false }, ac_on: { ac: true }, ac_off: { ac: false },
}
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('')
const uid = () => hex(crypto.getRandomValues(new Uint8Array(12)))
async function sign(key, text) {
  const enc = new TextEncoder()
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(text)))
}
const stored = () => { try { return JSON.parse(localStorage.queue) || [] } catch { return [] } }

export default function Car() {
  const [auth, setAuth] = useState(login_.session)
  const [pin, setPin] = useState('')
  const [car, setCar] = useState({ windowOpen: false, locked: true, ac: false, speed: 0 })
  const [offline, setOffline] = useState(false)
  const [queue, setQueue] = useState(stored)
  const [events, setEvents] = useState([])
  const [text, setText] = useState('')
  const [note, setNoteText] = useState('Log in with the owner PIN.')
  const setNote = (msg, kind = 'warn') => { setNoteText(msg); notify(msg, kind) }
  const [asking, setAsking] = useState(false)
  const [gearShown, setGearShown] = useState('D')
  const known = useRef(null)
  const [listening, setListening] = useState(false)
  const sending = useRef(false)
  const [towed, setTowed] = useState(false)
  const [last, setLastText] = useState('')
  const setLast = (msg, kind = 'warn') => { setLastText(msg); notify(msg, kind) }
  const sim = useRef({ x: 0, y: 0, h: 0, speed: 0, cruise: 0, steer: 0, gear: 'D', keys: {}, stopping: false, towed: false })
  const envelope = useRef(null), offlineRef = useRef(false), authRef = useRef(auth)
  offlineRef.current = offline; authRef.current = auth
  useEffect(() => { login_.session = auth }, [auth])
  useEffect(() => { try { localStorage.queue = JSON.stringify(queue) } catch { /* blocked */ } }, [queue])

  const here = () => ({ lat: 12.9716 + sim.current.y / 111320, lng: 77.5946 + sim.current.x / (111320 * Math.cos(12.9716 * Math.PI / 180)) })
  const record = kind => setQueue(q => [...q, { id: uid(), kind, happened_at: Date.now() / 1000, ...here() }])
  const onTick = s => setCar(c => {
    const speed = Math.round(s.speed)
    return c.speed === speed ? c : { ...c, speed }
  })

  // Offline tracking: while the car moves, store a point every 2 s.
  const moving = car.speed > 0
  useEffect(() => {
    if (!moving) return
    const t = setInterval(() => record(offlineRef.current ? 'location-offline' : 'location'), 2000)
    return () => clearInterval(t)
  }, [moving])

  // Suspicious activity: the car moves without the owner driving it.
  useEffect(() => { sim.current.towed = towed; if (towed) { record('suspicious: car moved without owner'); notify('Suspicious movement: the car is being towed', 'alert') } }, [towed])

  // Losing the connection or the login: the simulator makes a controlled stop.
  useEffect(() => { if (offline || !auth) { sim.current.keys = {}; sim.current.stopping = true } }, [offline, auth])

  function press(name, down) {
    const s = sim.current
    if (down && (!authRef.current || offlineRef.current)) return setNote(authRef.current ? 'Car is offline. Phone driving is disabled.' : 'Log in first to drive the simulator.')
    s.keys[name] = down
    if (down) s.stopping = false
  }
  const gear = g => sim.current.speed < 1 ? (sim.current.gear = g, setGearShown(g), setNote(g === 'R' ? 'Reverse selected' : 'Forward selected', 'good')) : setNote('Stop before changing gear.')
  useEffect(() => {
    const map = { ArrowUp: 'accelerate', ArrowDown: 'brake', ArrowLeft: 'left', ArrowRight: 'right' }
    const key = down => e => { if (map[e.key] && e.target.tagName !== 'INPUT') { e.preventDefault(); press(map[e.key], down) } }
    const on = key(true), off = key(false)
    addEventListener('keydown', on); addEventListener('keyup', off)
    return () => { removeEventListener('keydown', on); removeEventListener('keyup', off) }
  }, [])
  const hold = name => ({
    onPointerDown: () => press(name, true), onPointerUp: () => press(name, false),
    onPointerLeave: () => press(name, false), onPointerCancel: () => press(name, false),
    onContextMenu: e => e.preventDefault(), className: 'hold',
  })

  // Security lab: each of these must be refused by the gateway.
  async function attack(kind) {
    if (!auth) return setLast('Log in first.')
    let body = envelope.current
    if (kind === 'replay' && !body) return setLast('Send one normal command first.')
    if (kind !== 'replay') {
      const ts = Math.floor(Date.now() / 1000) - (kind === 'expired' ? 60 : 0), nonce = uid()
      const signature = await sign(kind === 'forged' ? 'attacker-key' : auth.key, `open_window|${ts}|${nonce}`)
      body = { command: 'open_window', ts, nonce, signature, speed: 0 }
    }
    api('/command', body, head()).then(() => setLast(kind + ': ACCEPTED', 'alert')).catch(e => setLast(`${kind}: blocked (${e.message})`, 'good'))
  }

  const expired = e => { if (e.status === 401) setAuth(null); setNote(e.message) }
  const head = () => ({ 'X-Token': auth.token })

  async function flush() {
    if (!auth || offline || sending.current) return
    sending.current = true
    try {
      if (queue.length) {
        const { saved } = await api('/events', queue, head())
        setQueue(q => q.filter(e => !saved.includes(e.id)))
      }
      const list = await api('/events', undefined, head())
      // Pop a bubble for alerts that arrive while this screen is open.
      const fresh = list.filter(e => !e.kind.startsWith('location') && known.current && !known.current.has(e.id))
      known.current = new Set(list.map(e => e.id))
      fresh.forEach(e => notify('Alert received: ' + e.kind, 'alert'))
      setEvents(list)
    } catch (e) { expired(e) }
    sending.current = false
  }
  useEffect(() => { flush(); const t = setInterval(flush, 3000); return () => clearInterval(t) }, [auth, offline, queue])

  const login = () => api('/login', { pin }).then(a => { setAuth(a); setPin(''); setNote('This device is registered.', 'good') }).catch(e => setNote(e.message))

  async function run(command, confirmed = false) {
    if (!auth) return setNote('Log in first. Voice alone is not authentication.')
    if (offline) return setNote('Car is offline. Commands are not queued, for safety.')
    if (command === 'unlock_doors' && !confirmed) return setAsking(true)
    try {
      const ts = Math.floor(Date.now() / 1000), nonce = uid()
      const signature = await sign(auth.key, `${command}|${ts}|${nonce}`)
      const res = await api('/command', (envelope.current = { command, ts, nonce, signature, speed: car.speed }), head())
      setCar(c => ({ ...c, ...EFFECT[command] }))
      setNote('Done: ' + command.replace('_', ' ') + (res.hardware ? ' (sent to ESP32)' : ''), 'good'); say('Done')
    } catch (e) { expired(e) }
  }
  function phrase(p) {
    const found = WORDS.find(([re]) => re.test(p.toLowerCase()))
    found ? run(found[1]) : setNote(`Did not understand "${p}"`)
  }
  async function listen() {
    if (isApp) {                       // Android's own speech dialog
      try {
        await SpeechRecognition.requestPermissions()
        const { matches } = await SpeechRecognition.start({ language: 'en-IN', maxResults: 1, popup: true, partialResults: false })
        if (matches?.[0]) phrase(matches[0])
      } catch { setNote('Voice not available. Type the command instead.') }
      return
    }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SR) return setNote('Voice needs Chrome or Edge. Type the command instead.')
    const r = new SR(); r.lang = 'en-IN'
    r.onresult = e => phrase(e.results[0][0].transcript)
    r.onerror = e => setNote('Voice error: ' + e.error)
    r.onend = () => setListening(false)
    setListening(true); r.start()
  }
  const breakIn = () => {
    setCar(c => ({ ...c, locked: false }))
    record('theft_alert: door forced')
    setNote(offline ? 'Alert saved on the car. It will be sent on reconnect.' : 'Theft alert sent.', 'alert')
  }
  const alerts = events.filter(e => !e.kind.startsWith('location'))
  const trail = events.filter(e => e.kind.startsWith('location')).sort((a, b) => a.happened_at - b.happened_at).map(e => ({ ...e, offline: e.kind.endsWith('offline') }))
  const time = s => new Date(s * 1000).toLocaleTimeString()

  return <main>
    <section className="wide">
      <h2>Drive simulator</h2>
      <div className="drive-stage">
        <DriveView sim={sim} car={car} onTick={onTick} />
        <span className="badge">Digital twin (simulated)</span>
      </div>
      <div className="chips">
        <span className={car.locked ? '' : 'warm'}>Doors {car.locked ? 'locked' : 'unlocked'}</span>
        <span className={car.windowOpen ? 'warm' : ''}>Window {car.windowOpen ? 'open' : 'closed'}</span>
        <span className={car.ac ? 'cool' : ''}>AC {car.ac ? 'on' : 'off'}</span>
      </div>
      <div className="controls">
        <div className="steer">
          <button {...hold('left')} className="hold key" aria-label="Left"><Icon name="left" size={30} /></button>
          <button {...hold('right')} className="hold key" aria-label="Right"><Icon name="right" size={30} /></button>
        </div>
        <div className="pedals">
          <button {...hold('brake')} className="hold pedal brake"><Icon name="down" />Brake</button>
          <button {...hold('accelerate')} className="hold pedal go"><Icon name="up" />Accelerate</button>
        </div>
      </div>
      <div className="gearbar">
        <div className="segment">
          <button className={gearShown === 'D' ? 'on' : ''} aria-pressed={gearShown === 'D'} onClick={() => gear('D')}>Forward gear</button>
          <button className={gearShown === 'R' ? 'on' : ''} aria-pressed={gearShown === 'R'} onClick={() => gear('R')}>Reverse gear</button>
        </div>
        <button className="danger stop" onClick={() => { sim.current.keys = {}; sim.current.stopping = true }}>STOP</button>
      </div>
      <small>Hold to drive. Arrow keys also work. Capped at 40 km/h.</small>
    </section>
    <section>
      <h2>Voice and phone control</h2>
      {auth ? <p>Owner logged in. <button onClick={() => setAuth(null)}>Log out</button></p>
        : <p><input type="password" placeholder="Owner PIN" value={pin} onChange={e => setPin(e.target.value)} onKeyDown={e => e.key === 'Enter' && login()} /><button onClick={login}>Log in</button></p>}
      <button className={listening ? 'on' : ''} onClick={listen}>{listening ? 'Listening...' : 'Speak a command'}</button>
      <input placeholder='or type "open window"' value={text} onChange={e => setText(e.target.value)} onKeyDown={e => e.key === 'Enter' && phrase(text)} />
      <div>{Object.keys(EFFECT).map(c => <button key={c} onClick={() => run(c)}>{c.replace('_', ' ')}</button>)}</div>
      <p><small>{note}</small></p>
    </section>
    <section>
      <h2>Anti-theft</h2>
      <button className={offline ? 'on' : ''} onClick={() => setOffline(!offline)}>{offline ? 'Reconnect car' : 'Take car offline'}</button>
      <button onClick={breakIn}>Simulate break-in</button>
      <p>Waiting on the car: {queue.length}</p>
      <button className={towed ? 'on' : ''} onClick={() => setTowed(!towed)}>{towed ? 'Stop towing' : 'Simulate towing'}</button>
      <ul>{alerts.map(e => <li key={e.id}>{e.kind}<br /><small>happened {time(e.happened_at)}, received {time(e.synced_at)}</small></li>)}</ul>
    </section>
    <section>
      <h2>Location track</h2>
      <Track points={trail} />
      <small>{trail.length} points received. Orange points were stored while offline.</small>
    </section>
    <section>
      <h2>Security lab</h2>
      <p><small>Try to attack your own car. The gateway should refuse all three.</small></p>
      {['replay', 'expired', 'forged'].map(k => <button key={k} className="danger" onClick={() => attack(k)}>{k} attack</button>)}
      <p>{last}</p>
    </section>
    <Health moving={moving} />
    {asking && <div className="scrim" onClick={e => e.target === e.currentTarget && setAsking(false)}>
      <div className="popup" role="alertdialog" aria-label="Unlock the doors?">
        <h2>Unlock the doors?</h2>
        <div className="row"><button onClick={() => setAsking(false)}>Cancel</button><button className="primary" onClick={() => { setAsking(false); run('unlock_doors', true) }}>Unlock</button></div>
      </div>
    </div>}
  </main>
}
