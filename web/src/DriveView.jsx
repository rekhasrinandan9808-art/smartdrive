// Chase-view simulator (adapted from the team's AEGIS Drive AI project). sim is a shared ref.
import { useEffect, useRef } from 'react'

const W = 720, H = 480, F = 430, HZ = H * 0.36, BS = 30, MAX = 40
const rnd = (a, b) => Math.abs((Math.sin(a * 12.9898 + b * 78.233) * 43758.5453) % 1)

export function step(s, dt) {
  const k = s.keys
  const target = s.towed ? 10 : k.brake || s.stopping ? 0 : k.accelerate ? MAX : s.cruise
  const rate = k.brake || s.stopping ? 30 : 14
  s.speed += Math.max(-rate * dt, Math.min(rate * dt, target - s.speed))
  if (!k.accelerate) s.cruise = k.brake || s.stopping ? s.speed : Math.max(0, s.cruise - 3 * dt)
  else s.cruise = s.speed
  if (s.stopping && s.speed < 0.1) s.stopping = false
  const steer = (k.right ? 1 : 0) - (k.left ? 1 : 0)
  s.steer += (steer - s.steer) * Math.min(1, dt * 8)
  const v = (s.speed / 3.6) * (s.gear === 'R' ? -1 : 1)
  s.h += s.steer * v * 0.12 * dt
  s.x += v * Math.sin(s.h) * dt
  s.y += v * Math.cos(s.h) * dt
}

