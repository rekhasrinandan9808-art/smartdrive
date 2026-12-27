// Simulated vehicle health dashboard. No real sensors are read.
import { useEffect, useState } from 'react'
import { notify } from './toast.jsx'

export default function Health({ moving }) {
  const [v, setV] = useState({ fuel: 62, battery: 12.6, temp: 70, tyre: 33 })
  useEffect(() => {
    const t = setInterval(() => setV(x => ({
      ...x,
      fuel: Math.max(0, x.fuel - (moving ? 0.2 : 0)),
      temp: moving ? Math.min(95, x.temp + 1) : Math.max(70, x.temp - 1),
    })), 1000)
    return () => clearInterval(t)
  }, [moving])
  const warn = [v.tyre < 28 && 'Low tyre pressure', v.fuel < 15 && 'Low fuel'].filter(Boolean)
  useEffect(() => { if (warn.length) notify('Vehicle health: ' + warn.join(', '), 'warn') }, [warn.join()])
  return <section>
    <h2>Vehicle health (simulated)</h2>
    <p>Fuel {v.fuel.toFixed(0)}% | Battery {v.battery} V | Engine {v.temp} °C | Tyre {v.tyre} psi</p>
    {warn.length ? <div className="alert medium">{warn.join(', ')}</div> : <div className="alert low">All readings normal</div>}
    <button onClick={() => setV(x => ({ ...x, tyre: x.tyre < 28 ? 33 : 24 }))}>Toggle tyre fault</button>
  </section>
}
