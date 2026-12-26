import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type { VRM, VRMHumanBoneName } from '@pixiv/three-vrm'
import { MathUtils } from 'three'

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

export function useAliveBehavior(vrm: VRM, expression: string, speaking: boolean, readLevel: () => number | undefined) {
  const elapsed = useRef(0)
  const previous = useRef('')
  const blink = useRef(3)
  useFrame(({ pointer }, dt) => {
    const delta = Math.min(dt, 0.06)
    const initial = !previous.current
    if (previous.current !== expression) {
      elapsed.current = 0
      previous.current = expression
    }
    const t = elapsed.current += delta
    const reduced = reducedMotion.matches
    const move = reduced ? 0 : 1
    const pose = (name: VRMHumanBoneName, x: number, y: number, z: number) => {
      const rot = vrm.humanoid.getNormalizedBoneNode(name)?.rotation
      if (!rot) return
      if (initial || reduced) rot.set(x, y, z)
      else rot.set(MathUtils.damp(rot.x, x, 7, delta), MathUtils.damp(rot.y, y, 7, delta), MathUtils.damp(rot.z, z, 7, delta))
    }
    const thinking = expression === 'thinking'
    const wave = expression === 'happy' && t < 2.2 && !reduced
    const sad = expression === 'sad'
    pose('leftUpperArm', .08, 0, -1.31)
    pose('rightUpperArm', .08, 0, wave ? .5 : 1.31)
    pose('rightLowerArm', 0, wave ? .3 : .12, wave ? -1.9 + .24 * Math.sin(t * 9) : -.08)
    pose('spine', .016 * move * Math.sin(t * 1.8), .02 * move * Math.cos(t), 0)
    pose('neck', sad ? .19 : -.11 * pointer.y * move, .16 * pointer.x * move, thinking ? -.16 : wave ? .1 : 0)
    blink.current -= delta
    if (blink.current < -.12) blink.current = 2.8 + Math.random() * 3
    const face = vrm.expressionManager
    if (face?.getExpression('blink')) face.setValue('blink', blink.current < 0 && !reduced ? 1 : 0)
    if (face?.getExpression('aa')) {
      face.setValue('aa', speaking && !reduced ? (readLevel() ?? .22 + .17 * Math.sin(t * 23)) : 0)
    }
    vrm.update(delta)
  })
}
