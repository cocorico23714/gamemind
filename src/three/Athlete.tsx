/**
 * The basketball player: one continuous skinned body (public/models/athlete.glb, built by
 * scripts/character/build.ts) with a Mixamo-named skeleton, jersey, shorts, shoes, eyes and
 * hair. Every frame the basketball pose (stride synced to ground speed, stance, shot,
 * pass, screen, box-out...) drives the bones. Motion-capture clips with Mixamo bone names
 * can drive the same skeleton later.
 */
import { useGLTF } from '@react-three/drei';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { COURT } from '@/engine/court';
import type { PlayerDef } from '@/engine/types';
import { contacts } from './bodies';
import { HAIR, NEUTRAL, SKIN, ballState, frames, hashId, poseFor, type Pose } from './Humanoid';
import { live, usePlayback } from './playback';

const URL_ = '/models/athlete.glb';
useGLTF.preload(URL_, true, true);

/** Rest pose of the model: arms 32° and legs 3° away from the body. */
const ARM_REST = (32 * Math.PI) / 180;
const LEG_REST = (3 * Math.PI) / 180;
const REF_HEIGHT = 198;

interface Props {
  def: PlayerDef;
  color: string;
  trim: string;
  isUser: boolean;
  selected: boolean;
  quality: 'high' | 'low';
  onSelect?: (id: string) => void;
  onHover?: (id: string | null) => void;
  hidden?: boolean;
}

const HAIR_STYLES = ['hair-short', 'hair-fade', 'hair-afro', 'hair-locs', 'none', 'hair-short', 'hair-fade'];

/** Jersey and shorts print: team colour, side panels in the trim colour, numbers front and back. */
const printCache = new Map<string, THREE.CanvasTexture>();
function printTexture(color: string, trim: string, n: number, name: string, kind: 'jersey' | 'shorts') {
  const key = `${kind}-${color}-${trim}-${n}-${name}`;
  const hit = printCache.get(key);
  if (hit) return hit;
  const W = 1024;
  const H = 512;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d')!;
  g.fillStyle = color;
  g.fillRect(0, 0, W, H);
  // Subtle mesh fabric.
  g.globalAlpha = 0.06;
  g.fillStyle = '#000';
  for (let y = 0; y < H; y += 4) for (let x = (y / 4) % 2 ? 2 : 0; x < W; x += 4) g.fillRect(x, y, 1.4, 1.4);
  g.globalAlpha = 1;
  // u = 0.5 is the front, 0 / 1 the back, 0.25 and 0.75 the sides.
  g.fillStyle = trim;
  for (const u of [0.25, 0.75]) g.fillRect(u * W - 9, 0, 18, H);
  if (kind === 'jersey') {
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const num = String(n);
    const drawNum = (cx: number, cy: number, size: number) => {
      g.font = `800 ${size}px "Barlow Condensed", "Arial Narrow", sans-serif`;
      g.lineWidth = size * 0.08;
      g.strokeStyle = trim;
      g.fillStyle = '#ffffff';
      g.strokeText(num, cx, cy);
      g.fillText(num, cx, cy);
    };
    // v = (y − 0.88) / 0.72 → canvas y = (1 − v) · H. Chest ≈ 1.33 m, back ≈ 1.30 m.
    drawNum(0.5 * W, (1 - 0.63) * H, 120);
    drawNum(0.0 * W, (1 - 0.56) * H, 170);
    drawNum(1.0 * W, (1 - 0.56) * H, 170);
    g.font = '700 38px "Barlow Condensed", "Arial Narrow", sans-serif';
    g.fillStyle = '#ffffff';
    const last = name.split(' ').slice(-1)[0].toUpperCase();
    g.fillText(last, 0.0 * W, (1 - 0.78) * H);
    g.fillText(last, 1.0 * W, (1 - 0.78) * H);
  } else {
    g.fillStyle = trim;
    g.fillRect(0, H * 0.86, W, 14); // waistband
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  printCache.set(key, t);
  return t;
}

/**
 * The printed textures wrap around the body, and the wrap line runs down the back. A triangle that
 * straddles it would squeeze the whole print into a thin strip (a jagged line down the spine), so
 * those triangles get their own vertices with u pushed past 1, and the texture repeats.
 */
const seamFixed = new WeakSet<THREE.BufferGeometry>();
function fixSeam(mesh: THREE.SkinnedMesh) {
  const src = mesh.geometry;
  if (seamFixed.has(src) || !src.attributes.uv) return;
  const g = src.index ? src.toNonIndexed() : src;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i += 3) {
    const u = [uv.getX(i), uv.getX(i + 1), uv.getX(i + 2)];
    if (Math.max(...u) - Math.min(...u) > 0.5) for (let k = 0; k < 3; k++) if (u[k] < 0.5) uv.setX(i + k, u[k] + 1);
  }
  uv.needsUpdate = true;
  seamFixed.add(g);
  mesh.geometry = g;
}

