// The user's own car. Kept on the phone, and in their account when signed in.
import { api } from './api.js'
import { session } from './account.js'

export const BODIES = { hatchback: 170, sedan: 165, 'compact SUV': 190, SUV: 200, MUV: 180 }   // example clearances in mm
export function myVehicle() { try { return JSON.parse(localStorage.vehicle) || null } catch { return null } }
function keep(v) { try { localStorage.vehicle = JSON.stringify(v) } catch { /* blocked */ } }
export const clearanceOf = v => v?.clearance || BODIES[v?.body] || null
export async function saveVehicle(v) {
  keep(v)
  if (session()) await api('/profile', v)
  dispatchEvent(new Event('vehicle'))
}
// After signing in: fetch the car saved in the account. False means none is saved yet.
export async function fetchVehicle() {
  const { vehicle } = await api('/profile')
  if (vehicle) { keep(vehicle); dispatchEvent(new Event('vehicle')) }
  return !!vehicle
}
