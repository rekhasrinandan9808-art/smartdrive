// Settings popup: the server address lives here instead of in the header.
import { useEffect, useState } from 'react'
import { SERVER } from './config.js'
import Icon from './icons.jsx'
import { isApp } from './api.js'

export default function Settings({ address, onAddress, onConnect, status, onClose, dark, onDark, account, onSignOut, onVehicle }) {
  const [taps, setTaps] = useState(0)
  const showServer = !SERVER || taps >= 7
  useEffect(() => {
    const esc = e => e.key === 'Escape' && onClose()
    addEventListener('keydown', esc)
    return () => removeEventListener('keydown', esc)
  }, [onClose])
  return <div className="scrim" onClick={e => e.target === e.currentTarget && onClose()}>
    <div className="popup" role="dialog" aria-modal="true" aria-label="Settings">
      <div className="popup-head"><h2 onClick={() => setTaps(t => t + 1)}>Settings</h2><button className="round" onClick={onClose} aria-label="Close settings"><Icon name="close" /></button></div>
      <label className="switch">Dark mode<input type="checkbox" role="switch" checked={dark} onChange={e => onDark(e.target.checked)} /></label>
      {account && <p className="switch"><small>{account}</small><button onClick={onSignOut}>Sign out</button></p>}
      <button className="wide-button" onClick={onVehicle}>My vehicle</button>
      {!showServer ? null : isApp ? <form onSubmit={e => { e.preventDefault(); onConnect() }}>
        <label>Server address
          <input value={address} onChange={e => onAddress(e.target.value)} inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck="false" /></label>
        <button className="primary" type="submit">Connect</button>
        <p role="status"><small>{status || 'Emulator: http://10.0.2.2:8000. Real phone: http://<laptop IP>:8000'}</small></p>
      </form> : <p>In the browser, the server is found automatically. The address box appears in the Android app.</p>}
    </div>
  </div>
}