export function Athlete({ def, color, trim, isUser, selected, quality, onSelect, onHover, hidden }: Props) {
  const gltf = useGLTF(URL_, true, true);
  const h = hashId(def.id + def.name);
  const skin = SKIN[h % SKIN.length];
  const hair = HAIR[(h >>> 4) % HAIR.length];
  const style = HAIR_STYLES[(h >>> 9) % HAIR_STYLES.length];
  const S = def.heightCm / REF_HEIGHT;
  const build = def.pos === 'C' || def.pos === 'PF' ? 1.07 : def.pos === 'SF' ? 1.02 : 0.97;
  const high = quality === 'high';

  const model = useMemo(() => {
    gltf.scene.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (m.isSkinnedMesh && ['jersey', 'shorts'].includes((m.material as THREE.Material).name)) fixSeam(m);
    });
    const root = cloneSkinned(gltf.scene) as THREE.Group;
    const shoeDark = (h >>> 21) % 3 === 0;
    const mats: Record<string, THREE.Material> = {
      skin: new THREE.MeshPhysicalMaterial({ color: skin, roughness: 0.47, sheen: 0.35, sheenColor: new THREE.Color('#ffb08a'), sheenRoughness: 0.6, clearcoat: 0.08, clearcoatRoughness: 0.5, vertexColors: true }),
      jersey: new THREE.MeshPhysicalMaterial({ map: printTexture(color, trim, def.number, def.name, 'jersey'), roughness: 0.72, sheen: 0.7, sheenRoughness: 0.5, sheenColor: new THREE.Color('#ffffff'), vertexColors: true }),
      shorts: new THREE.MeshPhysicalMaterial({ map: printTexture(color, trim, def.number, def.name, 'shorts'), roughness: 0.68, sheen: 0.7, sheenRoughness: 0.45, sheenColor: new THREE.Color('#ffffff'), vertexColors: true }),
      shoe: new THREE.MeshPhysicalMaterial({ color: shoeDark ? '#17171a' : '#f2f2ef', roughness: 0.38, clearcoat: 0.35, vertexColors: true }),
      hair: new THREE.MeshStandardMaterial({ color: hair, roughness: 0.92, vertexColors: true }),
      eye: new THREE.MeshPhysicalMaterial({ color: '#e6dfd3', roughness: 0.25, clearcoat: 1 }),
      iris: new THREE.MeshPhysicalMaterial({ color: '#1c110a', roughness: 0.1, clearcoat: 1 }),
    };
    const parts: THREE.SkinnedMesh[] = [];
    root.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh) return;
      const matName = (m.material as THREE.Material).name;
      m.material = mats[matName] ?? mats.skin;
      m.frustumCulled = false;
      m.castShadow = high && ['skin', 'jersey', 'shorts', 'shoe'].includes(matName);
      m.receiveShadow = false;
      if (m.name.startsWith('hair-')) m.visible = m.name === style;
      if (!high && (m.name === 'eyes' || m.name === 'iris')) m.visible = false;
      parts.push(m);
    });
    const bone = (n: string) => root.getObjectByName(n) as THREE.Bone;
    const B = {
      hips: bone('Hips'),
      spine: bone('Spine'),
      spine1: bone('Spine1'),
      spine2: bone('Spine2'),
      neck: bone('Neck'),
      head: bone('Head'),
      // The old rig's "L" side sits at −x: the model's Right* bones.
      shL: bone('RightArm'),
      shR: bone('LeftArm'),
      elL: bone('RightForeArm'),
      elR: bone('LeftForeArm'),
      wrL: bone('RightHand'),
      wrR: bone('LeftHand'),
      hipL: bone('RightUpLeg'),
      hipR: bone('LeftUpLeg'),
      knL: bone('RightLeg'),
      knR: bone('LeftLeg'),
      anL: bone('RightFoot'),
      anR: bone('LeftFoot'),
    };
    const hipsRest = B.hips.position.clone();
    const handAnchor = new THREE.Object3D();
    handAnchor.position.set(0, -0.1, 0.07);
    B.wrR.add(handAnchor);
    const eyeAnchor = new THREE.Object3D();
    eyeAnchor.position.set(0, 0.113, 0.075);
    B.head.add(eyeAnchor);
    return { root, B, hipsRest, handAnchor, eyeAnchor, parts, mats };
  }, [gltf.scene, color, trim, skin, hair, style, def.number, def.name, high, h]);

  const r = {
    root: useRef<THREE.Group>(null),
    ring: useRef<THREE.Mesh>(null),
  };
  const cur = useRef<Pose>({ ...NEUTRAL });
  const heading = useRef<number>(def.team === 'O' ? Math.PI : 0);
  const cyc = useRef((h % 628) / 100);
  const seed = (h % 100) / 16;
  const tmp = useMemo(() => new THREE.Vector3(), []);
  const q = useMemo(() => ({ e: new THREE.Euler(), a: new THREE.Quaternion(), rest: new THREE.Quaternion(), z: new THREE.Vector3(0, 0, 1) }), []);

  /** Set a limb bone from the pose angles, undoing the model's rest spread first. */
  const limb = (b: THREE.Bone, x: number, y: number, z: number, restZ: number) => {
    q.e.set(x, y, z, 'XYZ');
    q.a.setFromEuler(q.e);
    q.rest.setFromAxisAngle(q.z, -restZ);
    b.quaternion.copy(q.a).multiply(q.rest);
  };

  useFrame((state, delta) => {
    const f = frames[def.id];
    const root = r.root.current;
    if (!f || !root) return;
    const clock = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);
    const strideLen = (f.anim === 'run' || f.anim === 'closeout' ? 2.4 : f.anim === 'slide' ? 1.1 : 1.6) * S;
    cyc.current += (f.speed / strideLen) * Math.PI * 2 * dt;
    const hasBall = ballState.holder === def.id;
    const target = poseFor(f, cyc.current, clock, hasBall, seed);
    // Debug (?debug): a pose set from the console replaces the animation, to tune joint angles.
    const forced = (window as unknown as { __pose?: Partial<Pose> }).__pose;
    if (forced) Object.assign(target, forced);

    let want: number;
    const moving = f.speed > 0.4 && !Number.isNaN(f.heading);
    const bx = ballState.x;
    const bz = ballState.z;
    if (moving && f.anim !== 'slide') want = f.heading;
    else {
      const tx = def.team === 'O' && (hasBall || !ballState.holder) ? COURT.rim.x : bx;
      const tz = def.team === 'O' && (hasBall || !ballState.holder) ? COURT.rim.z : bz;
      want = Math.hypot(tx - f.p.x, tz - f.p.z) < 0.3 ? heading.current : Math.atan2(tx - f.p.x, tz - f.p.z);
    }
    let dh = want - heading.current;
    while (dh > Math.PI) dh -= Math.PI * 2;
    while (dh < -Math.PI) dh += Math.PI * 2;
    heading.current += dh * (1 - Math.exp(-dt * 9));
    if (!hasBall) {
      let hy = Math.atan2(bx - f.p.x, bz - f.p.z) - heading.current;
      while (hy > Math.PI) hy -= Math.PI * 2;
      while (hy < -Math.PI) hy += Math.PI * 2;
      target.headYaw = Math.max(-1.0, Math.min(1.0, hy)) * 0.8;
    }
    const ct = contacts[def.id];
    const now = usePlayback.getState().t;
    if (ct && now >= ct.t && now - ct.t < 0.6) {
      const kk = ct.strength * (1 - (now - ct.t) / 0.6);
      const hc = heading.current;
      const lx = ct.dx * Math.cos(hc) - ct.dz * Math.sin(hc);
      const lz = ct.dx * Math.sin(hc) + ct.dz * Math.cos(hc);
      target.lean += lz * 0.45 * kk;
      target.sway += -lx * 0.32 * kk;
      target.twist += lx * 0.25 * kk;
      target.crouch += 0.05 * kk;
      target.shLz -= 0.45 * kk;
      target.shRz += 0.45 * kk;
      target.kneeL += 0.2 * kk;
      target.kneeR += 0.2 * kk;
    }
    const k = 1 - Math.exp(-dt * 16);
    const c = cur.current;
    for (const key of Object.keys(target) as (keyof Pose)[]) c[key] += (target[key] - c[key]) * k;

    const { B, hipsRest } = model;
    root.position.set(f.p.x, c.jump, f.p.z);
    c.yaw = target.yaw;
    root.rotation.y = heading.current + c.yaw;
    B.hips.position.set(hipsRest.x, hipsRest.y + (-c.crouch + c.bob) / S, hipsRest.z);
    B.hips.rotation.set(0, -c.twist * 0.5, c.sway);
    B.spine.rotation.set(c.lean * 0.35, c.twist * 0.3, -c.sway * 0.2);
    B.spine1.rotation.set(c.lean * 0.35, c.twist * 0.35, -c.sway * 0.2);
    B.spine2.rotation.set(c.lean * 0.3, c.twist * 0.35, -c.sway * 0.2);
    const hy = c.headYaw - c.twist;
    B.neck.rotation.set(-c.lean * 0.3, hy * 0.4, 0);
    B.head.rotation.set(-c.lean * 0.3, hy * 0.6, 0);
    limb(B.shL, c.shLx, c.shLy, c.shLz, -ARM_REST);
    limb(B.shR, c.shRx, c.shRy, c.shRz, ARM_REST);
    B.elL.rotation.set(c.elL, 0, 0);
    B.elR.rotation.set(c.elR, 0, 0);
    B.wrL.rotation.set(c.wrL, 0, 0);
    B.wrR.rotation.set(c.wrR, 0, 0);
    limb(B.hipL, c.hipLx, 0, c.hipLz, -LEG_REST);
    limb(B.hipR, c.hipRx, 0, c.hipRz, LEG_REST);
    B.knL.rotation.set(c.kneeL, 0, 0);
    B.knR.rotation.set(c.kneeR, 0, 0);
    B.anL.rotation.set(c.ankL, 0, -c.hipLz * 0.8);
    B.anR.rotation.set(c.ankR, 0, -c.hipRz * 0.8);

    live.pos[def.id] = f.p;
    live.heading[def.id] = heading.current;
    model.handAnchor.getWorldPosition(tmp);
    live.hand[def.id] = { x: tmp.x, y: tmp.y, z: tmp.z };
    model.eyeAnchor.getWorldPosition(tmp);
    live.eye[def.id] = { x: tmp.x, y: tmp.y, z: tmp.z };
    live.gaze[def.id] = heading.current + c.headYaw;
    if (r.ring.current) (r.ring.current.material as THREE.MeshBasicMaterial).opacity = 0.75 + Math.sin(clock * 3) * 0.12;
  });

  const events = {
    onClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      onSelect?.(def.id);
    },
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      onHover?.(def.id);
      document.body.style.cursor = 'pointer';
    },
    onPointerOut: () => {
      onHover?.(null);
      document.body.style.cursor = '';
    },
  };

  return (
    <group ref={r.root} visible={!hidden}>
      {(isUser || selected) && (
        <mesh ref={r.ring} rotation-x={-Math.PI / 2} position={[0, 0.015, 0]}>
          <ringGeometry args={[0.44, isUser ? 0.54 : 0.5, 48]} />
          <meshBasicMaterial color={isUser ? '#f2b33d' : '#ffffff'} transparent opacity={0.8} depthWrite={false} />
        </mesh>
      )}
      {!high && (
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.012, 0]}>
          <circleGeometry args={[0.34, 20]} />
          <meshBasicMaterial color="#000" transparent opacity={0.3} depthWrite={false} />
        </mesh>
      )}
      {/* Tap target */}
      <mesh position={[0, 1.0 * S, 0]} visible={false} {...events}>
        <boxGeometry args={[0.8, 2.1 * S, 0.8]} />
        <meshBasicMaterial />
      </mesh>
      <group scale={[S * build, S, S * build]}>
        <primitive object={model.root} />
      </group>
    </group>
  );
}
