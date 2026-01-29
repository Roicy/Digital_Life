import { useState, useEffect, useRef } from 'react';
import io, { Socket } from 'socket.io-client';
import { ChatUI } from './components/ChatUI';
import { GameScene } from './components/GameScene';
import { AuthOverlay } from './components/AuthOverlay';
import { Dashboard } from './components/Dashboard';
import { useRecorder } from './hooks/useRecorder';
import type { ChatMessage } from './types';

function App() {
  // --- 基础状态 ---
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [socketConnected, setSocketConnected] = useState(false);
  const [currentAudioUrl, setCurrentAudioUrl] = useState<string | null>(null);
  const [currentExpression, setCurrentExpression] = useState<string>('neutral');
  const [isThinking, setIsThinking] = useState(false);

  // --- 用户系统状态 ---
  const [user, setUser] = useState<{ name: string; persona: string } | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [showDashboard, setShowDashboard] = useState(false);

  // --- Refs & Hooks ---
  const socketRef = useRef<Socket | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const { isRecording, startRecording, stopRecording } = useRecorder();

  // 1. 初始化摄像头 (AR 背景)
  useEffect(() => {
    const startCamera = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ 
          video: { 
            facingMode: 'user', 
            width: { ideal: 1280 },
            height: { ideal: 720 }
          }, 
          audio: false 
        });
        
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch (err) {
        console.error("❌ 无法启动摄像头:", err);
      }
    };
    startCamera();
  }, []);

  // 2. Socket 连接与事件监听
  useEffect(() => {
    const socket = io('http://localhost:8000', { transports: ['websocket'] });
    socketRef.current = socket;

    socket.on('connect', () => {
      console.log('✅ 连接成功');
      setSocketConnected(true);
    });
    
    socket.on('disconnect', () => setSocketConnected(false));

    // --- 消息回复监听 ---
    socket.on('reply', (data: any) => {
      setIsThinking(false);
      
      if (data.type === 'expression') {
        setCurrentExpression(data.content || data.name);
      } 
      else if (data.type === 'audio_stream' && data.audio) {
        try {
          const byteCharacters = atob(data.audio);
          const byteNumbers = new Array(byteCharacters.length);
          for (let i = 0; i < byteCharacters.length; i++) {
            byteNumbers[i] = byteCharacters.charCodeAt(i);
          }
          const blob = new Blob([new Uint8Array(byteNumbers)], { type: 'audio/mp3' });
          const audioUrl = URL.createObjectURL(blob);
          setCurrentAudioUrl(audioUrl);
          
          if (data.text) {
             setMessages(prev => [...prev, { role: 'server', content: data.text, type: 'text' }]);
          }
        } catch (e) {
          console.error('音频解码错误', e);
        }
      } 
      else if (data.type === 'asr_result') {
        // ASR 识别中间结果，暂时不操作
      }
      else {
        const text = data.text || data.payload;
        if (text) setMessages(prev => [...prev, { role: 'server', content: text, type: 'text' }]);
      }
    });

    // --- 认证事件监听 ---
    socket.on('register_response', (res: any) => {
      setAuthLoading(false);
      if (res.success) {
        alert('🎉 创造成功！请登录唤醒TA。');
      } else {
        alert('❌ 注册失败: ' + res.message);
      }
    });

    socket.on('login_response', (res: any) => {
      setAuthLoading(false);
      if (res.success) {
        // 登录成功，保存用户信息
        setUser({ 
          name: res.ai_name, 
          persona: res.ai_persona 
        });
      } else {
        alert('❌ 登录失败: ' + (res.message || '未知错误'));
      }
    });

    socket.on('profile_updated', () => {
      console.log('资料已更新');
    });

    return () => { socket.disconnect(); };
  }, []);

  // --- 交互处理函数 ---

  const handleLogin = (data: any) => {
    if (!socketRef.current) return;
    setAuthLoading(true);
    socketRef.current.emit('login', data);
  };

  const handleRegister = (data: any) => {
    if (!socketRef.current) return;
    setAuthLoading(true);
    socketRef.current.emit('register', data);
  };

  const handleSend = () => {
    if (!inputValue.trim() || !socketRef.current) return;
    setIsThinking(true);
    setCurrentExpression('neutral');
    socketRef.current.emit('message', { type: 'chat', content: inputValue });
    setMessages(prev => [...prev, { role: 'user', content: inputValue, type: 'text' }]);
    setInputValue('');
  };

  const handleStartRecording = async () => {
    if (!socketConnected) return;
    await startRecording();
  };

  const handleStopRecording = async () => {
    if (!isRecording) return;
    const result = await stopRecording();
    
    if (result && socketRef.current) {
      setMessages(prev => [...prev, { 
        role: 'user', 
        content: '语音消息', 
        type: 'audio', 
        audioUrl: result.audioUrl 
      }]);
      
      setIsThinking(true); 
      setCurrentExpression('neutral');
      socketRef.current.emit('message', { type: 'audio', content: result.base64 });
    }
  };

  return (
    <div style={{ width: '100vw', height: '100vh', position: 'relative', overflow: 'hidden', background: '#000' }}>
      
      {/* 1. AR 背景层 */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        style={{
          position: 'absolute', top: 0, left: 0, width: '100%', height: '100%',
          objectFit: 'cover', zIndex: 0, transform: 'scaleX(-1)'
        }}
      />

      {/* 2. 3D 场景层 */}
      <div style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', zIndex: 1 }}>
        <GameScene 
          currentAudioUrl={currentAudioUrl}
          currentExpression={currentExpression}
          isThinking={isThinking}
        />
      </div>

      {/* 3. UI 层 (根据登录状态切换) */}
      {user ? (
        <>
          {/* 右上角设置按钮 */}
          <button 
            onClick={() => setShowDashboard(true)}
            style={{
              position: 'absolute', top: '20px', left: '60px', // 放在侧边栏左侧
              zIndex: 50, background: 'rgba(255,255,255,0.8)', backdropFilter: 'blur(5px)',
              border: 'none', borderRadius: '50%', width: '40px', height: '40px',
              fontSize: '20px', cursor: 'pointer', boxShadow: '0 4px 10px rgba(0,0,0,0.1)',
              display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}
            title="管理伴侣"
          >
            ⚙️
          </button>

          <ChatUI 
            messages={messages}
            inputValue={inputValue}
            setInputValue={setInputValue}
            handleSend={handleSend}
            socketConnected={socketConnected}
            isThinking={isThinking}
            handleStartRecording={handleStartRecording}
            handleStopRecording={handleStopRecording}
            isRecording={isRecording}
          />

          {/* 管理面板弹窗 */}
          {showDashboard && (
            <Dashboard 
              socket={socketRef.current}
              currentName={user.name}
              currentPersona={user.persona}
              onClose={() => setShowDashboard(false)}
            />
          )}
        </>
      ) : (
        <AuthOverlay 
          onLogin={handleLogin}
          onRegister={handleRegister}
          isLoading={authLoading}
        />
      )}
    </div>
  );
}

export default App;