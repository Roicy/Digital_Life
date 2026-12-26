import { useEffect, useRef, useState } from 'react'
import { useRecorder } from '../hooks/useRecorder'
import { modes, type ChatMessage, type Profile, type SendMessage } from '../types'
import { Icon } from './Icon'

interface Props {
  hidden: boolean
  user?: Profile
  pending: boolean
  partial: string
  messages: ChatMessage[]
  proactive: boolean
  toggleProactive: (enabled: boolean) => void
  readAloud: boolean
  toggleSpeech: (enabled: boolean) => void
  settings: () => void
  report: (message: string) => void
  visit: (id: number) => void
  writing: (busy: boolean) => void
  send: SendMessage
  speak: (text: string) => void
  speaking: boolean
  clear: () => void
  login: () => void
}

function Welcome({ name, choose, disabled }: { name: string, choose: (text: string) => void, disabled: boolean }) {
  const h = new Date().getHours()
  const greeting = h < 6 ? '夜深了' : h < 11 ? '早上好' : h < 14 ? '中午好' : h < 18 ? '下午好' : '晚上好'
  return <div className="welcome">
    <svg className="plane" viewBox="0 0 190 96" fill="none" aria-hidden="true">
      <path d="M3 78Q68 94 72 56C74 28 30 46 57 70Q77 87 118 48" stroke="#8cb5ee" strokeWidth="2" strokeLinecap="round" strokeDasharray="4 6"/>
      <path d="M86 31 179 6l-41 68-14-23-18 8 2-20Z" fill="#478bfa"/>
      <path d="M86 31 179 6l-68 36z" fill="#89bbff"/>
      <path d="M110 42 179 6l-56 44-17 9z" fill="#2560ca"/>
      <path d="m179 6-55 45 14 23z" fill="#679ffa"/>
      <path d="M49 9q1 10 12 11-11 1-12 11-1-10-11-11Q48 19 49 9m117 52q1 6 7 7-6 1-7 7-1-6-7-7 6-1 7-7" fill="#ffbe4a"/>
    </svg>
    <h1>{greeting}，我是{name}。</h1>
    <p>告诉我一件想让我记住的事吧。</p>
    <div className="ideas">
      <button disabled={disabled} onClick={() => choose('记住我喜欢喝冰美式')}><Icon name="coffee"/>记住我喜欢喝冰美式<Icon name="chevron" size={15}/></button>
      <button disabled={disabled} onClick={() => choose('你还记得我喜欢什么吗？')}><Icon name="sparkle"/>你还记得我喜欢什么吗？<Icon name="chevron" size={15}/></button>
    </div>
  </div>
}

