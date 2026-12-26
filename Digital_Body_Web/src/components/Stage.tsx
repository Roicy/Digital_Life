import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { moods, type Mood } from '../types'
import { Icon } from './Icon'
import './Stage.css'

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
  const [fullModel, setFullModel] = useState(available)
  const [miniModel, setMiniModel] = useState(false)
  const model = compact ? miniModel : fullModel
  const showModel = compact ? setMiniModel : setFullModel
  const [ready, setReady] = useState(false)
  const [close, zoom] = useState(false)
  const [camera, enable] = useState(false)
  const [selected, setSelected] = useState<{ id: number, file: File }>()
  const picker = useRef<HTMLInputElement>(null)
  const revision = useRef(0)
  const video = useRef<HTMLVideoElement>(null)
  const success = useCallback(() => {
    setReady(true)
  }, [])
  const restore = useCallback((message: string) => {
    setSelected(undefined)
    setReady(false)
    showModel(available)
    report(message)
  }, [available, report, showModel])
  const failure = useCallback(() => {
    setSelected(undefined)
    setReady(false)
    setMiniModel(false)
    setFullModel(false)
    report('三维角色暂时无法显示，已切换到头像。')
  }, [report])
  // Compact windows always open with a lightweight portrait. Keep both the
  // user's full-size preference and their chosen File when changing layouts.
  if (!compact && miniModel) setMiniModel(false)
  function selectFile(file: File | undefined) {
    if (!file || !available) return
    if (!/\.vrm$/i.test(file.name) || file.size < 20) {
      return report('请选择完整的 .vrm 模型文件。')
    }
    if (file.size > 64 * 1024 * 1024) return report('请选择不超过 64 MB 的 VRM 文件。')
    setReady(false)
    setSelected({ id: ++revision.current, file })
    showModel(true)
    report('仅在本页加载模型，不会上传。刷新后恢复默认角色。')
  }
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
    {(!model || !ready) && <div className="fallback"><img src="/sky-friend.svg" alt={name}/></div>}
    {model && <div className="scene" key={compact ? 'mini' : 'full'}>
      <RenderBoundary onFailure={failure}>
        <Suspense fallback={null}>
          <GameScene onReady={success} onFailure={failure} closeUp={close} selected={selected} onInvalid={restore}
            expression={thinking ? 'thinking' : mood} speaking={speaking} readLevel={readLevel}/>
        </Suspense>
      </RenderBoundary>
    </div>}
    <div className="vrm-picker" role="group" aria-label="本地角色">
      <input hidden type="file" ref={picker} accept=".vrm" aria-label="选择本地 VRM 文件"
        onChange={event => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          selectFile(file)
        }} />
      <button type="button" aria-disabled={!available}
        title={available ? '选择有权使用的自包含 .vrm 文件（上限 64 MB），仅本页可见' : '导入模型需要 WebGL 2'}
        onClick={() => available ? picker.current?.click() : report('本机不支持 WebGL 2，仍可使用静态头像对话。')}>
        <Icon name="person" size={16}/>
        {selected ? model && !ready ? '加载中…' : '更换 VRM' : '导入 VRM'}
      </button>
      {selected && <button type="button" onClick={() => restore('已移除本地模型，恢复默认角色。')}
        title="移除本地模型，恢复默认角色"><Icon name="refresh" size={15}/>恢复默认</button>}
    </div>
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
