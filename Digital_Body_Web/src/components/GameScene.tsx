import React, { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Environment, ContactShadows } from '@react-three/drei';
import Avatar from './Avatar';

interface GameSceneProps {
  currentAudioUrl: string | null;
  currentExpression: string;
  isThinking: boolean;
}

function Loader() {
  return (
    <mesh visible position={[0, 0, 0]}>
      <sphereGeometry args={[1, 16, 16]} />
      <meshStandardMaterial color="hotpink" transparent opacity={0.5} wireframe />
    </mesh>
  );
}

export const GameScene: React.FC<GameSceneProps> = ({
  currentAudioUrl,
  currentExpression,
  isThinking
}) => {
  return (
    <Canvas
      shadows
      camera={{ position: [0, 1.4, 2], fov: 40 }}
      // --- 核心修改：背景设为透明 ---
      // 移除 background: '#e0e0e0'，gl={{ alpha: true }} 是默认开启的
      style={{ background: 'transparent' }} 
    >
      <ambientLight intensity={0.8} />
      <directionalLight position={[5, 5, 5]} intensity={1.5} castShadow />

      {/* AR模式下，建议把 Grid (网格) 去掉，
         因为它会挡住现实场景，显得很假。
         我先注释掉它：
         <Grid ... /> 
      */}

      <Suspense fallback={<Loader />}>
        <Avatar 
          url="/avatar.vrm" 
          speakAudioUrl={currentAudioUrl} 
          expression={currentExpression}
          isThinking={isThinking} 
        />
        {/* 地面阴影稍微调淡一点，融合感更好 */}
        <ContactShadows opacity={0.3} scale={10} blur={2.5} />
      </Suspense>

      <OrbitControls target={[0, 1.3, 0]} enablePan={false} />
      
      {/* preset="apartment" 会提供环境反射，但不会绘制背景图 
         (除非设置了 background={true}，这里不要设)
      */}
      <Environment preset="apartment" />
    </Canvas>
  );
};