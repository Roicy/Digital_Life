import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { BackSide, CatmullRomCurve3, Group, MathUtils, Shape, SphereGeometry, Vector3 } from 'three'

interface Props {
  expression: string
  speaking: boolean
  readLevel: () => number | undefined
  onReady: () => void
}

type Vec3 = [number, number, number]
type Form = { at: Vec3, size: Vec3, turn?: Vec3, color: string, edge?: boolean, gloss?: boolean }

// The cloud hat, flight feathers and cheeks share a smooth, rounded silhouette.
const sphere = new SphereGeometry(1, 48, 32)
const smile = new CatmullRomCurve3([
  new Vector3(-.036, -.036, .232), new Vector3(-.021, -.043, .239),
  new Vector3(0, -.046, .241), new Vector3(.021, -.043, .239), new Vector3(.036, -.036, .232),
])
const ink = '#223f69'
const blue = '#2273dc'
const down = '#f9fdff'
const pearl = '#c7e8ff'
const gold = '#ffb32a'
const sides = [-1, 1]
const motion = window.matchMedia('(prefers-reduced-motion: reduce)')

function Oval({ at, size, turn, color, edge, gloss }: Form) {
  return <group position={at} rotation={turn} scale={size}>
    {edge && <mesh geometry={sphere} scale={1.015}>
      <meshBasicMaterial side={BackSide} color={ink} toneMapped={false}/>
    </mesh>}
    <mesh geometry={sphere}>
      <meshStandardMaterial color={color} roughness={gloss ? .22 : .72}
        emissive={color === down ? '#d3eeff' : color} emissiveIntensity={color === down ? .8 : .16}/>
    </mesh>
  </group>
}

// A four-pointed compass rose, with a rounded, raised enamel face.
const rose = new Shape()
rose.moveTo(0, .97)
rose.quadraticCurveTo(.13, .16, .82, 0)
rose.quadraticCurveTo(.13, -.16, 0, -.97)
rose.quadraticCurveTo(-.13, -.16, -.82, 0)
rose.quadraticCurveTo(-.13, .16, 0, .97)
const bevel = { depth: .12, bevelThickness: .08, bevelSize: .08, bevelSegments: 4 }

function Compass({ at, size }: { at: Vec3, size: number }) {
  return <mesh position={at} scale={size}>
    <extrudeGeometry args={[rose, bevel]} />
    <meshStandardMaterial color="#ffce3b" emissive="#ffab26" emissiveIntensity={.5} roughness={.3}/>
  </mesh>
}

function CloudCap() {
  return <group position={[-.009, .138, 0]} rotation={[.04, 0, .088]}>
    <Oval at={[-.007, .041, -.028]} size={[.175, .085, .143]} color={pearl} edge/>
    <Oval at={[-.112, .037, .012]} size={[.087, .079, .112]} color={down} edge/>
    <Oval at={[.108, .044, .018]} size={[.078, .069, .107]} color={down} edge/>
    <Oval at={[-.023, .072, .017]} size={[.106, .093, .137]} color={down} edge/>
    <Oval at={[.062, .037, .088]} size={[.081, .061, .072]} color={down}/>
    <Oval at={[0, -.004, .002]} size={[.194, .046, .169]} color={ink} edge/>
    <Oval at={[0, .007, .001]} size={[.195, .037, .171]} color={blue}/>
    <Oval at={[.003, -.012, .095]} size={[.161, .019, .102]} color="#1b4a99" edge/>
    <Oval at={[0, .019, .186]} size={[.04, .039, .018]} color="#1550a7" edge/>
    <Compass at={[0, .019, .204]} size={.032}/>
  </group>
}

