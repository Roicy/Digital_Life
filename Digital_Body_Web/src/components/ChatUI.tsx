import React, { useRef, useEffect } from 'react'; // 引用 App 里定义的接口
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
      position: 'absolute', bottom: '30px', left: '50%', transform: 'translateX(-50%)',
      width: '90%', maxWidth: '600px', display: 'flex', flexDirection: 'column', gap: '10px', zIndex: 10
    }}>
      {/* 消息记录 */}
      <div style={{
        height: '300px', background: 'rgba(255, 255, 255, 0.95)', borderRadius: '16px', padding: '20px',
        overflowY: 'auto', boxShadow: '0 8px 32px rgba(0,0,0,0.1)', backdropFilter: 'blur(10px)',
        display: 'flex', flexDirection: 'column', gap: '12px'
      }}>
        {messages.length === 0 && (
          <div style={{ textAlign: 'center', color: '#888', marginTop: '40px' }}>🔮 等待大脑连接...</div>
        )}

        {messages.map((msg, i) => (
          <div key={i} style={{
            alignSelf: msg.role === 'user' ? 'flex-end' : 'flex-start',
            background: msg.role === 'user' ? '#007AFF' : '#E9E9EB',
            color: msg.role === 'user' ? 'white' : '#000',
            padding: '10px 16px',
            borderRadius: '18px',
            borderBottomRightRadius: msg.role === 'user' ? '4px' : '18px',
            borderBottomLeftRadius: msg.role === 'server' ? '4px' : '18px',
            maxWidth: '80%', lineHeight: '1.4', fontSize: '15px',
            display: 'flex', alignItems: 'center'
          }}>
            {/* 核心修改：如果是音频，显示播放器；如果是文本，显示文字 */}
            {msg.type === 'audio' && msg.audioUrl ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                <span style={{ fontSize: '20px' }}>🎤</span>
                <audio 
                  controls 
                  src={msg.audioUrl} 
                  style={{ height: '30px', width: '200px', borderRadius: '15px' }} 
                />
              </div>
            ) : (
              msg.content
            )}
          </div>
        ))}
        
        {isThinking && (
          <div style={{ alignSelf: 'flex-start', color: '#666', fontSize: '12px', paddingLeft: '4px' }}>
            💭 正在思考...
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* 底部操作栏 */}
      <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
        <button
          onMouseDown={handleStartRecording} onMouseUp={handleStopRecording}
          onTouchStart={handleStartRecording} onTouchEnd={handleStopRecording}
          disabled={!socketConnected || isThinking}
          style={{
            height: '48px', minWidth: '48px', borderRadius: '24px', border: 'none',
            background: isRecording ? '#FF3B30' : '#E9E9EB',
            color: isRecording ? 'white' : '#007AFF', cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px',
            boxShadow: isRecording ? '0 0 15px rgba(255, 59, 48, 0.5)' : 'none'
          }}
        >
           {isRecording ? '🛑' : '🎤'}
        </button>

        <input
          value={inputValue} onChange={e => setInputValue(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleSend()}
          style={{ flex: 1, padding: '14px', borderRadius: '12px', border: 'none', outline: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.05)', fontSize: '16px' }}
          placeholder={isRecording ? "正在听..." : "输入消息..."} disabled={isRecording}
        />

        <button
          onClick={handleSend} disabled={!socketConnected || !inputValue.trim()}
          style={{ padding: '0 24px', height: '48px', borderRadius: '12px', border: 'none', background: socketConnected ? '#34C759' : '#8E8E93', color: 'white', fontWeight: '600', cursor: socketConnected ? 'pointer' : 'not-allowed' }}
        >
          发送
        </button>
      </div>
      
      {isRecording && (
        <div style={{ position: 'absolute', top: '-40px', left: '50%', transform: 'translateX(-50%)', background: 'rgba(0,0,0,0.7)', color: 'white', padding: '5px 12px', borderRadius: '20px', fontSize: '12px' }}>
          松开结束录音
        </div>
      )}
    </div>
  );
};