export function ChatUI(props: Props) {
  const { user, messages, hidden, pending, proactive, readAloud, send, report, writing } = props
  const [draft, edit] = useState('')
  const thread = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const recorder = useRecorder(data => send('audio', data), report)
  const recording = recorder.state === 'recording'
  const busy = recorder.state !== 'idle'
  const disabled = !user || busy || pending
  const name = user?.ai_name || '小晴'
  const latest = messages.at(-1)

  useEffect(() => { writing(busy || !!draft) }, [busy, draft, writing])
  useEffect(() => {
    if (!hidden && thread.current) thread.current.scrollTop = thread.current.scrollHeight
  }, [messages, pending, hidden, props.partial])
  useEffect(() => {
    const panel = thread.current
    if (!panel) return
    const observer = new ResizeObserver(() => { panel.scrollTop = panel.scrollHeight })
    observer.observe(panel)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (!input.current) return
    input.current.style.height = 'auto'
    input.current.style.height = input.current.scrollHeight + 'px'
  }, [draft, hidden])

  function submit() {
    if (disabled || !draft.trim()) return
    send('chat', draft.trim())
    edit('')
    input.current?.focus()
  }
  return <div className="chat" hidden={hidden}>
    <div className="row tools">
      <button onClick={props.settings} className="model">
        <i className={user ? 'online' : ''}/>{user ? modes[user.mode] : '未连接'}<Icon name="chevron" size={14}/>
      </button>
      <div className="utilities">
        <button className="proactive" role="switch" aria-checked={proactive} disabled={!user}
          title="对话空闲 90 秒后，伙伴会主动和你聊天"
          onClick={() => {
            props.toggleProactive(!proactive)
            if (!proactive) report('开启后，留在对话页 90 秒不输入，伙伴会主动问候。')
          }}>主动陪伴<span/></button>
        <button className="icon" aria-pressed={readAloud} aria-label="自动朗读" title={readAloud ? '关闭自动朗读' : '开启自动朗读'}
          onClick={() => {
            props.toggleSpeech(!readAloud)
            if (!readAloud && user?.tts) report('云端朗读已开启，回复会发送给语音服务。')
          }}><Icon name={readAloud ? 'sound' : 'mute'}/></button>
        {messages.length > 0 && <button className="icon" title="清空对话" aria-label="清空对话" disabled={disabled} onClick={props.clear}><Icon name="trash" size={17}/></button>}
      </div>
    </div>
    <div ref={thread} className="thread" role="log" aria-label="对话记录">
      {!messages.length && !pending && <Welcome name={name} choose={value => send('chat', value)} disabled={disabled}/>}
      {messages.map((m, i) => <article className={'line ' + m.role} key={i}>
        {m.role === 'assistant' && <img className="portrait" src="/sky-friend.svg" alt={name}/>}
        <div className="message">
          {m.proactive && <small>主动问候</small>}
          <div className="bubble">{m.content}</div>
          {m.role === 'assistant' && <div className="trace">
            <button title={props.speaking ? '停止朗读' : '朗读此条'} aria-label={props.speaking ? '停止朗读' : '朗读此条'}
              onClick={() => props.speak(m.content)}><Icon name={props.speaking ? 'stop' : 'sound'} size={15}/></button>
            {m.sources?.map((item, n) => <button key={item.id} title={item.content} onClick={() => props.visit(item.id)}>
              <Icon name="book" size={14}/>记忆 {n + 1}<span>{item.content}</span></button>)}
          </div>}
        </div>
      </article>)}
      {pending && (props.partial
        ? <article className="line assistant" aria-busy="true">
          <img className="portrait" src="/sky-friend.svg" alt={name}/>
          <div className="message"><div className="bubble stream">{props.partial}</div></div>
        </article>
        : <p className="thinking" role="status">{latest?.role === 'user' ? '正在想…' : '正在听…'}</p>)}
    </div>
    {latest?.role === 'assistant' && messages.length === 2 && messages[0].content.includes('冰美式') &&
      <button className="followup" disabled={disabled} onClick={() => send('chat', '我喜欢喝什么？')}>我喜欢喝什么？<Icon name="chevron" size={15}/></button>}
    <div className="composer">
      {recording ? <>
        <button className="icon" aria-label="取消录音" onClick={recorder.cancel}><Icon name="close"/></button>
        <span className="recording">录音中，最长 30 秒</span>
        <button className="primary" onClick={recorder.finish}>发送语音</button>
      </> : <>
        <button className="icon" aria-label="语音输入" title="语音输入" disabled={disabled}
          onClick={() => user?.asr ? recorder.start() : report('语音输入未启用。请在服务端配置语音识别，或使用文字聊天。')}><Icon name="mic" size={21}/></button>
        <textarea ref={input} rows={1} aria-label="消息" placeholder={busy ? '正在准备语音…' : '和' + name + '说点什么…'}
          value={draft} disabled={busy} maxLength={2000} onChange={event => edit(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault()
              submit()
            }
          }}/>
        <button className="send" aria-label="发送" title="发送" onClick={submit} disabled={disabled || !draft.trim()}><Icon name="send" size={22}/></button>
      </>}
    </div>
    <div className="privacy">{!user || user.guest ?
      <>访客记忆在断开后消失。<button className="link" disabled={!user || pending} onClick={props.login}>登录后保留</button></> :
      user.mode === 'cloud' ? '当前使用云端模型' : '对话和记忆保存在本地服务中'}</div>
  </div>
}
