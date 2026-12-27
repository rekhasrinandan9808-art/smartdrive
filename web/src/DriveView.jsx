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
  const depth = (x, y) => (x - s.x) * sn + (y - s.y) * cs + 6
  const P = (x, y, z) => {
    const d = depth(x, y), r = (x - s.x) * cs - (y - s.y) * sn
    return d < 0.8 ? null : [W / 2 + (r * F) / d, HZ + ((3 - z) * F) / d]
  }
  const shape = (list, color) => {
    if (list.length < 3 || list.some(p => !p)) return
    c.fillStyle = color; c.beginPath(); list.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); c.fill()
  }
  const vertical = (top, stops) => { const g = c.createLinearGradient(0, top[0], 0, top[1]); stops.forEach(([at, col]) => g.addColorStop(at, col)); return g }

  // Sky, far hills and ground
  c.fillStyle = vertical([0, HZ], [[0, '#4f9fe0'], [0.7, '#a9d6f5'], [1, '#f6ead0']]); c.fillRect(0, 0, W, HZ)
  c.fillStyle = '#ffffffb0'
  for (let i = 0; i < 4; i++) {
    const x = ((i * 250 - s.h * 260) % 1000 + 1000) % 1000 - 140, y = 34 + rnd(i, 3) * 60
    c.beginPath(); c.ellipse(x, y, 54, 13, 0, 0, 7); c.ellipse(x + 30, y - 9, 32, 16, 0, 0, 7); c.fill()
  }
  c.fillStyle = '#8fb3a6'; c.beginPath(); c.moveTo(0, HZ)
  for (let x = 0; x <= W; x += 40) c.lineTo(x, HZ - 12 - 14 * rnd(Math.floor((x + s.h * 300) / 40), 9))
  c.lineTo(W, HZ); c.fill()
  c.fillStyle = vertical([HZ, H], [[0, '#a9c99a'], [1, '#5f8f55']]); c.fillRect(0, HZ, W, H - HZ)

  const x0 = Math.floor((s.x - 130) / BS), x1 = Math.ceil((s.x + 130) / BS)
  const y0 = Math.floor((s.y - 130) / BS), y1 = Math.ceil((s.y + 130) / BS)
  const points = (ax, ay, bx, by) => {
    const out = []
    for (let i = 0; i <= 80; i++) { const p = P(ax + ((bx - ax) * i) / 80, ay + ((by - ay) * i) / 80, 0); if (p) out.push(p) }
    return out
  }
  const roads = []
  for (let k = x0; k <= x1; k++) roads.push([k * BS, s.y - 130, k * BS, s.y + 130, 1, 0])
  for (let k = y0; k <= y1; k++) roads.push([s.x - 130, k * BS, s.x + 130, k * BS, 0, 1])
  const strip = (half, color) => {
    for (const [ax, ay, bx, by, ux, uy] of roads)
      shape(points(ax - ux * half, ay - uy * half, bx - ux * half, by - uy * half)
        .concat(points(ax + ux * half, ay + uy * half, bx + ux * half, by + uy * half).reverse()), color)
  }
  strip(8.2, '#b9b6ad')                                           // pavement
  strip(6.3, '#e8e4d8')                                           // kerb
  strip(6, vertical([HZ, H], [[0, '#7b7f87'], [1, '#3c4048']]))   // asphalt

  // Road grain: small stones fixed to the ground, so they stream past as you drive
  const STEP = 1.6
  for (let i = Math.floor((s.x - 22) / STEP); i <= (s.x + 22) / STEP; i++)
    for (let j = Math.floor((s.y - 22) / STEP); j <= (s.y + 22) / STEP; j++) {
      const x = i * STEP + rnd(i, j) * STEP, y = j * STEP + rnd(j, i) * STEP
      const onRoad = v => Math.abs(v - Math.round(v / BS) * BS) < 5.8
      if (!onRoad(x) && !onRoad(y)) continue
      const d = depth(x, y), p = d < 30 && P(x, y, 0)
      if (!p) continue
      const size = Math.min(5, 34 / d)
      c.fillStyle = rnd(i + 7, j) > 0.5 ? '#ffffff24' : '#00000030'
      c.fillRect(p[0], p[1], size, size * 0.6)
    }

  // Painted lines: dashed in the middle, solid at the edges, none inside junctions
  const nearCross = v => Math.abs(v - Math.round(v / BS) * BS) < 6.5
  for (const [ax, ay, , , ux, uy] of roads) {
    const along = uy ? 'x' : 'y', from = Math.floor(((along === 'x' ? s.x : s.y) - 70) / 4) * 4
    for (let t = from; t < from + 140; t += 4) {
      if (nearCross(t + 1)) continue
      const mark = (side, length, half, color) => {
        const at = (v, w) => (uy ? P(v, ay + side + w, 0) : P(ax + side + w, v, 0))
        shape([at(t, -half), at(t + length, -half), at(t + length, half), at(t, half)], color)
      }
      mark(0, 2.2, 0.13, '#f7c948')
      mark(-5.5, 4, 0.09, '#eef0f2'); mark(5.5, 4, 0.09, '#eef0f2')
    }
  }

  // Buildings and trees, far ones first
  const things = []
  for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) {
    const r = rnd(i, j), bx = i * BS + 15, by = j * BS + 15
    if (r >= 0.22) things.push({ x: bx, y: by, tall: 6 + r * 30, r })
    for (const [dx, dy] of [[-7.5, -5], [-7.5, 8], [7.5, -8], [7.5, 5]]) things.push({ x: i * BS + (dx < 0 ? BS : 0) + dx, y: j * BS + 15 + dy, tree: true, r: rnd(i + dx, j + dy) })
  }
  things.forEach(t => { t.d2 = (t.x - s.x) ** 2 + (t.y - s.y) ** 2 })
  things.sort((a, b) => b.d2 - a.d2)
  for (const t of things) {
    const far = Math.sqrt(t.d2)
    if (far > 130) continue
    c.globalAlpha = Math.min(1, Math.max(0, (130 - far) / 60))
    if (t.tree) {
      const foot = P(t.x, t.y, 0), top = P(t.x, t.y, 2.6 + t.r)
      if (!foot || !top || depth(t.x, t.y) < 3) continue
      const k = F / depth(t.x, t.y)
      c.fillStyle = '#00000033'; c.beginPath(); c.ellipse(foot[0], foot[1], k * 1.3, k * 0.3, 0, 0, 7); c.fill()
      c.fillStyle = '#6b4a32'; c.fillRect(foot[0] - k * 0.16, top[1], k * 0.32, foot[1] - top[1])
      for (const [ox, oy, size, color] of [[0, 0, 1.3, '#2f6b39'], [-0.35, -0.45, 0.95, '#43894a'], [0.25, -0.7, 0.6, '#63a75c']]) {
        c.fillStyle = color; c.beginPath(); c.arc(top[0] + ox * k, top[1] + oy * k, size * k, 0, 7); c.fill()
      }
      continue
    }
    const hs = 6.2, C = [[t.x - hs, t.y - hs], [t.x + hs, t.y - hs], [t.x + hs, t.y + hs], [t.x - hs, t.y + hs]]
    const N = [[0, -1], [1, 0], [0, 1], [-1, 0]]
    const walls = [['#e7d3bd', '#cbb49c'], ['#c9785c', '#a75f47'], ['#b9c7d6', '#98a8ba'], ['#e9e6df', '#c9c5bc']][Math.floor(t.r * 40) % 4]
    for (let f = 0; f < 4; f++) {
      if (N[f][0] * (cx - t.x) + N[f][1] * (cy - t.y) < hs) continue
      const a = C[f], b = C[(f + 1) % 4]
      const at = (u, z) => P(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, z)
      shape([at(0, 0), at(1, 0), at(1, t.tall), at(0, t.tall)], walls[f % 2])
      shape([at(0, t.tall - 0.6), at(1, t.tall - 0.6), at(1, t.tall), at(0, t.tall)], '#00000030')
      if (far > 75) continue
      for (let z = 1.5; z < t.tall - 2; z += 3.2)
        for (const u of [0.1, 0.4, 0.7])
          shape([at(u, z), at(u + 0.2, z), at(u + 0.2, z + 1.8), at(u, z + 1.8)], rnd(u + f, z + t.r) > 0.75 ? '#ffe9a8' : '#3f5f7f')
    }
  }
  c.globalAlpha = 1

  // The car, seen from behind
  const box = (x, y, w, h, radius, color) => { c.fillStyle = color; c.beginPath(); c.roundRect(x, y, w, h, radius); c.fill() }
  const paint = car.locked ? ['#6fb7f5', '#1d6fc0', '#0d3f75'] : ['#ffb36b', '#e3701f', '#8a3f0c']
  c.save(); c.translate(W / 2 + s.steer * 10, H - 74); c.rotate(s.steer * 0.05)
  const shade = c.createRadialGradient(0, 60, 10, 0, 60, 125)
  shade.addColorStop(0, '#000000aa'); shade.addColorStop(1, '#00000000')
  c.fillStyle = shade; c.beginPath(); c.ellipse(0, 60, 125, 24, 0, 0, 7); c.fill()
  for (const x of [-88, 58]) box(x, 30, 30, 34, 9, '#14161b')                       // tyres
  shape([[-70, -2], [-50, -52], [50, -52], [70, -2]], vertical([-52, -2], [[0, paint[0]], [1, paint[1]]]))   // cabin
  shape([[-59, -6], [-44, -43], [44, -43], [59, -6]], vertical([-43, -6], car.windowOpen ? [[0, '#0b1018'], [1, '#2a3342']] : [[0, '#dff2ff'], [0.5, '#6f93b3'], [1, '#24384f']]))
  shape([[-38, -41], [-16, -41], [-40, -8], [-52, -8]], '#ffffff38')                 // reflection
  box(-95, -16, 18, 11, 5, paint[1]); box(77, -16, 18, 11, 5, paint[1])              // mirrors
  box(-88, -6, 176, 52, [20, 20, 14, 14], vertical([-6, 46], [[0, paint[0]], [0.3, paint[1]], [1, paint[2]]]))
  box(-76, -3, 152, 4, 2, '#ffffff66')                                               // shine
  const braking = s.keys.brake || s.stopping
  c.shadowColor = '#ff2d2d'; c.shadowBlur = braking ? 28 : 6
  for (const x of [-82, 46]) box(x, 8, 36, 13, 6, braking ? '#ff3b30' : '#a3101c')
  c.shadowBlur = 0
  box(-30, 12, 60, 17, 3, '#f4f4f0'); c.fillStyle = '#14284b'; c.textAlign = 'center'
  c.font = "800 10px 'SmartDrive Sans', sans-serif"; c.fillText('SMARTDRIVE', 0, 24)
  box(-80, 36, 160, 11, 5, '#1b1f27')                                                // bumper
  box(-62, 39, 16, 5, 2, '#c8cdd3'); box(46, 39, 16, 5, 2, '#c8cdd3')                 // exhausts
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
