import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { moods, type Mood } from '../types'
import { Icon } from './Icon'

const GameScene = lazy(() => import('./GameScene'))
class RenderBoundary extends Component<{ children: ReactNode, onFailure: () => void }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch() { this.props.onFailure() }
  render() { return this.state.failed ? null : this.props.children }
}

interface Props {
  compact: boolean
  name: string
  mood: Mood['label']
  thinking: boolean
  speaking: boolean
  readLevel: () => number | undefined
  report: (message: string) => void
}

export function Stage({ compact, name, mood, thinking, speaking, readLevel, report }: Props) {
  const [available] = useState(() => {
    const gl = document.createElement('canvas').getContext('webgl2')
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return !!gl
  })
  const [model, showModel] = useState(available && !compact)
  const [ready, setReady] = useState(false)
  const [close, zoom] = useState(false)
  const [camera, enable] = useState(false)
  const video = useRef<HTMLVideoElement>(null)
  const success = useCallback(() => setReady(true), [])
  const failure = useCallback(() => {
    showModel(false)
    report('三维角色暂时无法显示，已切换到头像。')
  }, [report])
  useEffect(() => {
    if (!camera) return
    let alive = true
    let stream: MediaStream | undefined
    const stop = () => stream?.getTracks().forEach(track => track.stop())
    async function open() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false })
        if (!alive || !video.current) stop()
        else video.current.srcObject = stream
      } catch {
        if (alive) {
          report('无法使用实景背景，请在安全连接中允许摄像头访问。')
          enable(false)
        }
      }
    }
    open()
    const hide = () => { if (document.hidden) enable(false) }
    document.addEventListener('visibilitychange', hide)
    return () => {
      alive = false
      stop()
      document.removeEventListener('visibilitychange', hide)
    }
  }, [camera, report])

  return <section className="stage" aria-label="数字伙伴">
    {camera && <video ref={video} autoPlay muted playsInline/>}
    {(!model || !ready) && <div className="fallback"><img src="/portrait.png" alt={name}/></div>}
    {model && <div className="scene">
      <RenderBoundary onFailure={failure}>
        <Suspense fallback={null}>
          <GameScene onReady={success} onFailure={failure} closeUp={close}
            expression={thinking ? 'thinking' : mood} speaking={speaking} readLevel={readLevel}/>
        </Suspense>
      </RenderBoundary>
    </div>}
    <div className="stage-footer">
      <div className="identity">
        <strong>{name}</strong>
        <span><Icon name={thinking ? 'sparkle' : speaking ? 'sound' : 'smile'} size={17}/>
          {thinking ? '思考中' : speaking ? '说话中' : moods[mood] || '平静'}</span>
      </div>
      <div className="controls">
        {model && <button className="icon" title="切换镜头远近" aria-label="切换镜头远近" aria-pressed={close} onClick={() => zoom(!close)}><Icon name="frame"/></button>}
        <button className="icon" aria-label="切换三维角色" title={available ? '切换头像或三维角色' : '设备不支持 WebGL 2'} aria-pressed={model}
          onClick={() => {
            if (!available) return report('设备不支持 WebGL 2，当前使用静态头像。')
            setReady(false)
            showModel(!model)
          }}>{model && !ready ? '…' : '3D'}</button>
        <button className="icon" title="实景背景（仅本机预览）" aria-label="实景背景" aria-pressed={camera} onClick={() => enable(!camera)}><Icon name="camera"/></button>
      </div>
    </div>
  </section>
}
