// Part A: map, CarFit alert, RoadShadow reports, camera detection.
import { useEffect, useRef, useState } from 'react'
import MapView from './MapView.jsx'
import Icon from './icons.jsx'
import { api, say, url } from './api.js'
import { notify } from './toast.jsx'
import { accountHeader } from './account.js'
import { BODIES as CARS, myVehicle, clearanceOf } from './vehicle.js'

const START = [12.9716, 77.5946]
let reporter = 'device'
try {
  reporter = localStorage.reporter || (localStorage.reporter = 'device-' + Math.random().toString(36).slice(2, 8))
} catch { /* storage blocked */ }

function metres([a, b], [c, d]) {
  const x = (d - b) * Math.cos((a + c) * Math.PI / 360), y = c - a
  return Math.hypot(x, y) * 111195
}
export default function Road() {
  const [pos, setPos] = useState(START)
  const [hazards, setHazards] = useState([])
  const [mine, setMine] = useState(myVehicle)
  const [vehicle, setVehicle] = useState(() => (clearanceOf(myVehicle()) ? 'mine' : 'SUV'))
  useEffect(() => {
    const changed = () => { const v = myVehicle(); setMine(v); if (clearanceOf(v)) setVehicle('mine') }
    addEventListener('vehicle', changed)
    return () => removeEventListener('vehicle', changed)
  }, [])
  const [own, setOwn] = useState(() => { try { return +localStorage.clearance || 170 } catch { return 170 } })
  const clearance = vehicle === 'mine' ? clearanceOf(mine) : vehicle === 'custom' ? own : CARS[vehicle]
  const [speed, setSpeed] = useState(30)
  const [limit, setLimit] = useState(50)
  const [risk, setRisk] = useState(null)
  const [cam, setCam] = useState(false)
  const [note, setNoteText] = useState('Tap the map to move your car.')
  const setNote = (msg, kind = 'warn') => { setNoteText(msg); notify(msg, kind) }
  const [sign, setSign] = useState(null)
  const [open, setOpen] = useState(false)
  const [picked, setPicked] = useState(null)
  const video = useRef(), map = useRef(), posRef = useRef(pos), road = useRef(), sheet = useRef(), drag = useRef(null), dragged = useRef(false)
  posRef.current = pos

  // Keeps the map credit just above the card, whatever height the card is.
  useEffect(() => {
    const watch = new ResizeObserver(() => { if (!open && sheet.current) road.current?.style.setProperty('--sheet', sheet.current.offsetHeight + 'px') })
    watch.observe(sheet.current)
    return () => watch.disconnect()
  }, [open])

  const load = () => api('/hazards').then(setHazards).catch(e => setNote(e.message))
  useEffect(() => { load() }, [])

  const near = hazards
    .filter(h => h.status === 'open' && metres(pos, [h.lat, h.lng]) <= 150)
    .sort((a, b) => metres(pos, [a.lat, a.lng]) - metres(pos, [b.lat, b.lng]))[0]

  useEffect(() => {
    if (!near) return setRisk(null)
    let stale = false
    api('/risk', { clearance: Math.min(350, Math.max(80, clearance)), size: near.size, speed, limit }).then(r => !stale && setRisk(r)).catch(e => setNote(e.message))
    return () => { stale = true }
  }, [near?.id, near?.size, clearance, speed, limit])

  useEffect(() => {
    if (!risk) return
    say(`${risk.level} risk pothole ahead. Advisory speed ${risk.advisory}`)
    notify(`${risk.level.toUpperCase()} risk pothole ahead. Advisory speed ${risk.advisory} km/h`, { low: 'good', medium: 'warn', high: 'alert' }[risk.level])
  }, [near?.id, risk?.level, risk?.advisory])

  // Traffic signs: a speed-limit sign updates the legal limit used by the advisory.
  function onSign(name) {
    const n = +(name.match(/\d+/)?.[0] || 0)
    if (n >= 10 && n <= 120) setLimit(n)
    setSign(prev => { if (prev !== name) say(name.replace(/[_-]/g, ' ')); return name })
    notify('Traffic sign: ' + name.replace(/[_-]/g, ' '), name === 'stop' ? 'alert' : 'info')
  }

  const report = (size, at = posRef.current) =>
    api('/hazards', { lat: at[0], lng: at[1], size, reporter }).then(() => { notify(`Thanks! ${size} pothole reported`, 'good'); return load() }).catch(e => setNote(e.message))

  const locate = () => navigator.geolocation?.getCurrentPosition(
    p => { const at = [p.coords.latitude, p.coords.longitude]; setPos(at); map.current?.goTo(at) },
    () => setNote('Location not available. Tap the map instead.'))

  useEffect(() => {
    if (!cam) return
    let stream, timer, busy = false, off = false
    const canvas = document.createElement('canvas')
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: 'environment' } }).then(s => {
      if (off) return s.getTracks().forEach(t => t.stop())
      stream = s; video.current.srcObject = s
      timer = setInterval(() => {
        const v = video.current
        if (busy || !v?.videoWidth) return
        busy = true
        canvas.width = 640; canvas.height = 640 * v.videoHeight / v.videoWidth
        canvas.getContext('2d').drawImage(v, 0, 0, canvas.width, canvas.height)
        canvas.toBlob(async blob => {
          try {
            const res = await (await fetch(url('/detect'), { method: 'POST', body: blob, headers: await accountHeader() })).json()
            if (!res.model) setNote('No trained model yet. Use the report buttons (see README, phase 4).')
            else if (res.potholes.length) { setNote(`Pothole seen (${res.potholes[0].size})`, 'alert'); await report(res.potholes[0].size) }
            const seen = await (await fetch(url('/detect-signs'), { method: 'POST', body: blob, headers: await accountHeader() })).json()
            if (seen.signs?.length) onSign(seen.signs[0])
          } catch { setNote('Detection failed. Is the server running?') }
          busy = false
        }, 'image/jpeg', 0.7)
      }, 1000)
    }).catch(() => setNote('Camera blocked or not available.'))
    return () => { off = true; clearInterval(timer); stream?.getTracks().forEach(t => t.stop()) }
  }, [cam])

  const chosen = hazards.find(h => h.id === picked)
  const resolve = id => api(`/hazards/${id}/resolve`, {}).then(() => { notify('Marked as resolved', 'good'); return load() }).catch(e => setNote(e.message))
  // The handle works by tap or by sliding it up and down.
  const handle = {
    onPointerDown: e => { drag.current = e.clientY; dragged.current = false; e.currentTarget.setPointerCapture(e.pointerId) },
    onPointerUp: e => { const dy = e.clientY - drag.current; if (Math.abs(dy) > 24) { dragged.current = true; setOpen(dy < 0) } },
    onClick: () => { if (dragged.current) dragged.current = false; else setOpen(o => !o) },
  }

  return <div className="road" ref={road}>
    <MapView ref={map} start={START} pos={pos} hazards={hazards} onPick={at => { setPos(at); setPicked(null); setOpen(false) }} onSelect={setPicked}
      onError={() => setNote('The map did not load fully. Check the internet.')} />
    <div className="limit-sign" role="img" aria-label={`Speed limit ${limit}`}>{limit}</div>
    <div ref={sheet} className={'sheet' + (open ? ' open' : '')}>
      {!open && <button className="round locate" onClick={locate} aria-label="My location"><Icon name="locate" size={26} /></button>}
      <button className="grab" aria-expanded={open} {...handle}><i /><span>{open ? 'Show less' : 'CarFit, signs and camera'}</span></button>
      <div className="sheet-body">
        {chosen && <div className="chosen">
          <div><b>{chosen.size} pothole, {chosen.status}</b><br /><small>Confidence {Math.round(chosen.confidence * 100)}%</small></div>
          {chosen.status === 'open' && <button className="primary" onClick={() => resolve(chosen.id)}>Mark resolved</button>}
          <button className="round" onClick={() => setPicked(null)} aria-label="Close pothole details"><Icon name="close" size={18} /></button>
        </div>}
        {risk ? <div className={'alert ' + risk.level}>{risk.level.toUpperCase()} risk, score {risk.score}. Advisory speed {risk.advisory} km/h.</div>
          : <div className="alert clear">No reported pothole within 150 m.</div>}
        <div className="report" role="group" aria-label="Report a pothole here">
          <span>Report a pothole here</span>
          {['small', 'medium', 'large'].map(s => <button key={s} className={s} onClick={() => report(s)}>{s}</button>)}
        </div>
        <small>No reports does not mean a road is safe.{cam && !open && ' Camera detection is on.'}</small>
        <div className="more" inert={!open}><div>
          <h2>CarFit (experimental)</h2>
          {clearanceOf(mine) && <button className={vehicle === 'mine' ? 'on' : ''} onClick={() => setVehicle('mine')}>My {mine.model || mine.make || 'car'}</button>}
          {[...Object.keys(CARS), 'custom'].map(v => <button key={v} className={v === vehicle ? 'on' : ''} onClick={() => setVehicle(v)}>{v === 'custom' ? 'Other car' : v}</button>)}
          {vehicle === 'custom' && <p>Your car's ground clearance (mm, see the manual): <input type="number" min="80" max="350" value={own} onChange={e => { setOwn(+e.target.value); try { localStorage.clearance = e.target.value } catch { /* blocked */ } }} /></p>}
          <p><small>Ground clearance used: {clearance} mm</small></p>
          <p>Speed: {speed} km/h<input type="range" min="0" max="80" aria-label="Speed" value={speed} onChange={e => setSpeed(+e.target.value)} /></p>
          <p>Legal limit: <input type="number" min="10" max="120" aria-label="Legal limit" value={limit} onChange={e => setLimit(+e.target.value || 50)} /></p>
          <h2>Traffic signs</h2>
          <button onClick={() => onSign('speed limit 30')}>Demo: 30 sign</button>
          <button onClick={() => onSign('speed limit 50')}>Demo: 50 sign</button>
          <button onClick={() => onSign('stop')}>Demo: stop sign</button>
          {sign && <p>Last sign: <b>{sign.replace(/[_-]/g, ' ')}</b></p>}
          <h2>Camera detection</h2>
          <button onClick={() => setCam(!cam)}>{cam ? 'Stop camera' : 'Start camera'}</button>
          {cam && <video ref={video} autoPlay playsInline muted />}
          <p><small>{note}</small></p>
        </div></div>
      </div>
    </div>
  </div>
}
