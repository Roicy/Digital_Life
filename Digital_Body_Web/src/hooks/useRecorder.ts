import { useEffect, useRef, useState } from 'react'

export function useRecorder(send: (base64: string) => void, report: (error: string) => void) {
  const [state, setState] = useState<'idle' | 'starting' | 'recording' | 'encoding'>('idle')
  const recorder = useRef<MediaRecorder | null>(null)
  const session = useRef(0)

  function cancel() {
    session.current++
    recorder.current?.stream.getTracks().forEach(track => track.stop())
    recorder.current = null
    setState('idle')
  }
  useEffect(() => cancel, [])

  async function start() {
    const id = ++session.current
    setState('starting')
    let stream: MediaStream | undefined
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (session.current !== id) {
        stream.getTracks().forEach(track => track.stop())
        return
      }
      const capture = new MediaRecorder(stream, { mimeType: 'audio/webm' })
      recorder.current = capture
      const chunks: Blob[] = []
      capture.ondataavailable = event => chunks.push(event.data)
      capture.onstop = () => {
        capture.stream.getTracks().forEach(track => track.stop())
        if (session.current !== id) return
        setState('encoding')
        const reader = new FileReader()
        reader.onloadend = () => {
          if (session.current !== id) return
          cancel()
          if (typeof reader.result === 'string') send(reader.result.split(',')[1])
          else report('录音读取失败，请重试。')
        }
        reader.readAsDataURL(new Blob(chunks, { type: capture.mimeType }))
      }
      capture.start()
      setState('recording')
    } catch {
      stream?.getTracks().forEach(track => track.stop())
      if (session.current === id) {
        cancel()
        report('无法录音，请在安全连接中允许麦克风访问。')
      }
    }
  }
  useEffect(() => {
    if (state !== 'recording') return
    const timer = setTimeout(() => {
      cancel()
      report('录音超过 30 秒，已取消。请缩短后重试。')
    }, 30000)
    return () => clearTimeout(timer)
  }, [state, report])

  return { state, start, cancel, finish: () => recorder.current?.stop() }
}
