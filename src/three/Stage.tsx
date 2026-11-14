import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html, Line, OrbitControls, PerformanceMonitor } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitImpl } from 'three-stdlib';
import type { Scenario } from '@/engine/types';
import type { Frozen } from '@/engine/resolve';
import { afterShot, analyze, sampleBall } from '@/engine/play';
import { sampleAt } from '@/engine/spacing';
import { deviceProfile } from './device';
import { COURT } from '@/engine/court';
import { Court } from './Court';
import { Humanoid, ballState, frames } from './Humanoid';
import { Athlete } from './Athlete';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ballTexture } from './textures';
import { live, usePlayback } from './playback';
import { resetBodies, resolveBodies } from './bodies';
import { useSettings } from '@/state/settings';
import { useT } from '@/i18n';

export type CameraMode = 'court' | 'broadcast' | 'behind' | 'baseline' | 'overhead' | 'follow' | 'eyes' | 'shoulder';
export type OverlayKey = 'lanes' | 'drives' | 'help' | 'assign' | 'mismatch' | 'open';

export const OFF_COLOR = '#c63b2b';
export const OFF_TRIM = '#fff4e6';
export const DEF_COLOR = '#1f4fb8';
export const DEF_TRIM = '#eef3ff';

/* ---------------- frame driver: advances the clock and samples every track ---------------- */

function FrameDriver({ onEnd }: { onEnd?: () => void }) {
  const ended = useRef(false);
  const serial = usePlayback((s) => s.serial);
  useEffect(() => {
    ended.current = false;
    resetBodies();
  }, [serial]);
  useFrame((_, delta) => {
    const pb = usePlayback.getState();
    const clip = pb.clip;
    if (!clip) return;
    let t = pb.t;
    if (pb.playing) {
      t = Math.min(clip.duration, t + Math.min(delta, 0.05) * pb.speed);
      usePlayback.setState({ t });
      if (t >= clip.duration) {
        usePlayback.setState({ playing: false, ended: true });
        if (!ended.current) {
          ended.current = true;
          onEnd?.();
        }
      }
    }
    for (const id of Object.keys(clip.tracks)) frames[id] = sampleAt(clip, id, t);
    const holderNow = sampleBall(clip, t, (id) => frames[id]?.p ?? { x: 0, z: 6 }).holder;
    // Solid bodies: resolve contact before anything else reads positions.
    resolveBodies(frames, holderNow, t, Math.min(delta, 0.05) * (pb.playing ? pb.speed : 0.3));
    const ball = sampleBall(clip, t, (id) => frames[id]?.p ?? { x: 0, z: 6 });
    ballState.holder = ball.holder;
    if (ball.holder) {
      ballState.x = frames[ball.holder].p.x;
      ballState.z = frames[ball.holder].p.z;
    } else if (ball.seg?.type === 'shot' && t >= ball.seg.t1) {
      const a = afterShot(ball.seg, t);
      ballState.x = a.x;
      ballState.y = a.y;
      ballState.z = a.z;
    } else {
      ballState.x = ball.x;
      ballState.y = ball.y;
      ballState.z = ball.z;
    }
    live.marks = clip.marks.filter((m) => t >= m.t && t <= m.t + m.dur);
  }, -1);
  return null;
}

/* ---------------- ball ---------------- */

