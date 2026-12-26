import { useState } from 'react'
import { modes, type AuthData, type Mode, type Profile, type ProfileData } from '../types'

const defaults = {
  ai_name: '小晴', ai_persona: '你是小晴，一个温柔、好奇的数字伙伴。用自然、简短的中文和我交流，记得我们聊过的事。',
}

function Persona({ profile = defaults }: { profile?: typeof defaults }) {
  return <>
    <label>伙伴昵称<input required maxLength={32} name="ai_name" defaultValue={profile.ai_name}/></label>
    <label>性格设定<textarea required rows={3} maxLength={1500} name="ai_persona" defaultValue={profile.ai_persona}/></label>
  </>
}

function Auth({ registering, toggle, send, disabled }: {
  registering: boolean, toggle: () => void, send: (data: AuthData) => void, disabled: boolean,
}) {
  return <form onSubmit={event => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    send({ username: String(data.get('username')).trim(), password: String(data.get('password')),
      ...(registering && { ai_name: String(data.get('ai_name')).trim(), ai_persona: String(data.get('ai_persona')).trim() }) })
  }}>
    <p className="hint">登录后可长期保存对话和记忆。访客内容不会转入账号。</p>
    <label>用户名<input required name="username" maxLength={32} autoComplete="username" placeholder="输入用户名"/></label>
    <label>密码<input required name="password" type="password" minLength={6} maxLength={128}
      autoComplete={registering ? 'new-password' : 'current-password'} placeholder="至少 6 个字符"/></label>
    {registering && <Persona/>}
    <button className="primary" disabled={disabled}>{registering ? '注册' : '登录'}</button>
    <button type="button" className="link" disabled={disabled} onClick={toggle}>
      {registering ? '已有账号，去登录' : '还没有账号？去注册'}
    </button>
  </form>
}

export function Dashboard({ user, send, disabled, logout, login }: {
  user: Profile, send: (data: ProfileData) => void, disabled: boolean, logout: () => void, login: () => void,
}) {
  const [mode, select] = useState(user.mode)
  return <form onSubmit={event => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    send({ ai_name: String(data.get('ai_name')).trim(), ai_persona: String(data.get('ai_persona')).trim(), mode })
  }}>
    <Persona profile={user}/>
    <label>对话模式<select value={mode} onChange={e => select(e.target.value as Mode)}>
      {(Object.keys(modes) as Mode[]).map(key => <option key={key} value={key} disabled={!user.modes.includes(key)}>
        {modes[key]}{user.modes.includes(key) ? '' : user.guest ? '（需登录）' : '（未配置）'}
      </option>)}
    </select></label>
    <p className="hint">{mode === 'cloud' ? '对话、相关记忆和人格设定会发送到配置的云服务。'
      : mode === 'local' ? '已选择本地模型。请确认本地推理服务正在运行。'
      : '离线模式根据已有记忆回答，不调用大模型。性格设定在启用模型后生效。'}</p>
    <button disabled={disabled} className="primary">保存设置</button>
    <button type="button" className="link" disabled={disabled} onClick={user.guest ? login : logout}>
      {user.guest ? '登录或注册' : '退出登录'}
    </button>
  </form>
}

Dashboard.Auth = Auth