function Eye({ side, emotion }: { side: number, emotion: string }) {
  const happy = emotion === 'happy'
  const sad = emotion === 'sad'
  const surprise = emotion === 'surprised'
  const brow = emotion === 'angry' ? .47 : sad ? -.37 : -.09
  return <group position={[side * .087, .009, .184]} rotation={[-.04, side * .31, 0]}>
    <Oval at={[0, surprise ? .076 : .065, -.009]} size={[.022, .0055, .004]}
      turn={[0, 0, side * brow]} color={ink}/>
    {happy || emotion === 'relaxed'
      ? <group rotation={[0, 0, happy ? 0 : Math.PI]}>
        <mesh position={[0, -.009, .011]}>
          <torusGeometry args={[.024, .0058, 10, 24, Math.PI]}/>
          <meshBasicMaterial color={ink} toneMapped={false}/>
        </mesh>
      </group>
      : <group scale={surprise ? 1.17 : 1}>
        <Oval at={[0, 0, 0]} size={[.029, .042, .017]} color="#142843" gloss/>
        <Oval at={[0, -.016, .011]} size={[.021, .021, .005]} color="#368bc7" gloss/>
        <Oval at={[0, .005, .013]} size={[.022, .029, .006]} color="#0b1f40"/>
        <Oval at={[-.005, .016, .019]} size={[.009, .0105, .004]} color={down}/>
        <Oval at={[.009, -.015, .019]} size={[.0047, .005, .003]} color="#daffff"/>
        {sad && <Oval at={[side * .016, -.044, -.002]} size={[.008, .013, .005]} color="#7adaff" gloss/>}
      </group>}
  </group>
}

function Wing({ side }: { side: number }) {
  return <group scale={[side, 1, 1]}>
    <Oval at={[.082, -.011, 0]} size={[.111, .061, .049]} color={pearl} edge/>
    {[0, 1, 2].map(i => <Oval key={i} at={[.161 - i * .017, .011 - .023 * i, .007 + i * .006]}
      size={[.061 - i * .003, .023, .026]} turn={[0, 0, .17 - i * .21]} color={i ? pearl : '#70b8fc'} edge/>)}
    <Oval at={[.065, 0, .018]} size={[.084, .055, .043]} color={down}/>
  </group>
}

function SailorScarf() {
  return <group position={[0, -.088, 0]}>
    <Oval at={[0, 0, 0]} size={[.169, .051, .157]} color="#194599" edge/>
    <Oval at={[0, .012, .004]} size={[.171, .042, .157]} color={blue}/>
    <Oval at={[0, .003, .007]} size={[.17, .021, .157]} color="#76ccff"/>
    <Oval at={[0, .012, .008]} size={[.171, .021, .157]} color={blue}/>
    {sides.map(s => <group key={s} position={[.033 * s, -.057, .143]} rotation={[0, 0, .53 * s]}>
      <Oval at={[0, 0, 0]} size={[.026, .061, .015]} color={blue} edge/>
      <Oval at={[0, -.026, .012]} size={[.023, .005, .004]} color={pearl}/>
    </group>)}
    <Oval at={[0, -.018, .167]} size={[.039, .039, .018]} color={gold} edge gloss/>
    <Oval at={[0, -.018, .177]} size={[.032, .032, .012]} color="#124597"/>
    <Compass at={[0, -.018, .19]} size={.024}/>
  </group>
}

