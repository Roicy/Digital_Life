import { Suspense } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import Avatar from './Avatar'

interface Props {
  expression: string
  speaking: boolean
  readLevel: () => number | undefined
  onReady: () => void
  onFailure: () => void
  closeUp: boolean
}

export default function GameScene({ closeUp, onFailure, ...avatar }: Props) {
  const height = closeUp ? 1.34 : 1.18
  return (
    <Canvas key={String(closeUp)} gl={{ alpha: true, antialias: true }} dpr={[1, 1.6]}
      onCreated={({ gl }) => {
        const canvas = gl.domElement
        // Three releases the previous canvas on lens or layout changes.
        // Only a context lost on the visible canvas needs a fallback.
        canvas.addEventListener('webglcontextlost', () => {
          if (canvas.isConnected) onFailure()
        }, { once: true })
      }}
      camera={{ position: [0, height, closeUp ? .99 : 1.56], fov: 39 }}>
      <ambientLight intensity={1.3} color="#ffeadd" />
      <directionalLight position={[3, 5, 5]} color="#fff1e6" intensity={1.4} />
      <directionalLight position={[-4, 3, -3]} color="#b2ddff" intensity={1.4} />
      <Suspense fallback={null}>
        <Avatar {...avatar} />
      </Suspense>
      <OrbitControls target={[0, height, 0]} enablePan={false} enableZoom={false}
        minPolarAngle={1.35} maxPolarAngle={1.71} minAzimuthAngle={-.85} maxAzimuthAngle={.85} />
    </Canvas>
  )
}
