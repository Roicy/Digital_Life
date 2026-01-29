import React, { useEffect, useRef } from 'react';
import { useLoader, useFrame } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader';
import { VRMLoaderPlugin } from '@pixiv/three-vrm';
import * as THREE from 'three';
import { useLipSync } from '../hooks/useLipSync';
import { useAliveBehavior } from '../hooks/useAliveBehavior';

interface AvatarProps {
  url: string;
  speakAudioUrl: string | null;
  expression: string;
  isThinking: boolean;
}

const Avatar: React.FC<AvatarProps> = ({ url, speakAudioUrl, expression, isThinking }) => {
  const gltf = useLoader(GLTFLoader, url, (loader) => {
    loader.register((parser) => new VRMLoaderPlugin(parser));
  });

  const vrm = gltf.userData.vrm;
  
  // Hook 1: 声音分析
  const { isPlaying, analyser, dataArray } = useLipSync(speakAudioUrl);
  
  // Hook 2: 全身动作驱动 (呼吸、思考、情绪动作)
  useAliveBehavior({ vrm, expression, isThinking });

  // 初始化角色朝向
  useEffect(() => {
    if (vrm) vrm.scene.rotation.y = 0;
  }, [vrm]);

  // Hook 3: 表情切换 (之前写的 useEffect)
  useEffect(() => {
    if (!vrm?.expressionManager) return;
    const presetNames = ['happy', 'angry', 'sad', 'surprised', 'relaxed', 'neutral'];
    presetNames.forEach(name => vrm.expressionManager.setValue(name, 0));
    
    let targetExpr = expression.toLowerCase();
    if (targetExpr === 'thinking') targetExpr = 'relaxed';
    
    if (vrm.expressionManager.getExpression(targetExpr)) {
      vrm.expressionManager.setValue(targetExpr, 1.0);
    } else {
      vrm.expressionManager.setValue('neutral', 1.0);
    }
  }, [expression, vrm]);

  // 独立的 Frame Loop 处理口型 (因为这是高频音频响应)
  const currentOpenRef = useRef(0);
  
  useFrame(() => {
    if (!vrm?.expressionManager) return;

    let targetOpen = 0;
    if (isPlaying && analyser && dataArray) {
      analyser.getByteFrequencyData(dataArray);
      let sum = 0;
      for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
      targetOpen = Math.min(1.0, (sum / dataArray.length) / 80); 
    }
    
    currentOpenRef.current = THREE.MathUtils.lerp(currentOpenRef.current, targetOpen, 0.2);
    vrm.expressionManager.setValue('aa', currentOpenRef.current);
    
    // 注意：vrm.update() 已经在 useAliveBehavior 里调用了，这里不需要再调用，避免重复更新浪费性能
  });

  return <primitive object={gltf.scene} dispose={null} />;
};

export default Avatar;