export default function SkyFriend({ expression, speaking, readLevel, onReady }: Props) {
  const body = useRef<Group>(null)
  const head = useRef<Group>(null)
  const eyes = useRef<Group>(null)
  const lowerBeak = useRef<Group>(null)
  const mouth = useRef<Group>(null)
  const left = useRef<Group>(null)
  const right = useRef<Group>(null)
  const glints = useRef<Group>(null)
  const elapsed = useRef(0)
  const last = useRef('')
  useEffect(() => { onReady() }, [onReady])

  useFrame(({ clock, pointer, size }, dt) => {
    if (!body.current || !head.current || !left.current || !right.current ||
      !eyes.current || !lowerBeak.current || !mouth.current || !glints.current) return

    if (last.current !== expression) {
      elapsed.current = 0
      last.current = expression
    }
    const t = motion.matches ? 0 : clock.elapsedTime
    const since = elapsed.current += dt
    const damp = (value: number, target: number) => MathUtils.damp(value, target, 8, Math.min(dt, .08))
    const thinking = expression === 'thinking'
    const surprised = expression === 'surprised'
    const joyful = expression === 'happy'
    const sad = expression === 'sad'
    const scale = Math.min(1, 1.35 * size.width / size.height)
    const pop = !motion.matches && (surprised || joyful) ? Math.sin(Math.min(Math.PI, since * 6)) : 0
    const lift = .017 * Math.sin(t * 2.1)
    body.current.scale.setScalar(scale)
    body.current.position.y = 1.18 + lift + .037 * pop
    body.current.rotation.z = .027 * Math.sin(t * 1.3)
    const face = head.current.rotation
    face.y = damp(face.y, motion.matches ? 0 : pointer.x * .32)
    face.x = damp(face.x, sad ? .14 : thinking ? -.12 : motion.matches ? 0 : -.16 * pointer.y)
    face.z = damp(face.z, thinking ? .19 : sad ? -.12 : .025 * Math.cos(t * 1.9))
    const blink = Math.max(0, 1 - Math.abs(t % 4.43 - 3.81) / .098)
    eyes.current.scale.y = 1 - .94 * blink
    const flutter = Math.sin(t * (joyful ? 10 : 3.2)) * (joyful ? .26 : .09)
    const wings = (surprised ? .32 : joyful ? .08 : sad ? -1.14 : -.71) + flutter
    left.current.rotation.z = damp(left.current.rotation.z, -wings)
    right.current.rotation.z = damp(right.current.rotation.z, thinking ? -.98 : wings)
    glints.current.visible = (joyful || surprised) && since < 3
    glints.current.scale.setScalar(1 + .14 * Math.sin(t * 6))

    const voice = speaking && !motion.matches ? (readLevel() ?? .44 + .28 * Math.sin(t * 22)) : 0
    const opening = Math.max(surprised ? .72 : joyful ? .43 : .09, voice)
    mouth.current.scale.y = damp(mouth.current.scale.y, opening)
    lowerBeak.current.position.y = -.048 - .034 * mouth.current.scale.y
  })

  return <group ref={body} position={[0, 1.18, 0]}>
    <group ref={left} position={[-.12, -.123, 0]} rotation={[0, 0, .71]}><Wing side={-1}/></group>
    <group ref={right} position={[.12, -.123, 0]} rotation={[0, 0, -.71]}><Wing side={1}/></group>
    {sides.map(s => <group key={s} position={[s * .075, -.327, .026]} rotation={[-.24, -.26 * s, s * .15]}>
      <Oval at={[0, 0, 0]} size={[.052, .026, .069]} color="#ff9f2d" edge/>
      {[-1, 0, 1].map(i => <Oval key={i} at={[i * .029, -.003, .05]} size={[.023, .02, .032]}
        turn={[0, i * .3, 0]} color={gold}/>)}
    </group>)}
    <Oval at={[0, -.173, 0]} size={[.166, .168, .136]} color={pearl} edge/>
    <Oval at={[0, -.19, .045]} size={[.14, .141, .106]} color={down}/>
    <SailorScarf/>
    <group ref={head} position={[0, .112, 0]}>
      <Oval at={[0, 0, 0]} size={[.241, .199, .198]} color={down} edge/>
      <CloudCap/>
      {sides.map(s => <group key={s} position={[s * .139, -.04, .155]} rotation={[.22, .51 * s, 0]}>
        <Oval at={[0, 0, 0]} size={[.034, .015, .006]} color="#ff8b91"/>
        <Oval at={[-.014, .003, .006]} size={[.007, .0035, .002]} color="#ffcbd3"/>
      </group>)}
      <group ref={eyes}>{sides.map(s => <Eye key={s} side={s} emotion={expression}/>)}</group>
      <group ref={mouth} position={[0, -.042, .209]} scale={[1, .06, 1]}>
        <Oval at={[0, -.013, 0]} size={[.034, .029, .022]} color="#632733"/>
        <Oval at={[0, -.029, .016]} size={[.022, .011, .008]} color="#ff7889"/>
      </group>
      <group ref={lowerBeak} position={[0, -.05, .208]}>
        <Oval at={[0, 0, 0]} size={[.036, .016, .032]} color="#ff9229" edge/>
      </group>
      <Oval at={[0, -.027, .21]} size={[.046, .021, .038]} color={gold} edge gloss/>
      <mesh>
        <tubeGeometry args={[smile, 24, .0018, 8]}/>
        <meshStandardMaterial color="#a54d1e"/>
      </mesh>
      <Oval at={[-.011, -.017, .241]} size={[.01, .003, .002]} color="#fff0a8"/>
      <group ref={glints} visible={false}>
        <Compass at={[.279, .145, .02]} size={.035}/>
        <Compass at={[-.283, .062, .032]} size={.025}/>
        <Compass at={[.245, .201, -.01]} size={.016}/>
      </group>
    </group>
  </group>
}
