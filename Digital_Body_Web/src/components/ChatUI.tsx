import React, { useRef, useEffect } from 'react';
import type { ChatMessage } from '../types';

interface ChatUIProps {
  messages: ChatMessage[];
  inputValue: string;
  setInputValue: (val: string) => void;
  handleSend: () => void;
  handleStartRecording: () => void;
  handleStopRecording: () => void;
  isRecording: boolean;
  socketConnected: boolean;
  isThinking: boolean;
}

export const ChatUI: React.FC<ChatUIProps> = ({
  messages,
  inputValue,
  setInputValue,
  handleSend,
  handleStartRecording,
  handleStopRecording,
  isRecording,
  socketConnected,
  isThinking
}) => {
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  return (
    <div style={{
      // --- 核心修改：改为右侧侧边栏布局 ---
      position: 'absolute',
      top: '20px',
      right: '20px',
      bottom: '20px', // 上下都留空，形成悬浮感
      width: '480px', // 固定宽度
      display: 'flex',
      flexDirection: 'column',
      gap: '10px',
      zIndex: 10,
      pointerEvents: 'none' // 让点击穿透空白区域（如果需要点后面的3D模型）
    }}>
      
      {/* 1. 消息记录区 */}
      <div style={{
        flex: 1, // 自动撑满剩余高度
        background: 'rgba(255, 255, 255, 0.8)', // 稍微透明一点，更有科技感
        borderRadius: '20px',
        padding: '20px',
        overflowY: 'auto',
        boxShadow: '0 8px 32px rgba(0,0,0,0.1)',
        backdropFilter: 'blur(12px)', // 毛玻璃效果
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        pointerEvents: 'auto' // 恢复点击
      }}>
        {messages.length === 0 && (
          <div style={{ textAlign: 'center', color: '#666', marginTop: '50%', transform: 'translateY(-50%)' }}>
            🔮 正在连接现实...
          </div>
        )}

        {messages.map((msg, i) => (
          <div key={i} style={{
            alignSelf: msg.role === 'user' ? 'flex-end' : 'flex-start',
            background: msg.role === 'user' ? '#007AFF' : '#fff',
            color: msg.role === 'user' ? 'white' : '#333',
            padding: '10px 14px',
            borderRadius: '16px',
            borderBottomRightRadius: msg.role === 'user' ? '2px' : '16px',
            borderBottomLeftRadius: msg.role === 'server' ? '2px' : '16px',
            maxWidth: '90%',
            fontSize: '14px',
            lineHeight: '1.5',
            boxShadow: '0 2px 4px rgba(0,0,0,0.05)'
          }}>
            {msg.type === 'audio' && msg.audioUrl ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                <span>🎤</span>
                <audio controls src={msg.audioUrl} style={{ height: '24px', width: '160px' }} />
              </div>
            ) : (
              msg.content
            )}
          </div>
        ))}
        
        {isThinking && (
          <div style={{ alignSelf: 'flex-start', color: '#666', fontSize: '12px', paddingLeft: '4px' }}>
            💭 思考中...
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* 2. 底部输入区 */}
      <div style={{ 
        display: 'flex', 
        gap: '8px', 
        alignItems: 'center',
        background: 'rgba(255,255,255,0.9)',
        padding: '10px',
        borderRadius: '20px',
        pointerEvents: 'auto',
        boxShadow: '0 4px 12px rgba(0,0,0,0.05)'
      }}>
        {/* 语音按钮 (圆形) */}
        <button
          onMouseDown={handleStartRecording} onMouseUp={handleStopRecording}
          onTouchStart={handleStartRecording} onTouchEnd={handleStopRecording}
          disabled={!socketConnected || isThinking}
          style={{
            height: '40px', width: '40px', borderRadius: '50%', border: 'none',
            background: isRecording ? '#FF3B30' : '#f0f0f0',
            color: isRecording ? 'white' : '#007AFF',
            cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '18px', flexShrink: 0
          }}
        >
           {isRecording ? '🛑' : '🎤'}
        </button>

        {/* 输入框 */}
        <input
          value={inputValue} onChange={e => setInputValue(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleSend()}
          style={{ 
            flex: 1, padding: '10px', borderRadius: '12px', border: 'none', 
            outline: 'none', background: '#f5f5f7', fontSize: '14px' 
          }}
          placeholder={isRecording ? "正在听..." : "说点什么..."} 
          disabled={isRecording}
        />

        {/* 发送按钮 (圆形) */}
        <button
          onClick={handleSend} disabled={!socketConnected || !inputValue.trim()}
          style={{ 
            height: '40px', width: '40px', borderRadius: '50%', border: 'none',
            background: socketConnected ? '#34C759' : '#ccc',
            color: 'white', cursor: socketConnected ? 'pointer' : 'not-allowed',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '16px', flexShrink: 0
          }}
        >
          ➤
        </button>
      </div>
      
      {isRecording && (
        <div style={{ 
          position: 'absolute', bottom: '80px', left: '50%', transform: 'translateX(-50%)', 
          background: 'rgba(0,0,0,0.7)', color: 'white', padding: '6px 12px', 
          borderRadius: '20px', fontSize: '12px', whiteSpace: 'nowrap' 
        }}>
          松开结束
        </div>
      )}
    </div>
  );
};