import React, { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Environment, ContactShadows, Grid } from '@react-three/drei';
import Avatar from './Avatar';

interface GameSceneProps {
  currentAudioUrl: string | null;
  currentExpression: string;
  isThinking: boolean;
}

// 一个简单的加载占位符
function Loader() {
  return (
    <mesh visible position={[0, 0, 0]} rotation={[0, 0, 0]}>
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
      camera={{ position: [0, 1.4, 2], fov: 40 }} // 确保相机看着 1.4米高的地方（人脸位置）
      style={{ background: '#e0e0e0' }} // 给背景一个颜色，确保不是画布透明了
    >
      {/* 1. 环境光设置 */}
      <ambientLight intensity={0.8} />
      <directionalLight 
        position={[5, 5, 5]} 
        intensity={1.5} 
        castShadow 
      />

      {/* 2. 辅助网格：如果你看到了网格但没看到人，说明 3D 引擎是好的，是模型没加载出来 */}
      <Grid 
        position={[0, 0, 0]} 
        args={[10, 10]} 
        cellSize={0.5} 
        cellThickness={0.5} 
        cellColor="#6f6f6f" 
        sectionSize={3} 
        sectionThickness={1} 
        sectionColor="#9d4b4b" 
        fadeDistance={30} 
      />

      {/* 3. 角色模型 */}
      <Suspense fallback={<Loader />}> 
        {/* 如果模型正在加载，会显示一个粉色线框球 */}
        <Avatar 
          url="/avatar.vrm" 
          speakAudioUrl={currentAudioUrl} 
          expression={currentExpression}
          isThinking={isThinking} 
        />
        <ContactShadows opacity={0.4} scale={10} blur={2} />
      </Suspense>

      {/* 4. 控制器 */}
      <OrbitControls target={[0, 1.3, 0]} /> {/* 旋转中心设在头部高度 */}
      <Environment preset="apartment" />
    </Canvas>
  );
};