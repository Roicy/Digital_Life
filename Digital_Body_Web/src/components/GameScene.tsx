import { lazy, Suspense, useLayoutEffect } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import SkyFriend from './SkyFriend'

const Avatar = lazy(() => import('./Avatar'))

interface Props {
  expression: string
  speaking: boolean
  readLevel: () => number | undefined
  onReady: () => void
  onFailure: () => void
  onInvalid: (reason: string) => void
  selected?: { id: number, file: File }
  closeUp: boolean
}

function Lens({ closeUp }: { closeUp: boolean }) {
  const camera = useThree(state => state.camera)
  const height = closeUp ? 1.34 : 1.18
  useLayoutEffect(() => {
    camera.position.set(0, height, closeUp ? .99 : 1.56)
    camera.lookAt(0, height, 0)
  }, [camera, closeUp, height])
  return <OrbitControls target={[0, height, 0]} enablePan={false} enableZoom={false}
    minPolarAngle={1.35} maxPolarAngle={1.71} minAzimuthAngle={-.85} maxAzimuthAngle={.85} />
}

export default function GameScene({ closeUp, onFailure, selected, onInvalid, ...avatar }: Props) {
  return (
    <Canvas gl={{ alpha: true, antialias: true }} dpr={[1, 1.6]}
      onCreated={({ gl }) => {
        const canvas = gl.domElement
        // Three releases the previous canvas on layout changes.
        // Only a context lost on the visible canvas needs a fallback.
        canvas.addEventListener('webglcontextlost', () => {
          if (canvas.isConnected) onFailure()
        }, { once: true })
      }}
      camera={{ position: [0, 1.18, 1.56], fov: 39 }}>
      <ambientLight intensity={1.3} color="#ffeadd" />
      <directionalLight position={[3, 5, 5]} color="#fff1e6" intensity={1.4} />
      <directionalLight position={[-4, 3, -3]} color="#b2ddff" intensity={1.4} />
      <Suspense fallback={null}>
        {selected
          ? <Avatar key={selected.id} file={selected.file} onInvalid={onInvalid} {...avatar}/>
          : <SkyFriend {...avatar}/>}
      </Suspense>
      <Lens closeUp={closeUp}/>
    </Canvas>
  )
}
