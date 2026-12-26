import { useEffect, useState } from 'react'
import { LoadingManager, Mesh, Texture, Vector3, type Object3D } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { VRMLoaderPlugin, VRMUtils, type VRM } from '@pixiv/three-vrm'
import { useAliveBehavior } from '../hooks/useAliveBehavior'

interface Props {
  expression: string
  speaking: boolean
  readLevel: () => number | undefined
  onReady: () => void
  onInvalid: (message: string) => void
  file: File
}

class ModelError extends Error {}

function checkContainer(buffer: ArrayBuffer) {
  const view = new DataView(buffer)
  const uint = (at: number) => view.getUint32(at, true)
  // A self-contained VRM is one GLB 2 JSON chunk and one embedded binary chunk.
  if (uint(0) !== 0x46546c67 || uint(4) !== 2 || uint(8) !== buffer.byteLength ||
      uint(16) !== 0x4e4f534a || uint(12) > 16 * 1024 * 1024) {
    throw new ModelError('无法识别该文件，请选择完整的 VRM 0.x 或 1.0 模型。')
  }
  const end = 20 + uint(12)
  if (end + 8 > buffer.byteLength || uint(end + 4) !== 0x004e4942 || end + 8 + uint(end) !== buffer.byteLength) {
    throw new ModelError('请选择资源全部内嵌的单个 VRM 文件。')
  }
  const text = new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(buffer, 20, uint(12)))
  const json = JSON.parse(text, (key, value) => {
    if (key === 'uri') throw new ModelError('模型含独立资源引用，已拒绝加载。请将纹理和数据嵌入 VRM。')
    return value
  })
  if (!json.extensions?.VRMC_vrm && !json.extensions?.VRM) {
    throw new ModelError('文件缺少 VRM 角色信息，请检查模型格式。')
  }
  if (json.buffers?.length !== 1 || json.buffers[0].byteLength > uint(end) ||
      json.nodes?.length > 20000 || json.images?.length > 256 ||
      json.accessors?.some((item: { count: number }) => item.count > 4_000_000)) {
    throw new ModelError('模型结构过大或不完整，请尝试精简模型。')
  }
  for (const image of json.images ?? []) {
    if (!Number.isInteger(image.bufferView) || !/^image\/(png|jpeg|webp)$/i.test(image.mimeType)) {
      throw new ModelError('仅支持内嵌的 PNG、JPEG 或 WebP 贴图。')
    }
  }
}

function dispose(scene: Object3D) {
  const bitmaps = new Set<ImageBitmap>()
  scene.traverse(node => {
    if (!(node instanceof Mesh)) return
    for (const material of [node.material].flat()) {
      for (const value of Object.values(material)) {
        if (value instanceof Texture && typeof value.image?.close === 'function') bitmaps.add(value.image)
      }
    }
  })
  VRMUtils.deepDispose(scene)
  bitmaps.forEach(image => image.close())
}

function prepare(vrm: VRM) {
  VRMUtils.rotateVRM0(vrm)
  vrm.scene.updateMatrixWorld(true)
  const position = (name: 'head' | 'leftFoot' | 'rightFoot') => {
    const bone = vrm.humanoid.getRawBoneNode(name)
    if (!bone) throw new ModelError('模型缺少头部或脚部骨骼。')
    return bone.getWorldPosition(new Vector3())
  }
  const head = position('head')
  const baseline = (position('leftFoot').y + position('rightFoot').y) / 2
  const scale = 1.43 / (head.y - baseline)
  if (!Number.isFinite(scale) || scale <= 0 || scale > 100) {
    throw new ModelError('模型骨架比例异常，请检查头部和脚部骨骼。')
  }
  const offset = head.multiplyScalar(-scale)
  offset.y += 1.43
  return { vrm, scale, offset }
}

type Model = ReturnType<typeof prepare>

function LocalModel({ model, expression, speaking, readLevel, onReady }: Omit<Props, 'file' | 'onInvalid'> & { model: Model }) {
  const { vrm, scale, offset } = model
  useAliveBehavior(vrm, expression, speaking, readLevel)
  useEffect(() => { onReady() }, [onReady])
  useEffect(() => {
    const face = vrm.expressionManager
    const target = expression === 'thinking' ? 'relaxed' : expression
    face?.resetValues()
    if (face?.getExpression(target)) face.setValue(target, .72)
  }, [expression, vrm])
  return <group position={offset} scale={scale} dispose={null}>
    <primitive object={vrm.scene} />
  </group>
}

export default function Avatar({ file, onInvalid, ...props }: Props) {
  const [model, setModel] = useState<Model>()

  useEffect(() => {
    let active = true
    let scene: Object3D | undefined
    // No URL cache or file path. The only URLs allowed are loader-created texture blobs.
    const urls = new Set<string>()
    const manager = new LoadingManager().setURLModifier(url => {
      if (!url.startsWith('blob:')) throw new ModelError('已阻止加载外部资源。')
      urls.add(url)
      return url
    })
    const releaseUrls = () => {
      urls.forEach(url => URL.revokeObjectURL(url))
      urls.clear()
    }
    async function load() {
      const bytes = await file.arrayBuffer()
      if (!active) return
      checkContainer(bytes)
      const loader = new GLTFLoader(manager)
      loader.register(parser => new VRMLoaderPlugin(parser))
      const gltf = await loader.parseAsync(bytes, '')
      if (!active) {
        dispose(gltf.scene)
        return
      }
      scene = gltf.scene
      const vrm: VRM | undefined = gltf.userData.vrm
      if (!vrm?.humanoid) throw new ModelError('未找到有效的 VRM 人形骨架。')
      setModel(prepare(vrm))
    }
    load().catch((error: unknown) => {
      if (!active) return
      onInvalid(error instanceof ModelError ? error.message : '模型加载失败，已恢复默认角色。请检查 VRM 文件是否完整。')
    }).finally(releaseUrls)
    return () => {
      active = false
      manager.abort()
      releaseUrls()
      if (scene) dispose(scene)
    }
  }, [file, onInvalid])

  return model ? <LocalModel model={model} {...props}/> : null
}