function Ball() {
  const ref = useRef<THREE.Mesh>(null);
  const tex = useMemo(() => ballTexture(), []);
  useFrame((state) => {
    const m = ref.current;
    if (!m) return;
    const h = ballState.holder;
    if (h) {
      const f = frames[h];
      const hand = live.hand[h];
      const heading = live.heading[h] ?? 0;
      const IN_HAND = ['shoot', 'pass', 'layup', 'reverse', 'floater', 'euro', 'dunk', 'alleyoop', 'stepback', 'hook', 'dropstep', 'upunder', 'catch'];
      if (f?.anim === 'dribble' && hand) {
        // The ball bounces under the dribbling hand and comes back up into it.
        const ph = Math.abs(Math.sin(state.clock.elapsedTime * Math.PI * 2.2));
        const top = Math.max(0.5, hand.y - 0.14);
        m.position.set(hand.x, 0.13 + ph * (top - 0.13), hand.z);
      } else if (hand && f && IN_HAND.includes(f.anim)) {
        m.position.set(hand.x, hand.y + 0.05, hand.z);
      } else if (f && hand) {
        // Held in two hands in front of the body: it moves with the hands (and with a jump or a crouch).
        const fw = { x: Math.sin(heading) * 0.3, z: Math.cos(heading) * 0.3 };
        m.position.set(f.p.x + fw.x, Math.max(0.6, hand.y - 0.02), f.p.z + fw.z);
      } else if (f) {
        const fw = { x: Math.sin(heading) * 0.3, z: Math.cos(heading) * 0.3 };
        m.position.set(f.p.x + fw.x, 1.12, f.p.z + fw.z);
      }
    } else m.position.set(ballState.x, ballState.y, ballState.z);
    m.rotation.x += 0.08;
  });
  return (
    <mesh ref={ref} castShadow>
      <sphereGeometry args={[0.12, 24, 16]} />
      <meshStandardMaterial map={tex} roughness={0.7} />
    </mesh>
  );
}

/* ---------------- camera ---------------- */

/** Fixed and tracking court views. Player-lock views are computed per frame in the rig. */
/** Full court (simulator) and which basket the offense attacks: fixed views flip to that end. */
export const courtView = { full: false, far: false };

function presets(mode: CameraMode, narrow: boolean): { pos: THREE.Vector3; look: THREE.Vector3 } {
  const r = presetsNear(mode, narrow);
  if (!courtView.far || mode === 'broadcast' || mode === 'follow') return r;
  const flip = (v: THREE.Vector3) => new THREE.Vector3(-v.x, v.y, 28 - v.z);
  return { pos: flip(r.pos), look: flip(r.look) };
}

function presetsNear(mode: CameraMode, narrow: boolean): { pos: THREE.Vector3; look: THREE.Vector3 } {
  const bx = courtView.far ? -ballState.x : ballState.x;
  const bz = courtView.far ? 28 - ballState.z : ballState.z;
  if (mode === 'broadcast' && courtView.full) {
    // Full court: the TV camera follows the ball end to end.
    const z = Math.max(2.5, Math.min(25.5, ballState.z));
    return { pos: new THREE.Vector3(-13, 6, z + (courtView.far ? -1.5 : 1.5)), look: new THREE.Vector3(ballState.x * 0.5, 1.0, z) };
  }
  if (mode === 'follow') {
    const rim = courtView.far ? { x: 0, z: 28 - COURT.rim.z } : COURT.rim;
    const dir = new THREE.Vector3(rim.x - ballState.x, 0, rim.z - ballState.z);
    if (dir.lengthSq() < 0.01) dir.set(0, 0, courtView.far ? 1 : -1);
    dir.normalize();
    const pos = new THREE.Vector3(ballState.x, 0, ballState.z).add(dir.clone().multiplyScalar(-6.5)).add(new THREE.Vector3(0, 3.6, 0));
    return { pos, look: new THREE.Vector3(ballState.x, 0.9, ballState.z).add(dir.multiplyScalar(3)) };
  }
  switch (mode) {
    case 'court':
      return { pos: new THREE.Vector3(narrow ? -15 : -14, narrow ? 10 : 8, narrow ? 7.5 : 6.5), look: new THREE.Vector3(0, 0.6, 5.8) };
    case 'broadcast':
      // Low sideline camera that pans with the ball, like a TV game camera.
      return { pos: new THREE.Vector3(-11.5, 5.2, Math.max(3, Math.min(11, bz + 1.5))), look: new THREE.Vector3(bx * 0.6, 1.0, Math.max(2.5, Math.min(10, bz))) };
    case 'behind':
      return { pos: new THREE.Vector3(0, narrow ? 8.6 : 7.2, narrow ? 19 : 20.5), look: new THREE.Vector3(0, 0.4, narrow ? 5.4 : 4.6) };
    case 'baseline':
      return { pos: new THREE.Vector3(1.2, 4.2, -5.2), look: new THREE.Vector3(0, 1, 7) };
    case 'overhead':
      return { pos: new THREE.Vector3(0, narrow ? 26 : 20, 7.4), look: new THREE.Vector3(0, 0, 6.6) };
    default:
      return { pos: new THREE.Vector3(0, 9, 20), look: new THREE.Vector3(0, 0.5, 5) };
  }
}

