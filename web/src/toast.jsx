// Bubble pop-ups for alerts and command results. Call notify('text', 'good' | 'warn' | 'alert') from anywhere.
import { useEffect, useState } from 'react'

let push = () => {}, next = 0
export const notify = (text, kind = 'info') => push({ id: ++next, text, kind })

export function Toaster() {
  const [list, setList] = useState([])
  const drop = id => setList(l => l.filter(t => t.id !== id))
  useEffect(() => {
    push = t => {
      setList(l => [...l.filter(x => x.text !== t.text), t].slice(-3))   // a repeat replaces itself
      setTimeout(() => drop(t.id), t.kind === 'alert' ? 6000 : 3500)
    }
    return () => { push = () => {} }
  }, [])
  return <div className="toasts" aria-live="polite">
    {list.map(t => <button key={t.id} className={'toast ' + t.kind} onClick={() => drop(t.id)}>{t.text}</button>)}
  </div>
}
