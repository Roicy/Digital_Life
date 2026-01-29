import { useState, useEffect, useRef } from 'react';
import io, { Socket } from 'socket.io-client';
import { ChatUI } from './components/ChatUI';
import { GameScene } from './components/GameScene';
import { useRecorder } from './hooks/useRecorder';
import type { ChatMessage } from './types'; // <--- 新增这行引入

// 扩展消息接口
// export interface ChatMessage {
//   role: 'user' | 'server';
//   content: string;
//   type?: 'text' | 'audio'; // 新增类型
//   audioUrl?: string;       // 新增音频地址
// }

function App() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [socketConnected, setSocketConnected] = useState(false);
  const [currentAudioUrl, setCurrentAudioUrl] = useState<string | null>(null);
  const [currentExpression, setCurrentExpression] = useState<string>('neutral');
  const [isThinking, setIsThinking] = useState(false);

  const socketRef = useRef<Socket | null>(null);
  const { isRecording, startRecording, stopRecording } = useRecorder();

  useEffect(() => {
    const socket = io('http://localhost:8000', { transports: ['websocket'] });
    socketRef.current = socket;

    socket.on('connect', () => {
      console.log('✅ 大脑连接成功');
      setSocketConnected(true);
    });
    socket.on('disconnect', () => setSocketConnected(false));

    socket.on('reply', (data: any) => {
      setIsThinking(false);
      
      if (data.type === 'expression') {
        setCurrentExpression(data.content || data.name);
      } 
      else if (data.type === 'audio_stream' && data.audio) {
        // 播放语音回复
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
        // ASR 识别结果 (后端告诉我们它听到了什么)
        // 我们可以选择显示或不显示，或者作为一个系统提示
        // 这里简单处理：如果识别内容有效，且跟我们刚发的语音不冲突，可以显示
        if (data.text) {
           // 这里的处理看你喜好，通常微信不会显示识别出的文字，除非开启转文字
           // 为了调试，我们先在控制台打印
           console.log("后端识别结果:", data.text);
           setIsThinking(true); 
        }
      }
      else {
        const text = data.text || data.payload;
        if (text) setMessages(prev => [...prev, { role: 'server', content: text, type: 'text' }]);
      }
    });

    return () => { socket.disconnect(); };
  }, []);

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
    
    // 获取录音结果
    const result = await stopRecording();
    
    if (result && socketRef.current) {
      const { base64, audioUrl } = result;
      
      console.log('📤 发送语音数据...');
      
      // 1. 立即上屏：显示语音消息气泡
      setMessages(prev => [...prev, { 
        role: 'user', 
        content: '语音消息', 
        type: 'audio', 
        audioUrl: audioUrl 
      }]);

      // 2. 发送给后端
      setIsThinking(true); 
      setCurrentExpression('neutral');
      socketRef.current.emit('message', { 
        type: 'audio', 
        content: base64 
      });
    }
  };

  return (
    <div style={{ width: '100vw', height: '100vh', position: 'relative' }}>
      <div style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', zIndex: 0 }}>
        <GameScene 
          currentAudioUrl={currentAudioUrl}
          currentExpression={currentExpression}
          isThinking={isThinking}
        />
      </div>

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
    </div>
  );
}

export default App;