/** Where a player is looking: his gaze, pulled toward the ball when it is in front of him. */
function gazeOf(id: string): number {
  const g = live.gaze[id] ?? 0;
  const e = live.eye[id];
  if (!e) return g;
  const toBall = Math.atan2(ballState.x - e.x, ballState.z - e.z);
  let d = toBall - g;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d) < 1.2 ? g + d * 0.6 : g;
}

function CameraRig({ mode, focus, enabled = true }: { mode: CameraMode; focus: string; enabled?: boolean }) {
  const { camera, size, gl } = useThree();
  const controls = useRef<OrbitImpl>(null);
  const target = useRef<{ pos: THREE.Vector3; look: THREE.Vector3 } | null>(null);
  const look = useRef({ yaw: 0, pitch: 0, dragging: false, x: 0, y: 0 });
  const narrow = size.width < size.height * 1.05;
  const locked = mode === 'eyes' || mode === 'shoulder';
  const tracking = locked || mode === 'broadcast' || mode === 'follow';

  useEffect(() => {
    target.current = presets(mode, narrow);
    look.current.yaw = 0;
    look.current.pitch = 0;
    const cam = camera as THREE.PerspectiveCamera;
    cam.fov = mode === 'eyes' ? 78 : mode === 'shoulder' ? 62 : 42;
    cam.updateProjectionMatrix();
  }, [mode, focus, narrow, camera]);

  // In player-lock views, dragging looks around (head turn), releasing eases back.
  useEffect(() => {
    if (!locked) return;
    const el = gl.domElement;
    const down = (e: PointerEvent) => {
      look.current.dragging = true;
      look.current.x = e.clientX;
      look.current.y = e.clientY;
    };
    const move = (e: PointerEvent) => {
      if (!look.current.dragging) return;
      look.current.yaw -= (e.clientX - look.current.x) * 0.006;
      look.current.pitch = Math.max(-0.6, Math.min(0.5, look.current.pitch - (e.clientY - look.current.y) * 0.004));
      look.current.x = e.clientX;
      look.current.y = e.clientY;
    };
    const up = () => (look.current.dragging = false);
    el.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return () => {
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
  }, [locked, gl]);

  useFrame((_, delta) => {
    if (!controls.current) return;
    const dt = Math.min(delta, 0.05);
    // Debug (?debug): a fixed close-up camera set from the console, for reviewing animation frames.
    const dbg = (window as unknown as { __cam?: { pos: [number, number, number]; look: [number, number, number]; fov?: number } }).__cam;
    if (dbg) {
      const cam = camera as THREE.PerspectiveCamera;
      cam.position.set(...dbg.pos);
      controls.current.target.set(...dbg.look);
      if (dbg.fov && cam.fov !== dbg.fov) {
        cam.fov = dbg.fov;
        cam.updateProjectionMatrix();
      }
      controls.current.update();
      return;
    }
    if (locked) {
      const e = live.eye[focus];
      if (!e) return;
      if (!look.current.dragging) {
        look.current.yaw *= Math.exp(-dt * 1.5);
        look.current.pitch *= Math.exp(-dt * 1.5);
      }
      const yaw = gazeOf(focus) + look.current.yaw;
      const fwd = new THREE.Vector3(Math.sin(yaw), Math.sin(-0.12 + look.current.pitch), Math.cos(yaw)).normalize();
      const eye = new THREE.Vector3(e.x, e.y, e.z);
      let pos: THREE.Vector3;
      if (mode === 'eyes') pos = eye.clone().add(new THREE.Vector3(fwd.x, 0, fwd.z).normalize().multiplyScalar(0.14));
      else {
        const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
        pos = eye.clone().add(new THREE.Vector3(fwd.x, 0, fwd.z).normalize().multiplyScalar(-2.3)).add(right.multiplyScalar(-0.55)).add(new THREE.Vector3(0, 0.45, 0));
      }
      const k = 1 - Math.exp(-dt * (mode === 'eyes' ? 18 : 8));
      camera.position.lerp(pos, k);
      controls.current.target.lerp(pos.clone().add(fwd.multiplyScalar(8)), k);
      controls.current.update();
      return;
    }
    if (tracking) target.current = presets(mode, narrow);
    const tg = target.current;
    if (!tg) return;
    const k = 1 - Math.exp(-dt * (tracking ? 2.4 : 3.2));
    camera.position.lerp(tg.pos, k);
    controls.current.target.lerp(tg.look, k);
    controls.current.update();
    if (!tracking && camera.position.distanceTo(tg.pos) < 0.05) target.current = null;
  });
  return (
    <OrbitControls
      ref={controls}
      enabled={enabled && !locked}
      enablePan={false}
      minDistance={0.1}
      maxDistance={34}
      maxPolarAngle={Math.PI * 0.49}
      onStart={() => {
        if (!tracking) target.current = null;
      }}
    />
  );
}

/* ---------------- field of vision ---------------- */

/** A fan on the floor showing what the focused player can see; players outside it get a blind-spot ring. */
function VisionCone({ focus, ids }: { focus: string; ids: string[] }) {
  const fan = useRef<THREE.Mesh>(null);
  const rings = useRef<(THREE.Mesh | null)[]>([]);
  const others = ids.filter((id) => id !== focus);
  const HALF = (110 * Math.PI) / 180 / 2;
  useFrame(() => {
    const e = live.eye[focus];
    const f = frames[focus];
    if (!e || !f || !fan.current) return;
    const g = gazeOf(focus);
    fan.current.position.set(f.p.x, 0.028, f.p.z);
    // CircleGeometry sweeps from +x counter-clockwise; map gaze yaw (from +z toward +x) onto it.
    fan.current.rotation.set(-Math.PI / 2, 0, g - Math.PI / 2 - HALF);
    others.forEach((id, i) => {
      const m = rings.current[i];
      const p = frames[id]?.p;
      if (!m || !p) return;
      let d = Math.atan2(p.x - f.p.x, p.z - f.p.z) - g;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      m.visible = Math.abs(d) > HALF;
      m.position.set(p.x, 0.03, p.z);
    });
  });
  return (
    <group>
      <mesh ref={fan}>
        <circleGeometry args={[11, 40, 0, HALF * 2]} />
        <meshBasicMaterial color="#f2b33d" transparent opacity={0.09} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      {others.map((id, i) => (
        <mesh key={id} ref={(m) => (rings.current[i] = m)} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[0.5, 0.58, 32]} />
          <meshBasicMaterial color="#ff5a4f" transparent opacity={0.7} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

/* ---------------- tactical overlays ---------------- */

const riskColor = (r: number) => (r < 0.04 ? '#3fbf7f' : r < 0.1 ? '#f2b33d' : '#ff5a4f');

function Overlays({ frozen, show, userIsOffense }: { frozen: Frozen; show: Record<OverlayKey, boolean>; userIsOffense: boolean }) {
  const a = useMemo(() => analyze(frozen), [frozen]);
  const P = frozen.pos;
  const y = 0.03;
  const v = (p: { x: number; z: number }, yy = y) => new THREE.Vector3(p.x, yy, p.z);
  const ball = P[frozen.ball];
  const { tr } = useT();
  return (
    <group>
      {show.lanes &&
        a.lanes.map((l) => (
          <Line key={l.to} points={[v(ball, 1.1), v(P[l.to], 1.1)]} color={riskColor(l.risk)} lineWidth={2} dashed dashSize={0.25} gapSize={0.15} transparent opacity={0.9} />
        ))}
      {show.drives &&
        a.drives.map((d) => (
          <group key={d.side}>
            <Line points={[v(ball), v(d.to)]} color={d.open > 1.4 ? '#3fbf7f' : d.open > 0.8 ? '#f2b33d' : '#ff5a4f'} lineWidth={4} transparent opacity={0.85} />
            <mesh position={v(d.to, 0.035)} rotation-x={-Math.PI / 2}>
              <circleGeometry args={[0.18, 16]} />
              <meshBasicMaterial color={d.open > 1.4 ? '#3fbf7f' : d.open > 0.8 ? '#f2b33d' : '#ff5a4f'} />
            </mesh>
          </group>
        ))}
      {show.help &&
        a.helpZones.map((h) => (
          <mesh key={h.id} position={v(h.at, 0.022)} rotation-x={-Math.PI / 2}>
            <ringGeometry args={[h.r - 0.06, h.r, 48]} />
            <meshBasicMaterial color="#7aa6ff" transparent opacity={0.55} depthWrite={false} />
          </mesh>
        ))}
      {show.help &&
        a.helpZones.map((h) => (
          <mesh key={`f-${h.id}`} position={v(h.at, 0.02)} rotation-x={-Math.PI / 2}>
            <circleGeometry args={[h.r, 48]} />
            <meshBasicMaterial color="#7aa6ff" transparent opacity={0.08} depthWrite={false} />
          </mesh>
        ))}
      {show.assign &&
        a.assignments.map((m) => <Line key={m.o} points={[v(P[m.o]), v(P[m.d])]} color="#e8ecf2" lineWidth={1} transparent opacity={0.5} dashed dashSize={0.12} gapSize={0.12} />)}
      {show.open &&
        a.open.map((id) => (
          <mesh key={id} position={v(P[id], 0.024)} rotation-x={-Math.PI / 2}>
            <ringGeometry args={[0.62, 0.72, 40]} />
            <meshBasicMaterial color="#f2b33d" transparent opacity={0.9} depthWrite={false} />
          </mesh>
        ))}
      {show.mismatch &&
        a.mismatches.map((m) => (
          <Html key={m.o} position={[P[m.o].x, 2.55, P[m.o].z]} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
            <span className="whitespace-nowrap rounded-sm bg-black/75 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#f2b33d]">
              {m.cm >= 12 ? `+${m.cm} cm` : tr({ en: 'Mismatch', fr: 'Mismatch' })}
            </span>
          </Html>
        ))}
      {userIsOffense && null}
    </group>
  );
}

/* ---------------- marks (Help! Open! Score) ---------------- */

function Marks() {
  const [, force] = useState(0);
  const last = useRef('');
  useFrame(() => {
    const k = live.marks.map((m) => `${m.at}${m.t}`).join('|');
    if (k !== last.current) {
      last.current = k;
      force((n) => n + 1);
    }
  });
  const { tr } = useT();
  return (
    <>
      {live.marks.map((m) => {
        const p = frames[m.at]?.p;
        if (!p) return null;
        const color = m.tone === 'off' ? 'text-[#ffb4a8]' : m.tone === 'def' ? 'text-[#b9cdff]' : 'text-white';
        return (
          <Html key={`${m.at}${m.t}`} position={[p.x, 2.7, p.z]} center zIndexRange={[30, 0]} style={{ pointerEvents: 'none' }}>
            <span className={`display whitespace-nowrap text-xl font-extrabold uppercase drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] ${color}`}>{tr(m.text)}</span>
          </Html>
        );
      })}
    </>
  );
}

function HoverLabel({ id, scenario }: { id: string | null; scenario: Scenario }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    if (!id || !ref.current) return;
    const p = frames[id]?.p;
    if (p) ref.current.position.set(p.x, 2.45, p.z);
  });
  if (!id) return null;
  const pl = scenario.players.find((p) => p.id === id);
  if (!pl) return null;
  return (
    <group ref={ref}>
      <Html center zIndexRange={[25, 0]} style={{ pointerEvents: 'none' }}>
        <span className="whitespace-nowrap rounded-sm bg-black/80 px-2 py-1 font-mono text-[11px] text-white">
          #{pl.number} {pl.name} · {pl.pos}
        </span>
      </Html>
    </group>
  );
}

/* ---------------- stage ---------------- */

export interface StageProps {
  scenario: Scenario;
  frozen: Frozen | null;
  showOverlays: boolean;
  camera: CameraMode;
  /** Player whose eyes the player-lock cameras use. */
  focus?: string;
  /** Show the focused player's field of vision on the floor. */
  vision?: boolean;
  selected: string | null;
  onSelect: (id: string | null) => void;
  onEnd?: () => void;
  /** Studio: enables dragging players on the floor. */
  onDrag?: (id: string, x: number, z: number) => void;
  /** Simulator: draw the full court with both baskets. */
  fullCourt?: boolean;
  /** Simulator: the offense attacks the far basket (fixed camera views turn around). */
  attackFar?: boolean;
}

function DragPlane({ onDrag, dragging, setDragging }: { onDrag: (id: string, x: number, z: number) => void; dragging: string | null; setDragging: (s: string | null) => void }) {
  return (
    <mesh
      rotation-x={-Math.PI / 2}
      position={[0, 0.005, 6.5]}
      onPointerMove={(e) => {
        if (!dragging) return;
        e.stopPropagation();
        onDrag(dragging, Math.max(-7.4, Math.min(7.4, e.point.x)), Math.max(0.2, Math.min(13.8, e.point.z)));
      }}
      onPointerUp={() => setDragging(null)}
      onPointerLeave={() => setDragging(null)}
    >
      <planeGeometry args={[40, 40]} />
      <meshBasicMaterial visible={false} />
    </mesh>
  );
}

export function Stage(props: StageProps) {
  const { scenario, frozen, showOverlays, camera, selected, onSelect, onEnd, onDrag, vision } = props;
  const focus = props.focus ?? scenario.user;
  courtView.full = !!props.fullCourt;
  courtView.far = !!props.attackFar;
  const quality = useSettings((s) => s.quality);
  const overlays = useSettings((s) => s.overlays);
  // Adaptive resolution: start at the device's pixel ratio (capped) and step down
  // when the frame rate drops; fall back to light graphics if it keeps dropping.
  const device = useMemo(() => deviceProfile(), []);
  // If this device struggles, lighten the scene for this session only; it gets a fresh
  // chance next time instead of being stuck on low graphics for good.
  const [strained, setStrained] = useState(false);
  const q: 'high' | 'low' = strained ? 'low' : quality;
  const maxDpr = q === 'high' ? device.maxDpr : Math.min(device.maxDpr, device.mobile ? 1.0 : 1.25);
  const [dpr, setDpr] = useState(maxDpr);
  // Stop drawing while the tab or app is in the background: saves the battery on phones.
  const [visible, setVisible] = useState(() => typeof document === 'undefined' || document.visibilityState !== 'hidden');
  useEffect(() => {
    const on = () => setVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
  const [hover, setHover] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const userIsOffense = scenario.players.find((p) => p.id === scenario.user)?.team === 'O';
  const [glOk] = useState(() => {
    try {
      const c = document.createElement('canvas');
      return !!(c.getContext('webgl2') || c.getContext('webgl'));
    } catch {
      return false;
    }
  });
  const { t } = useT();
  if (!glOk) return <div className="arena flex h-full items-center justify-center p-8 text-center text-sm text-white/80">{t('play.webglOff')}</div>;

  return (
    <Canvas
      shadows={q === 'high'}
      dpr={dpr}
      frameloop={visible ? 'always' : 'never'}
      camera={{ position: [0, 9, 22], fov: 42, near: 0.1, far: 120 }}
      gl={{ antialias: q === 'high', powerPreference: 'high-performance' }}
      onPointerMissed={() => onSelect(null)}
      onCreated={({ gl, scene }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.05;
        scene.background = new THREE.Color('#0b0e14');
        // Soft reflected arena light on skin, jerseys and the floor (no download: built in code).
        if (q === 'high') {
          const pm = new THREE.PMREMGenerator(gl);
          scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
          scene.environmentIntensity = 0.45;
          pm.dispose();
        }
        scene.fog = new THREE.Fog('#0b0e14', 30, 60);
      }}
    >
      <PerformanceMonitor
        flipflops={3}
        onDecline={() => setDpr((d) => Math.max(0.7, Math.round((d - 0.25) * 100) / 100))}
        onIncline={() => setDpr((d) => Math.min(maxDpr, Math.round((d + 0.25) * 100) / 100))}
        onFallback={() => {
          setDpr(device.mobile ? 0.8 : 0.9);
          setStrained(true);
        }}
      />
      <Suspense fallback={null}>
        <hemisphereLight args={['#dfe8ff', '#2a1d12', 0.55]} />
        <ambientLight intensity={0.25} />
        {/* Fill from the baseline side, so faces and jerseys are readable from every camera. */}
        <directionalLight position={[5, 8, -14]} intensity={1.5} color="#e6ecff" />
        <directionalLight
          position={[-6, 16, 10]}
          intensity={1.35}
          castShadow={q === 'high'}
          shadow-mapSize={[device.shadowMap, device.shadowMap]}
          shadow-camera-left={props.fullCourt ? -18 : -12}
          shadow-camera-right={props.fullCourt ? 18 : 12}
          shadow-camera-top={props.fullCourt ? 22 : 12}
          shadow-camera-bottom={props.fullCourt ? -22 : -12}
          shadow-bias={-0.0004}
        />
        <spotLight position={[0, 14, 6]} angle={0.9} penumbra={0.8} intensity={q === 'high' ? 60 : 30} distance={40} decay={1.6} />
        <FrameDriver onEnd={onEnd} />
        <Court quality={q} full={props.fullCourt} />
        {scenario.players.map((p) => (
          <Suspense key={p.id} fallback={<Humanoid def={p} color={p.team === 'O' ? OFF_COLOR : DEF_COLOR} trim={p.team === 'O' ? OFF_TRIM : DEF_TRIM} isUser={p.id === scenario.user} selected={selected === p.id} quality={q} />}>
          <Athlete
            def={p}
            color={p.team === 'O' ? OFF_COLOR : DEF_COLOR}
            trim={p.team === 'O' ? OFF_TRIM : DEF_TRIM}
            isUser={p.id === scenario.user}
            hidden={camera === 'eyes' && props.focus === p.id}
            selected={selected === p.id}
            quality={q}
            onSelect={(id) => {
              if (onDrag) setDragging(id);
              onSelect(id);
            }}
            onHover={setHover}
          />
          </Suspense>
        ))}
        <Ball />
        {frozen && showOverlays && <Overlays frozen={frozen} show={overlays} userIsOffense={userIsOffense} />}
        <Marks />
        <HoverLabel id={hover && hover !== selected ? hover : null} scenario={scenario} />
        {onDrag && <DragPlane onDrag={onDrag} dragging={dragging} setDragging={setDragging} />}
        <CameraRig mode={camera} focus={focus} enabled={!dragging} />
        {vision && <VisionCone focus={focus} ids={scenario.players.map((p) => p.id)} />}
      </Suspense>
    </Canvas>
  );
}
