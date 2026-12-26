import { useEffect } from 'react'
import { useLoader } from '@react-three/fiber'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { VRMLoaderPlugin, type VRM } from '@pixiv/three-vrm'
import { useAliveBehavior } from '../hooks/useAliveBehavior'

interface Props {
  expression: string
  speaking: boolean
  readLevel: () => number | undefined
  onReady: () => void
}
export default function Avatar({ expression, speaking, readLevel, onReady }: Props) {
  const model = useLoader(GLTFLoader, '/avatar.vrm', loader => {
    loader.register(parser => new VRMLoaderPlugin(parser))
  })
  const vrm: VRM = model.userData.vrm
  useAliveBehavior(vrm, expression, speaking, readLevel)
  useEffect(() => { onReady() }, [onReady])
  useEffect(() => {
    const face = vrm.expressionManager
    if (!face) return
    face.resetValues()
    face.setValue(expression === 'thinking' ? 'relaxed' : expression, .72)
  }, [expression, vrm])
  return <primitive object={model.scene} dispose={null} />
}
