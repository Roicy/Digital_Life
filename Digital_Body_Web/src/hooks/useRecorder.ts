import { useState, useRef, useCallback } from 'react';

export function useRecorder() {
  const [isRecording, setIsRecording] = useState(false);
  const mediaRecorder = useRef<MediaRecorder | null>(null);
  const audioChunks = useRef<Blob[]>([]);

  const startRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      
      // 优先使用 audio/webm
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
      const recorder = new MediaRecorder(stream, { mimeType });
      
      mediaRecorder.current = recorder;
      audioChunks.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunks.current.push(event.data);
        }
      };

      recorder.start();
      setIsRecording(true);
      console.log('🎤 开始录音...');
    } catch (err) {
      console.error('❌ 无法启动录音:', err);
      alert('请允许浏览器使用麦克风！');
    }
  }, []);

  // 修改返回值类型
  const stopRecording = useCallback((): Promise<{ base64: string; audioUrl: string } | null> => {
    return new Promise((resolve) => {
      const recorder = mediaRecorder.current;
      if (!recorder || recorder.state === 'inactive') {
        resolve(null);
        return;
      }

      recorder.onstop = () => {
        const audioBlob = new Blob(audioChunks.current, { type: recorder.mimeType });
        const audioUrl = URL.createObjectURL(audioBlob); // 生成本地播放地址

        const reader = new FileReader();
        reader.readAsDataURL(audioBlob);
        reader.onloadend = () => {
          const base64String = reader.result as string;
          const base64Data = base64String.split(',')[1];
          
          // 返回 Base64 (给后端) 和 URL (给前端回放)
          resolve({ base64: base64Data, audioUrl });
        };
        
        recorder.stream.getTracks().forEach(track => track.stop());
        setIsRecording(false);
        console.log('🎤 录音结束');
      };

      recorder.stop();
    });
  }, []);

  return { isRecording, startRecording, stopRecording };
}