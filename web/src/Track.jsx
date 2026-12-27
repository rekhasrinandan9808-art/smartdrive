// Location track drawn without map tiles: blue = logged online, orange = stored while offline.
import { useEffect, useRef } from 'react'

export default function Track({ points }) {
  const canvas = useRef()
  useEffect(() => {
    const m = canvas.current.getContext('2d'), w = 480, h = 320
    m.clearRect(0, 0, w, h); m.strokeStyle = '#cfe3f5'; m.lineWidth = 1
    for (let i = 0; i < w; i += 40) { m.beginPath(); m.moveTo(i, 0); m.lineTo(i, h); m.stroke() }
    for (let j = 0; j < h; j += 40) { m.beginPath(); m.moveTo(0, j); m.lineTo(w, j); m.stroke() }
    if (!points.length) return
    const k = Math.cos((points[0].lat * Math.PI) / 180)
    const xs = points.map(p => p.lng * 111320 * k), ys = points.map(p => p.lat * 111320)
    const mid = a => (Math.min(...a) + Math.max(...a)) / 2, size = a => Math.max(...a) - Math.min(...a)
    const scale = h / (Math.max(80, size(xs), size(ys)) * 1.3)
    const at = i => [w / 2 + (xs[i] - mid(xs)) * scale, h / 2 - (ys[i] - mid(ys)) * scale]
    m.lineWidth = 4; m.lineCap = 'round'
    for (let i = 1; i < points.length; i++) {
      m.strokeStyle = points[i].offline ? '#f08a24' : '#1f86d0'
      m.beginPath(); m.moveTo(...at(i - 1)); m.lineTo(...at(i)); m.stroke()
    }
    m.fillStyle = '#14284b'; m.beginPath(); m.arc(...at(points.length - 1), 7, 0, 7); m.fill()
  }, [points])
  return <canvas ref={canvas} width="480" height="320" className="scene" />
}
