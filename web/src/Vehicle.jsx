// Optional car registration. Any make, model or year can be typed in.
import { useState } from 'react'
import { BODIES, myVehicle, saveVehicle } from './vehicle.js'
import { notify } from './toast.jsx'

const MAKES = ['Maruti Suzuki', 'Hyundai', 'Tata', 'Mahindra', 'Honda', 'Toyota', 'Kia', 'Renault', 'Nissan', 'Volkswagen', 'Skoda', 'MG', 'Ford', 'Chevrolet', 'Fiat', 'Hindustan Motors', 'Premier', 'Daewoo', 'Mitsubishi', 'Jeep', 'Citroen', 'BYD', 'BMW', 'Mercedes-Benz', 'Audi', 'Volvo']

export default function Vehicle({ onDone }) {
  const [v, setV] = useState(() => myVehicle() || { plate: '', make: '', model: '', year: '', body: '', clearance: '' })
  const [note, setNote] = useState('')
  const set = key => e => setV({ ...v, [key]: e.target.value })
  async function save(e) {
    e.preventDefault()
    const year = v.year ? +v.year : null, clearance = v.clearance ? +v.clearance : null
    if (year && (year < 1950 || year > 2027)) return setNote('Enter a year from 1950 to 2027.')
    if (clearance && (clearance < 80 || clearance > 350)) return setNote('Ground clearance is in mm, from 80 to 350.')
    try { await saveVehicle({ ...v, year, clearance }); notify('Vehicle saved', 'good') }
    catch { notify('Saved on this phone only. The server did not accept it.', 'warn') }
    onDone()
  }
  return <form className="vehicle" onSubmit={save}>
    <h2>My vehicle (optional)</h2>
    <label>Car number<input value={v.plate} maxLength="15" autoCapitalize="characters" onChange={e => setV({ ...v, plate: e.target.value.toUpperCase().replace(/[^A-Z0-9 -]/g, '') })} /></label>
    <label>Make<input list="makes" value={v.make} maxLength="40" onChange={set('make')} /></label>
    <datalist id="makes">{MAKES.map(m => <option key={m} value={m} />)}</datalist>
    <label>Model<input value={v.model} maxLength="40" onChange={set('model')} /></label>
    <label>Year<input type="number" value={v.year ?? ''} onChange={set('year')} /></label>
    <label>Body type<select value={v.body} onChange={set('body')}><option value="">Choose</option>{Object.keys(BODIES).map(b => <option key={b}>{b}</option>)}</select></label>
    <label>Ground clearance in mm<input type="number" value={v.clearance ?? ''} onChange={set('clearance')} /></label>
    <p><small>Check your car's manual for the clearance. If left empty, a typical value for the body type is used.</small></p>
    <p role="status"><small>{note}</small></p>
    <div className="row"><button type="button" onClick={onDone}>Skip</button><button className="primary" type="submit">Save</button></div>
  </form>
}
