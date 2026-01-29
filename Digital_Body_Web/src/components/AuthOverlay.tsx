import React, { useState } from 'react';

interface AuthOverlayProps {
  onLogin: (data: any) => void;
  onRegister: (data: any) => void;
  isLoading: boolean;
}

export const AuthOverlay: React.FC<AuthOverlayProps> = ({ onLogin, onRegister, isLoading }) => {
  const [isLoginMode, setIsLoginMode] = useState(true);
  
  // 表单状态
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [aiName, setAiName] = useState('');
  const [aiPersona, setAiPersona] = useState('你是我的数字亲人，性格温柔体贴，喜欢陪我聊天和玩游戏。');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoginMode) {
      onLogin({ username, password });
    } else {
      onRegister({ username, password, ai_name: aiName, ai_persona: aiPersona });
    }
  };

  return (
    <div style={{
      position: 'absolute', top: 0, left: 0, width: '100%', height: '100%',
      display: 'flex', justifyContent: 'center', alignItems: 'center',
      zIndex: 100, // 最高层级
      background: 'rgba(0,0,0,0.6)', // 半透明遮罩
      backdropFilter: 'blur(8px)'
    }}>
      <div style={{
        width: '400px',
        background: 'rgba(255, 255, 255, 0.95)',
        borderRadius: '24px',
        padding: '30px',
        boxShadow: '0 20px 50px rgba(0,0,0,0.3)',
        display: 'flex', flexDirection: 'column', gap: '20px'
      }}>
        <h2 style={{ margin: 0, textAlign: 'center', color: '#333' }}>
          {isLoginMode ? '唤醒你的数字生命' : '创造你的专属伴侣'}
        </h2>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
          <input
            type="text" placeholder="账号 / 用户名"
            value={username} onChange={e => setUsername(e.target.value)}
            required
            style={inputStyle}
          />
          <input
            type="password" placeholder="密码"
            value={password} onChange={e => setPassword(e.target.value)}
            required
            style={inputStyle}
          />

          {!isLoginMode && (
            <>
              <input
                type="text" placeholder="给TA起个名字 (如: 小菲)"
                value={aiName} onChange={e => setAiName(e.target.value)}
                required
                style={inputStyle}
              />
              <textarea
                placeholder="告诉TA要做什么? (例如: 你是我的数字亲人，性格温柔体贴...)"
                value={aiPersona} onChange={e => setAiPersona(e.target.value)}
                required
                style={{ ...inputStyle, height: '100px', resize: 'none' }}
              />
            </>
          )}

          <button 
            type="submit" 
            disabled={isLoading}
            style={{
              padding: '12px', borderRadius: '12px', border: 'none',
              background: '#007AFF', color: 'white', fontSize: '16px', fontWeight: 'bold',
              cursor: isLoading ? 'not-allowed' : 'pointer', opacity: isLoading ? 0.7 : 1
            }}
          >
            {isLoading ? '处理中...' : (isLoginMode ? '进入世界' : '开始创造')}
          </button>
        </form>

        <div style={{ textAlign: 'center', fontSize: '14px', color: '#666' }}>
          {isLoginMode ? '还没有伴侣? ' : '已有账号? '}
          <span 
            onClick={() => setIsLoginMode(!isLoginMode)}
            style={{ color: '#007AFF', cursor: 'pointer', fontWeight: 'bold' }}
          >
            {isLoginMode ? '去创造一个' : '直接登录'}
          </span>
        </div>
      </div>
    </div>
  );
};

const inputStyle = {
  padding: '12px',
  borderRadius: '12px',
  border: '1px solid #ddd',
  outline: 'none',
  fontSize: '14px',
  background: '#f9f9f9'
};