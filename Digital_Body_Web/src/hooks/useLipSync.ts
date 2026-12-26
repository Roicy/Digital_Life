import { useCallback, useEffect, useRef, useState } from 'react'

interface Meter {
  context: AudioContext
  analyser: AnalyserNode
  samples: Uint8Array<ArrayBuffer>
}

export function useLipSync(report: (message: string) => void) {
  const [speaking, setSpeaking] = useState(false)
  const audio = useRef<HTMLAudioElement | null>(null)
  const voice = useRef<SpeechSynthesisUtterance | null>(null)
  const meter = useRef<Meter | null>(null)
  const stop = useCallback(() => {
    audio.current?.pause()
    audio.current = null
    void meter.current?.context.close()
    meter.current = null
    if (voice.current) {
      voice.current = null
      window.speechSynthesis.cancel()
    }
    setSpeaking(false)
  }, [])
  useEffect(() => {
    // Chromium populates available voices asynchronously after the first request.
    window.speechSynthesis?.getVoices()
    return stop
  }, [stop])

  const readLevel = useCallback(() => {
    if (!meter.current) return
    const { analyser, samples } = meter.current
    analyser.getByteTimeDomainData(samples)
    let total = 0
    for (const sample of samples) total += (sample - 128) ** 2
    return Math.min(.95, Math.sqrt(total / samples.length) / 28)
  }, [])

  function play(text: string, base64?: string) {
    stop()
    const unavailable = () => {
      stop()
      report('无法朗读，请检查设备上的中文语音包和音频权限。')
    }
    if (base64) {
      const source = new Audio('data:audio/mpeg;base64,' + base64)
      audio.current = source
      if ('AudioContext' in window) {
        const context = new AudioContext()
        const analyser = context.createAnalyser()
        analyser.fftSize = 512
        context.createMediaElementSource(source).connect(analyser).connect(context.destination)
        meter.current = { context, analyser, samples: new Uint8Array(analyser.fftSize) }
        void context.resume().catch(() => { if (audio.current === source) unavailable() })
      }
      source.onplaying = () => { if (audio.current === source) setSpeaking(true) }
      source.onended = () => { if (audio.current === source) stop() }
      source.play().catch(() => { if (audio.current === source) unavailable() })
    } else if ('speechSynthesis' in window) {
      const local = window.speechSynthesis.getVoices().find(v => v.localService && /^zh/i.test(v.lang))
      if (!local) return unavailable()
      const item = new SpeechSynthesisUtterance(text)
      item.voice = local
      item.lang = local.lang
      item.onstart = () => { if (voice.current === item) setSpeaking(true) }
      item.onend = () => { if (voice.current === item) stop() }
      item.onerror = () => { if (voice.current === item) unavailable() }
      voice.current = item
      window.speechSynthesis.speak(item)
    } else unavailable()
  }
  return { play, speaking, stop, readLevel }
}
