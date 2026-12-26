import { useEffect, useEffectEvent, useState, useSyncExternalStore } from 'react'
import { io } from 'socket.io-client'
import { AuthOverlay } from './components/AuthOverlay'
import { ChatUI } from './components/ChatUI'
import { Dashboard } from './components/Dashboard'
import { Icon } from './components/Icon'
import { MemoryBook } from './components/MemoryBook'
import { Stage } from './components/Stage'
import { useLipSync } from './hooks/useLipSync'
import type { AuthData, ChatMessage, Memory, Profile, Reply, SendMessage } from './types'
import './App.css'

declare global {
  interface Window { digitalWindow?: { toggle(): void } }
}

const compactOverride = new URLSearchParams(location.search).get('compact') === '1'
const smallWindow = window.matchMedia('(max-width: 490px) and (max-height: 670px)')
function watchSize(notify: () => void) {
  smallWindow.addEventListener('change', notify)
  return () => smallWindow.removeEventListener('change', notify)
}
const socket = io(import.meta.env.VITE_API_URL || undefined, { autoConnect: false, transports: ['websocket'] })
type Modal = 'login' | 'register' | 'settings' | 'clear' | null
type Status = { success: boolean, message?: string }

export default function App() {
  const compact = useSyncExternalStore(watchSize, () => compactOverride || smallWindow.matches)
  const [user, setUser] = useState<Profile>()
  const [network, networkStatus] = useState<'connecting' | 'connected' | 'offline'>('connecting')
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [memories, setMemories] = useState<Memory[]>([])
  const [book, showBook] = useState(false)
  const [selection, select] = useState<number>()
  const [modal, open] = useState<Modal>(null)
  const [notice, report] = useState('')
  const [pending, setPending] = useState(false)
  const [thinking, think] = useState(false)
  const [partial, setPartial] = useState('')
  const [proactive, toggleProactive] = useState(false)
  const [readAloud, toggleSpeech] = useState(false)
  const [drafting, writing] = useState(false)
  const [memoVersion, refreshMemo] = useState(0)
  const voice = useLipSync(report)
  const ready = network === 'connected' && !!user
  const guest = !user || user.guest
  const name = user?.ai_name || '小晴'

  const reply = useEffectEvent((item: Reply) => {
    if (item.type === 'audio_stream') {
      if (readAloud) voice.play('', item.audio)
    } else if (item.type === 'asr_result') {
      setMessages(list => [...list, { role: 'user', content: item.text }])
    } else if (item.type === 'text_delta') {
      setPartial(current => current + item.text)
    } else if (item.type === 'text') {
      setPartial('')
      think(false)
      setMessages(list => [...list, {
        role: 'assistant', content: item.text, sources: item.sources, proactive: item.proactive,
      }])
      setUser(profile => profile && { ...profile, mood: item.mood || profile.mood, mode: item.mode || profile.mode })
      if (readAloud && !user?.tts) voice.play(item.text)
    }
  })

  const reset = useEffectEvent(() => {
    voice.stop()
    setPartial('')
    report('')
    toggleProactive(false)
    toggleSpeech(false)
    writing(false)
    think(false)
    setPending(false)
    setUser(undefined)
    setMessages([])
    setMemories([])
    showBook(false)
    select(undefined)
  })

  useEffect(() => {
    socket.on('connect', () => {
      networkStatus('connected')
      socket.emit('guest_login', {})
    })
    socket.on('connect_error', () => networkStatus('offline'))
    socket.on('disconnect', () => {
      networkStatus('offline')
      reset()
      open(null)
    })
    socket.on('reply', item => reply(item))
    socket.on('register_response', (res: Status) => {
      setPending(false)
      if (res.success) open('login')
      report(res.success ? '创建成功，请登录。' : res.message || '注册失败')
    })
    socket.on('login_response', (res: Profile & Status) => {
      setPending(false)
      if (!res.success) return report(res.message || '登录失败')
      reset()
      open(null)
      setUser(res)
    })
    socket.on('mood_reset', (mood: Profile['mood']) => setUser(current => current && { ...current, mood }))
    socket.on('profile_updated', (profile: Profile) => {
      setUser(current => current && { ...current, ...profile })
      setPending(false)
      open(null)
      report('伙伴设定已保存')
    })
    socket.on('memories_data', (items: Memory[]) => {
      setMemories(items)
      setPending(false)
      refreshMemo(i => i + 1)
    })
    socket.on('history_data', (entries: ChatMessage[]) => setMessages(entries))
    socket.on('app_error', (err: { message: string }) => {
      setPending(false)
      setPartial('')
      think(false)
      report(err.message)
    })
    socket.connect()
    return () => { socket.removeAllListeners(); socket.disconnect() }
  }, [])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => report(''), 5000)
    return () => clearTimeout(timer)
  }, [notice])
  useEffect(() => {
    if (!proactive || !ready || drafting || thinking || modal || book || messages.at(-1)?.proactive) return
    let timer: ReturnType<typeof setTimeout>
    function schedule() {
      clearTimeout(timer)
      if (document.visibilityState !== 'visible') return
      timer = setTimeout(() => {
        if (socket.connected) socket.emit('nudge', { speak: readAloud })
      }, 90_000)
    }
    schedule()
    document.addEventListener('visibilitychange', schedule)
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', schedule) }
  }, [proactive, ready, drafting, thinking, modal, book, messages, readAloud])

  const send: SendMessage = (type, content) => {
    if (!ready || !socket.connected || thinking || !content.trim()) return
    voice.stop()
    setPartial('')
    think(true)
    socket.emit('message', { type, content, speak: readAloud })
    if (type === 'chat') setMessages(list => [...list, { role: 'user', content }])
  }
  function submit(event: string, data: object) {
    if (!socket.connected || pending) return
    setPending(true)
    socket.emit(event, data)
  }
  function authenticate(data: AuthData) {
    submit(modal === 'login' ? 'login' : 'register', data)
  }
  function logout() {
    socket.emit('logout', {})
    socket.disconnect()
    socket.connect()
  }
  function visit(id?: number) {
    select(id)
    showBook(true)
  }
  function settings() {
    if (ready) open('settings')
    else report('请先连接本地服务。')
  }

  return <div className={'app' + (compact ? ' compact' : '') + (book ? ' reading' : '')}>
    <header className="topbar">
      <div className="brand"><img src="/cloud.svg" alt="" /><span>Digital Life</span></div>
      <nav aria-label="工作区">
        <button aria-pressed={!book} onClick={() => showBook(false)}><Icon name="chat"/>对话</button>
        <button aria-pressed={book} onClick={() => visit()}><Icon name="book"/>记忆库
          {!!memories.length && <small>{memories.length}</small>}
        </button>
      </nav>
      <div className="account">
        {window.digitalWindow && <button className="icon" title="切换悬浮窗 (Ctrl+Shift+Space)"
          aria-label="切换悬浮窗" onClick={() => window.digitalWindow?.toggle()}><Icon name="float" size={20}/></button>}
        <button className="login" disabled={!ready || thinking} onClick={() => guest ? open('login') : settings()}>
          <Icon name="person" size={17}/><span>{guest ? '登录' : user.username}</span>
        </button>
        <button className="icon" title="伙伴设置" aria-label="伙伴设置" onClick={settings}><Icon name="settings" size={21}/></button>
      </div>
    </header>
    <main>
      <Stage key={compact ? 'compact' : 'standard'} compact={compact} name={name}
        mood={user?.mood?.label || 'neutral'} thinking={thinking}
        speaking={voice.speaking} readLevel={voice.readLevel} report={report}/>
      <section className="workspace" aria-label={book ? '记忆库' : '对话'}>
        {network !== 'connected' && <div className="connection" role="status">
          {network === 'connecting' ? '正在连接…' : '连接中断，请检查本地服务。'}
          {network === 'offline' && <button onClick={() => socket.connect()}>重新连接</button>}
        </div>}
        <ChatUI key={user ? (guest ? 'guest' : 'account-' + user.username) : 'waiting'} hidden={book}
          user={user} pending={thinking} messages={messages} partial={partial}
          proactive={proactive} toggleProactive={toggleProactive} settings={settings} report={report} visit={visit}
          send={send} writing={writing} readAloud={readAloud} toggleSpeech={v => { voice.stop(); toggleSpeech(v) }}
          speaking={voice.speaking} speak={voice.speaking ? voice.stop : voice.play} clear={() => open('clear')}
          login={() => open('login')}/>
        {book && <MemoryBook key={memoVersion} memories={memories} initial={selection}
          disabled={!ready || pending || thinking} send={submit} back={() => showBook(false)}/>}
      </section>
    </main>
    {modal && <AuthOverlay close={() => open(null)} title={
      modal === 'settings' ? '伙伴设置' : modal === 'login' ? '登录' : modal === 'register' ? '创建账号' : '清空对话？'
    }>
      {(modal === 'login' || modal === 'register') && <Dashboard.Auth registering={modal === 'register'}
        toggle={() => open(modal === 'login' ? 'register' : 'login')} send={authenticate} disabled={!ready || pending}/>}
      {modal === 'settings' && user && <Dashboard user={user} send={data => submit('update_profile', data)}
        disabled={pending || thinking} logout={logout} login={() => open('login')}/>}
      {modal === 'clear' && <>
        <p>此操作无法撤销，记忆库中的内容会保留。</p>
        <div className="actions"><button onClick={() => open(null)}>取消</button>
          <button className="primary danger" onClick={() => { voice.stop(); socket.emit('clear_history', {}); open(null) }}>清空对话</button>
        </div>
      </>}
    </AuthOverlay>}
    {notice && <button role="status" className="notice" onClick={() => report('')}>{notice}<Icon name="close" size={15}/></button>}
  </div>
}
