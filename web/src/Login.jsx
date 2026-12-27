// Sign-in screen, shown only when the server has login switched on.
import { useState } from 'react'
import { signIn, signUp } from './account.js'
import { getServer, isApp } from './api.js'

export default function Login({ onServer }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [address, setAddress] = useState(getServer())

  async function go(create) {
    if (!email.includes('@') || password.length < 6) return setNote('Enter your email and a password of 6 or more characters.')
    setBusy(true); setNote('Please wait...')
    try {
      const res = await (create ? signUp : signIn)(email.trim(), password)
      if (!res.access_token) setNote('Account created. Open the email we sent, confirm it, then sign in.')
    } catch (e) { setNote(e.message) }
    setBusy(false)
  }

  return <div className="app login"><div className="screen"><main><section>
    <h1>SmartDrive AI</h1>
    <p>Sign in to continue.</p>
    <form onSubmit={e => { e.preventDefault(); go(false) }}>
      <label>Email<input type="email" autoComplete="email" autoCapitalize="none" value={email} onChange={e => setEmail(e.target.value)} /></label>
      <label>Password<input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} /></label>
      <button className="primary" type="submit" disabled={busy}>Sign in</button>
      <button type="button" disabled={busy} onClick={() => go(true)}>Create account</button>
    </form>
    <p role="status"><small>{note}</small></p>
    {isApp && <details><summary>Server address</summary>
      <input aria-label="Server address" value={address} onChange={e => setAddress(e.target.value)} autoCapitalize="none" />
      <button onClick={() => onServer(address)}>Connect</button></details>}
  </section></main></div></div>
}
