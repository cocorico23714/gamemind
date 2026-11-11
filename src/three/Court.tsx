import { useMemo } from 'react';
import * as THREE from 'three';
import { COURT } from '@/engine/court';
import { FLOOR, floorTexture } from './textures';

/** The court. `full` draws both halves (two baskets) for the simulator. */
export function Court({ quality, full = false }: { quality: 'high' | 'low'; full?: boolean }) {
  if (!full) return <HalfCourt quality={quality} />;
  return (
    <group>
      <HalfCourt quality={quality} cut />
      <group position={[0, 0, 28]} rotation-y={Math.PI}>
        <HalfCourt quality={quality} cut noArena />
      </group>
    </group>
  );
}

function HalfCourt({ quality, cut = false, noArena = false }: { quality: 'high' | 'low'; cut?: boolean; noArena?: boolean }) {
  const tex = useMemo(() => floorTexture(quality), [quality]);
  const w = FLOOR.x1 - FLOOR.x0;
  const zEnd = cut ? 14 : FLOOR.z1;
  const d = zEnd - FLOOR.z0;
  // Cropped to the half-court line when two halves meet (no overlap, no flicker).
  const floorGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(w, d);
    if (cut) {
      const vMin = (FLOOR.z1 - zEnd) / (FLOOR.z1 - FLOOR.z0);
      const uv = g.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setY(i, vMin + uv.getY(i) * (1 - vMin));
      uv.needsUpdate = true;
    }
    return g;
  }, [w, d, cut, zEnd]);
  const netGeo = useMemo(() => {
    // A tapered net from the rim down, drawn as line segments.
    const pts: THREE.Vector3[] = [];
    const top = 0.225;
    const bottom = 0.13;
    const hgt = 0.42;
    const n = 12;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const b = ((i + 1.5) / n) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * top, 0, Math.sin(a) * top), new THREE.Vector3(Math.cos(b) * bottom, -hgt, Math.sin(b) * bottom));
      pts.push(new THREE.Vector3(Math.cos(b) * top, 0, Math.sin(b) * top), new THREE.Vector3(Math.cos(a) * bottom, -hgt, Math.sin(a) * bottom));
    }
    return new THREE.BufferGeometry().setFromPoints(pts);
  }, []);

  return (
    <group>
      {/* arena floor beyond the court */}
      {!noArena && (
        <mesh rotation-x={-Math.PI / 2} position={[0, -0.01, cut ? 14 : 6]} receiveShadow>
          <planeGeometry args={[80, cut ? 100 : 80]} />
          <meshStandardMaterial color="#10151d" roughness={1} />
        </mesh>
      )}
      {/* the court */}
      <mesh rotation-x={-Math.PI / 2} position={[(FLOOR.x0 + FLOOR.x1) / 2, 0, (FLOOR.z0 + zEnd) / 2]} receiveShadow geometry={floorGeo}>
        <meshStandardMaterial map={tex} roughness={0.42} metalness={0.02} />
      </mesh>

      {/* stanchion and backboard */}
      <group position={[0, 0, -1.2]}>
        <mesh position={[0, 0.5, -0.6]} castShadow={quality === 'high'}>
          <boxGeometry args={[1.2, 1, 1.4]} />
          <meshStandardMaterial color="#1a2230" roughness={0.6} />
        </mesh>
        <mesh position={[0, 2.0, 0.15]} rotation-x={0.42}>
          <boxGeometry args={[0.18, 3.2, 0.18]} />
          <meshStandardMaterial color="#2a3446" roughness={0.5} />
        </mesh>
        <mesh position={[0, 3.3, 0.75]}>
          <boxGeometry args={[0.12, 0.12, 1.6]} />
          <meshStandardMaterial color="#2a3446" />
        </mesh>
      </group>
      <group position={[0, COURT.rimHeight, COURT.rim.z]}>
        {/* backboard: 1.8 m wide, 1.05 m tall, face 1.2 m from baseline */}
        <mesh position={[0, 0.38, -0.375]}>
          <boxGeometry args={[1.8, 1.05, 0.04]} />
          <meshPhysicalMaterial color="#cfe3f5" transparent opacity={0.28} roughness={0.05} />
        </mesh>
        <lineSegments position={[0, 0.38, -0.35]}>
          <edgesGeometry args={[new THREE.BoxGeometry(1.8, 1.05, 0.001)]} />
          <lineBasicMaterial color="#f4f1ea" />
        </lineSegments>
        <lineSegments position={[0, 0.2, -0.35]}>
          <edgesGeometry args={[new THREE.BoxGeometry(0.59, 0.45, 0.001)]} />
          <lineBasicMaterial color="#f4f1ea" />
        </lineSegments>
        {/* rim */}
        <mesh rotation-x={Math.PI / 2}>
          <torusGeometry args={[0.23, 0.012, 8, 32]} />
          <meshStandardMaterial color="#e2541c" roughness={0.4} metalness={0.4} />
        </mesh>
        <mesh position={[0, 0, -0.29]}>
          <boxGeometry args={[0.08, 0.04, 0.15]} />
          <meshStandardMaterial color="#e2541c" />
        </mesh>
        <lineSegments geometry={netGeo}>
          <lineBasicMaterial color="#f4f1ea" transparent opacity={0.85} />
        </lineSegments>
      </group>
    </group>
  );
}