function draw(c, s, car) {
  const sn = Math.sin(s.h), cs = Math.cos(s.h), cx = s.x - sn * 6, cy = s.y - cs * 6
  const P = (x, y, z) => {
    const dx = x - s.x, dy = y - s.y, d = dx * sn + dy * cs + 6, r = dx * cs - dy * sn
    return d < 0.8 ? null : [W / 2 + (r * F) / d, HZ + ((3 - z) * F) / d]
  }
  const g = c.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, '#8fd3ff'); g.addColorStop(0.36, '#fff1cf'); g.addColorStop(0.361, '#c4eecb'); g.addColorStop(1, '#a3dcb6')
  c.fillStyle = g; c.fillRect(0, 0, W, H)
  const x0 = Math.floor((s.x - 130) / BS), x1 = Math.ceil((s.x + 130) / BS)
  const y0 = Math.floor((s.y - 130) / BS), y1 = Math.ceil((s.y + 130) / BS)
  const points = (ax, ay, bx, by) => {
    const out = []
    for (let i = 0; i <= 80; i++) { const p = P(ax + ((bx - ax) * i) / 80, ay + ((by - ay) * i) / 80, 0); if (p) out.push(p) }
    return out
  }
  const path = list => { c.beginPath(); list.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))) }
  const roads = []
  for (let k = x0; k <= x1; k++) roads.push([k * BS, s.y - 130, k * BS, s.y + 130, 6, 0])
  for (let k = y0; k <= y1; k++) roads.push([s.x - 130, k * BS, s.x + 130, k * BS, 0, 6])
  c.fillStyle = '#8796b0'
  for (const [ax, ay, bx, by, ox, oy] of roads) {
    const edge = points(ax - ox, ay - oy, bx - ox, by - oy).concat(points(ax + ox, ay + oy, bx + ox, by + oy).reverse())
    if (edge.length > 2) { path(edge); c.closePath(); c.fill() }
  }
  c.strokeStyle = '#ffd75e'; c.lineWidth = 2.5
  for (const [ax, ay, bx, by] of roads) { path(points(ax, ay, bx, by)); c.stroke() }
  const blocks = []
  for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) {
    const r = rnd(i, j)
    if (r < 0.22) continue
    const bx = i * BS + 15, by = j * BS + 15
    blocks.push([bx, by, 6 + r * 34, r, (bx - s.x) ** 2 + (by - s.y) ** 2])
  }
  blocks.sort((a, b) => b[4] - a[4])
  for (const [bx, by, tall, r, d2] of blocks) {
    const hs = 9, C = [[bx - hs, by - hs], [bx + hs, by - hs], [bx + hs, by + hs], [bx - hs, by + hs]]
    const N = [[0, -1], [1, 0], [0, 1], [-1, 0]]
    c.globalAlpha = Math.max(0.12, 1 - Math.sqrt(d2) / 135)
    for (let f = 0; f < 4; f++) {
      if (N[f][0] * (cx - bx) + N[f][1] * (cy - by) < hs) continue
      const a = C[f], b = C[(f + 1) % 4]
      const q = [P(a[0], a[1], 0), P(b[0], b[1], 0), P(b[0], b[1], tall), P(a[0], a[1], tall)]
      if (q.some(p => !p)) continue
      c.fillStyle = ['#ffab9f', '#ffdc70', '#8fe0bd', '#a9d4ff'][Math.floor(r * 40) % 4]; c.strokeStyle = '#ffffff'; c.lineWidth = 2
      c.beginPath(); q.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); c.fill(); c.stroke()
    }
  }
  c.globalAlpha = 1
  const box = (x, y, w, h, radius, color) => { c.fillStyle = color; c.beginPath(); c.roundRect(x, y, w, h, radius); c.fill() }
  c.save(); c.translate(W / 2 + s.steer * 10, H - 70); c.rotate(s.steer * 0.05)
  c.shadowColor = '#14284b66'; c.shadowBlur = 20
  box(-84, -8, 168, 56, 16, car.locked ? '#2f8fd8' : '#f0883a')
  c.shadowBlur = 0
  box(-60, -44, 120, 44, [22, 22, 6, 6], car.locked ? '#236fab' : '#c96a22')
  box(-52, -38, 104, 30, [16, 16, 4, 4], car.windowOpen ? '#1b2f4f' : '#d8f3ff')
  const braking = s.keys.brake || s.stopping
  c.shadowColor = '#ff2d4d'; c.shadowBlur = braking ? 30 : 8
  box(-78, 6, 34, 10, 3, braking ? '#ff2d4d' : '#a01f36'); box(44, 6, 34, 10, 3, braking ? '#ff2d4d' : '#a01f36')
  c.shadowBlur = 0
  box(-74, 44, 28, 14, 3, '#050b14'); box(46, 44, 28, 14, 3, '#050b14')
  c.restore()
  const gx = W - 84, gy = 84
  c.fillStyle = '#ffffffe6'; c.beginPath(); c.arc(gx, gy, 70, 0, 7); c.fill()
  c.lineWidth = 11; c.lineCap = 'round'; c.strokeStyle = '#d7e6f5'
  c.beginPath(); c.arc(gx, gy, 54, 0.75 * Math.PI, 2.25 * Math.PI); c.stroke()
  c.strokeStyle = s.speed > MAX * 0.85 ? '#f0655a' : '#1f86d0'
  c.beginPath(); c.arc(gx, gy, 54, 0.75 * Math.PI, (0.75 + 1.5 * Math.min(1, s.speed / MAX)) * Math.PI); c.stroke()
  c.fillStyle = '#14284b'; c.textAlign = 'center'; c.font = "800 38px 'SmartDrive Sans', sans-serif"; c.fillText(Math.round(s.speed), gx, gy + 9)
  c.font = "700 17px 'SmartDrive Sans', sans-serif"; c.fillText('km/h  ' + s.gear, gx, gy + 34); c.textAlign = 'left'
}

export default function DriveView({ sim, car, onTick }) {
  const canvas = useRef(), live = useRef()
  live.current = { car, onTick }
  useEffect(() => {
    const c = canvas.current.getContext('2d')
    let last = performance.now(), sent = 0, id
    const loop = now => {
      const dt = Math.min((now - last) / 1000, 0.05); last = now
      step(sim.current, dt)
      draw(c, sim.current, live.current.car)
      if (now - sent > 200) { sent = now; live.current.onTick(sim.current) }
      id = requestAnimationFrame(loop)
    }
    id = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(id)
  }, [])
  return <canvas ref={canvas} width={W} height={H} className="scene" />
}
