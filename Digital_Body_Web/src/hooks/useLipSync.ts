import { useState, useEffect, useRef } from 'react';

export function useLipSync(audioUrl: string | null) {
  const [isPlaying, setIsPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const dataArrayRef = useRef<Uint8Array | null>(null);

  useEffect(() => {
    if (!audioUrl) return;

    // 1. 创建音频对象
    const audio = new Audio(audioUrl);
    audioRef.current = audio;
    audio.crossOrigin = "anonymous";

    // 2. 创建音频上下文 (处理浏览器自动播放策略)
    const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
    const audioCtx = new AudioContext();
    
    // 3. 创建分析器
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256; // 精度
    analyserRef.current = analyser;
    
    const dataArray = new Uint8Array(analyser.frequencyBinCount);
    dataArrayRef.current = dataArray;

    // 4. 连接节点: Audio -> Analyser -> Speaker
    const source = audioCtx.createMediaElementSource(audio);
    source.connect(analyser);
    analyser.connect(audioCtx.destination);

    // 5. 播放逻辑
    const playAudio = async () => {
      try {
        if (audioCtx.state === 'suspended') {
          await audioCtx.resume();
        }
        await audio.play();
        setIsPlaying(true);
      } catch (err) {
        console.error("播放失败 (可能是没交互):", err);
      }
    };

    playAudio();

    audio.onended = () => setIsPlaying(false);

    // 清理函数
    return () => {
      audio.pause();
      audio.src = '';
      if (audioCtx.state !== 'closed') {
        audioCtx.close();
      }
    };
  }, [audioUrl]);

  return { 
    isPlaying, 
    analyser: analyserRef.current, 
    dataArray: dataArrayRef.current 
  };
}