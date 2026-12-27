// Drowsiness demo with MediaPipe: alarm when both eyes stay closed for 1.5 s. Video stays in the browser.
import { useEffect, useRef, useState } from 'react'
import { say } from './api.js'
import { notify } from './toast.jsx'
import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision'

const WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm'
const MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'

export default function Driver() {
  const video = useRef()
  const [on, setOn] = useState(false)
  const [state, setState] = useState({ level: 'low', text: 'Camera is off.' })

  useEffect(() => {
    if (!on) return
    let off = false, stream, timer, model, closedAt = 0, spokenAt = 0
    async function start() {
      setState({ level: 'medium', text: 'Loading the face model...' })
      model = await FaceLandmarker.createFromOptions(await FilesetResolver.forVisionTasks(WASM), {
        baseOptions: { modelAssetPath: MODEL }, runningMode: 'VIDEO', outputFaceBlendshapes: true,
      })
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } })
      if (off) return stop()
      video.current.srcObject = stream
      timer = setInterval(() => {
        if (!video.current?.videoWidth) return
        const now = performance.now()
        const shapes = model.detectForVideo(video.current, now).faceBlendshapes?.[0]?.categories
        if (!shapes) { closedAt = 0; return setState({ level: 'medium', text: 'No face found.' }) }
        const closed = ['eyeBlinkLeft', 'eyeBlinkRight'].every(n => shapes.find(s => s.categoryName === n)?.score > 0.5)
        closedAt = closed ? closedAt || now : 0
        if (closedAt && now - closedAt > 1500) {
          setState({ level: 'high', text: 'WAKE UP! Eyes closed. Take a break.' })
          if (now - spokenAt > 4000) { say('Wake up'); spokenAt = now }
        } else setState({ level: 'low', text: 'Driver looks alert.' })
      }, 200)
    }
    function stop() { clearInterval(timer); stream?.getTracks().forEach(t => t.stop()); model?.close(); model = null }
    start().catch(() => setState({ level: 'medium', text: 'Could not start. Check camera permission and internet.' }))
    return () => { off = true; stop() }
  }, [on])

  useEffect(() => {
    if (state.level === 'high' || state.text.startsWith('Could not')) notify(state.text, state.level === 'high' ? 'alert' : 'warn')
  }, [state.text])

  return <main><section>
    <h2>Driver alert (experimental)</h2>
    <button onClick={() => { setOn(!on); setState({ level: 'low', text: 'Camera is off.' }) }}>{on ? 'Stop' : 'Start camera'}</button>
    {on && <video ref={video} autoPlay playsInline muted />}
    <div className={'alert ' + state.level}>{state.text}</div>
    <small>A demo aid only. Do not rely on it while driving.</small>
  </section></main>
}
