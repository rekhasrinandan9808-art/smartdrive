import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import Road from './Road.jsx'
import Car from './Car.jsx'
import Driver from './Driver.jsx'
import Hardware from './Hardware.jsx'
import Settings from './Settings.jsx'
import Icon from './icons.jsx'
import Login from './Login.jsx'
import { session, setConfig, loginOn, signOut } from './account.js'
import { Toaster } from './toast.jsx'
import { api, getServer, setServer, isApp, auth } from './api.js'
import { SystemBars, SystemBarsStyle } from '@capacitor/core'
import './style.css'   // after the components, so it can restyle the map's own CSS

const TABS = [['road', 'Road safety', 'road'], ['car', 'My car', 'car'], ['driver', 'Driver alert', 'driver'], ['esp32', 'ESP32', 'chip']]

// True while the on-screen keyboard is up, so the floating tab bar can get out of the way.
function useKeyboard() {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    let full = innerHeight, width = innerWidth
    const check = () => {
      if (innerWidth !== width) { width = innerWidth; full = innerHeight }   // rotated
      const now = window.visualViewport?.height || innerHeight
      full = Math.max(full, now)
      setOpen(/INPUT|TEXTAREA/.test(document.activeElement?.tagName) && now < full * 0.75)
    }
    const view = window.visualViewport || window
    view.addEventListener('resize', check)
    return () => view.removeEventListener('resize', check)
  }, [])
  return open
}

// A server that has not been updated yet has no /config: treat that as "no login".
const readConfig = () => api('/config').catch(e => { if (e.status === 404) return { login: false }; throw e })

function App() {
  const [tab, setTab] = useState('road')
  const [settings, setSettings] = useState(false)
  const [address, setAddress] = useState(getServer())
  const [status, setStatus] = useState('')
  const [version, setVersion] = useState(0)
  const keyboard = useKeyboard()
  const [dark, setDark] = useState(() => { try { return localStorage.theme === 'dark' } catch { return false } })
  const [signedIn, setSignedIn] = useState(() => !!session())
  const [needLogin, setNeedLogin] = useState(false)
  useEffect(() => {
    const changed = () => {
      setSignedIn(!!session())
      if (!session()) { auth.session = null; askServer() }   // also logs out of the car
    }
    addEventListener('account', changed)
    return () => removeEventListener('account', changed)
  }, [])
  // Ask the server whether it wants people to sign in.
  const askServer = () => readConfig().then(c => { setConfig(c); setNeedLogin(c.login) }).catch(() => {})
  useEffect(() => { askServer() }, [])
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    try { localStorage.theme = dark ? 'dark' : 'light' } catch { /* blocked */ }
    // Keeps the phone's clock and battery icons readable.
    if (isApp) SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => {})
  }, [dark])
  function connect() {
    setServer(address); setStatus('Checking...')
    readConfig().then(c => { setConfig(c); setNeedLogin(c.login); setStatus('Connected'); setVersion(v => v + 1) }).catch(() => setStatus('Cannot reach the server'))
  }
  if (needLogin && !signedIn) return <Login onServer={a => { setServer(a); setAddress(getServer()); setNeedLogin(false); askServer() }} />
  return <div className={tab === 'road' ? 'app is-map' : 'app'}>
    <header>
      <h1>SmartDrive AI</h1>
      <button className="round" onClick={() => setSettings(true)} aria-label="Settings"><Icon name="gear" /></button>
    </header>
    <div className="screen" key={tab + version}>{tab === 'road' ? <Road /> : tab === 'car' ? <Car /> : tab === 'driver' ? <Driver /> : <Hardware />}</div>
    {!keyboard && <nav aria-label="Sections">
      {TABS.map(([t, name, icon]) => <button key={t} className={t === tab ? 'on' : ''} aria-current={t === tab ? 'page' : undefined} onClick={() => setTab(t)}><Icon name={icon} />{name}</button>)}
    </nav>}
    <Toaster />
    {settings && <Settings address={address} onAddress={setAddress} onConnect={connect} status={status} onClose={() => setSettings(false)} dark={dark} onDark={setDark} account={loginOn() ? session()?.email : null} onSignOut={() => { setSettings(false); signOut() }} />}
  </div>
}
createRoot(document.getElementById('root')).render(<App />)
