// The map: MapLibre GL with the free OpenFreeMap "liberty" style. Positions in the app are [lat, lng].
import { useEffect, useImperativeHandle, useRef, useState } from 'react'
import { Map as MapLibre, Marker, AttributionControl, setWorkerUrl } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'

setWorkerUrl(workerUrl)   // Vite needs to be told where MapLibre's background worker is
const STYLE = 'https://tiles.openfreemap.org/styles/liberty'
const lngLat = ([lat, lng]) => [lng, lat]
const PIN = '<svg viewBox="0 0 36 46" aria-hidden="true"><path class="drop" d="M18 1.5C8.9 1.5 1.5 8.7 1.5 17.6 1.5 29 18 44.5 18 44.5S34.5 29 34.5 17.6C34.5 8.7 27.1 1.5 18 1.5z"/><circle cx="18" cy="17.5" r="10" fill="#fff"/>'
const MARK = '<path d="M18 11.500v7.500M18 23.500v.1" stroke="#14284b" stroke-width="3.400" stroke-linecap="round"/></svg>'
const DONE = '<path d="M13 17.500l3.500 3.500 6.500-7" fill="none" stroke="#14284b" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>'

export default function MapView({ ref, start, pos, hazards, onPick, onSelect, onError }) {
  const box = useRef(), map = useRef(), me = useRef(), seen = useRef(new Set())
  const calls = useRef()
  calls.current = { onPick, onSelect, onError }
  const [failed, setFailed] = useState(false)

  useImperativeHandle(ref, () => ({
    goTo: at => map.current?.flyTo({ center: lngLat(at), zoom: 17, offset: [0, -60] }),
  }), [])

  useEffect(() => {
    let m
    try {
      m = new MapLibre({ container: box.current, style: STYLE, center: lngLat(start), zoom: 16.5, attributionControl: false })
    } catch {
      setFailed(true)
      return
    }
    m.addControl(new AttributionControl({ compact: false }), 'bottom-left')
    m.on('click', e => calls.current.onPick([e.lngLat.lat, e.lngLat.lng]))
    let told = false
    m.on('error', () => { if (!told) { told = true; calls.current.onError() } })
    map.current = m
    const dot = document.createElement('div')
    dot.className = 'me'
    dot.setAttribute('aria-label', 'Your car')
    dot.innerHTML = '<i></i>'
    me.current = new Marker({ element: dot }).setLngLat(lngLat(start)).addTo(m)
    return () => { m.remove(); map.current = me.current = null }
  }, [])

  useEffect(() => { me.current?.setLngLat(lngLat(pos)) }, [pos])

  useEffect(() => {
    if (!map.current) return
    const pins = hazards.map(h => {
      const el = document.createElement('button')
      el.type = 'button'
      el.className = `pin ${h.status === 'open' ? h.size : 'resolved'}` + (seen.current.has(h.id) ? '' : ' new')
      el.setAttribute('aria-label', `${h.size} pothole, ${h.status}`)
      el.innerHTML = `<span>${PIN}${h.status === 'open' ? MARK : DONE}</span>`
      el.addEventListener('click', e => { e.stopPropagation(); calls.current.onSelect(h.id) })
      seen.current.add(h.id)
      return new Marker({ element: el, anchor: 'bottom' }).setLngLat([h.lng, h.lat]).addTo(map.current)
    })
    return () => pins.forEach(p => p.remove())
  }, [hazards])

  return <div className="map-wrap">
    <div ref={box} className="map-canvas" />
    {failed && <p className="map-failed">This device cannot draw the map (WebGL2 is needed). Reporting and CarFit still work.</p>}
  </div>
}
