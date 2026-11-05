import * as THREE from 'three';
import { COURT } from '@/engine/court';

/**
 * Procedural textures: no image downloads, so the court renders instantly on slow
 * connections. Floor area covers x ∈ [-8.5, 8.5], z ∈ [-1.5, 15.5] metres.
 */
export const FLOOR = { x0: -8.5, x1: 8.5, z0: -1.5, z1: 15.5 };

let floorTex: THREE.CanvasTexture | null = null;

export function floorTexture(quality: 'high' | 'low') {
  if (floorTex) return floorTex;
  const ppm = quality === 'high' ? 120 : 70;
  const W = Math.round((FLOOR.x1 - FLOOR.x0) * ppm);
  const H = Math.round((FLOOR.z1 - FLOOR.z0) * ppm);
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d')!;
  const X = (x: number) => (x - FLOOR.x0) * ppm;
  const Z = (z: number) => (z - FLOOR.z0) * ppm;

  // Maple planks running baseline to half court.
  const plankW = 0.07 * ppm;
  for (let i = 0; i * plankW < W; i++) {
    const shade = 0.93 + ((i * 7919) % 13) / 160;
    const r = Math.round(214 * shade);
    const gg = Math.round(170 * shade);
    const bb = Math.round(118 * shade);
    g.fillStyle = `rgb(${r},${gg},${bb})`;
    g.fillRect(i * plankW, 0, plankW + 1, H);
    // board joints
    let y = ((i * 3571) % 7) * ppm * 0.4;
    g.fillStyle = 'rgba(90,55,25,0.18)';
    while (y < H) {
      g.fillRect(i * plankW, y, plankW, 1);
      y += ppm * (1.6 + ((i * 131) % 5) * 0.4);
    }
    g.fillStyle = 'rgba(90,55,25,0.12)';
    g.fillRect(i * plankW, 0, 1, H);
  }
  // Grain noise
  if (quality === 'high') {
    for (let k = 0; k < 9000; k++) {
      const x = Math.random() * W;
      const y = Math.random() * H;
      g.fillStyle = `rgba(110,70,30,${Math.random() * 0.05})`;
      g.fillRect(x, y, 1, 6 + Math.random() * 30);
    }
  }

  // Out of bounds apron
  g.fillStyle = '#1b2433';
  g.fillRect(0, 0, X(-7.5), H);
  g.fillRect(X(7.5), 0, W - X(7.5), H);
  g.fillRect(0, 0, W, Z(0));

  // Painted key
  g.fillStyle = 'rgba(28,46,82,0.88)';
  g.fillRect(X(-COURT.laneHalfWidth), Z(0), COURT.laneHalfWidth * 2 * ppm, COURT.freeThrowZ * ppm);
  // Center circle fill
  g.beginPath();
  g.arc(X(0), Z(14), 1.8 * ppm, 0, Math.PI * 2);
  g.fillStyle = 'rgba(28,46,82,0.88)';
  g.fill();

  // Lines
  g.strokeStyle = '#f4f1ea';
  g.lineWidth = 0.05 * ppm;
  g.lineCap = 'butt';
  const line = (x1: number, z1: number, x2: number, z2: number) => {
    g.beginPath();
    g.moveTo(X(x1), Z(z1));
    g.lineTo(X(x2), Z(z2));
    g.stroke();
  };
  // Boundaries
  line(-7.5, 0, 7.5, 0);
  line(-7.5, 0, -7.5, 15.5);
  line(7.5, 0, 7.5, 15.5);
  line(-7.5, 14, 7.5, 14);
  // Key
  g.strokeRect(X(-COURT.laneHalfWidth), Z(0), COURT.laneHalfWidth * 2 * ppm, COURT.freeThrowZ * ppm);
  // Free-throw circle (top half solid, bottom dashed)
  g.beginPath();
  g.arc(X(0), Z(COURT.freeThrowZ), COURT.circleRadius * ppm, 0, Math.PI);
  g.stroke();
  g.setLineDash([0.3 * ppm, 0.3 * ppm]);
  g.beginPath();
  g.arc(X(0), Z(COURT.freeThrowZ), COURT.circleRadius * ppm, Math.PI, Math.PI * 2);
  g.stroke();
  g.setLineDash([]);
  // Three-point line
  const r = COURT.threeRadius * ppm;
  const cz = Z(COURT.rim.z);
  const a = Math.acos(COURT.cornerX / COURT.threeRadius);
  line(-COURT.cornerX, 0, -COURT.cornerX, COURT.rim.z + Math.sin(a) * COURT.threeRadius);
  line(COURT.cornerX, 0, COURT.cornerX, COURT.rim.z + Math.sin(a) * COURT.threeRadius);
  g.beginPath();
  g.arc(X(0), cz, r, a, Math.PI - a);
  g.stroke();
  // Restricted area
  g.beginPath();
  g.arc(X(0), cz, COURT.restricted * ppm, 0, Math.PI);
  g.stroke();
  line(-COURT.restricted, COURT.rim.z, -COURT.restricted, 1.2);
  line(COURT.restricted, COURT.rim.z, COURT.restricted, 1.2);
  // Lane hash marks
  for (const zz of [1.75, 2.6, 3.45, 4.3]) {
    line(-COURT.laneHalfWidth - 0.1, zz, -COURT.laneHalfWidth, zz);
    line(COURT.laneHalfWidth, zz, COURT.laneHalfWidth + 0.1, zz);
  }
  // Center circle
  g.beginPath();
  g.arc(X(0), Z(14), 1.8 * ppm, Math.PI, Math.PI * 2);
  g.stroke();
  // Wordmark at center court, partially visible
  g.save();
  g.translate(X(0), Z(14.9));
  g.fillStyle = 'rgba(244,241,234,0.9)';
  g.font = `700 ${0.62 * ppm}px "Barlow Condensed", "Arial Narrow", sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('GAMEMIND', 0, 0);
  g.restore();

  floorTex = new THREE.CanvasTexture(cv);
  floorTex.colorSpace = THREE.SRGBColorSpace;
  floorTex.anisotropy = 4;
  return floorTex;
}

const jerseyCache = new Map<string, THREE.CanvasTexture>();

export function numberTexture(n: number, fg: string) {
  const key = `${n}-${fg}`;
  const hit = jerseyCache.get(key);
  if (hit) return hit;
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 128;
  const g = cv.getContext('2d')!;
  g.clearRect(0, 0, 128, 128);
  g.fillStyle = fg;
  g.font = '700 96px "Barlow Condensed", "Arial Narrow", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(n), 64, 70);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  jerseyCache.set(key, t);
  return t;
}

let ballTex: THREE.CanvasTexture | null = null;
export function ballTexture() {
  if (ballTex) return ballTex;
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 128;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#d4631f';
  g.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 1500; i++) {
    g.fillStyle = `rgba(80,30,10,${Math.random() * 0.25})`;
    g.fillRect(Math.random() * 256, Math.random() * 128, 1.5, 1.5);
  }
  g.strokeStyle = '#2a140a';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(0, 64);
  g.lineTo(256, 64);
  g.moveTo(64, 0);
  g.lineTo(64, 128);
  g.moveTo(192, 0);
  g.lineTo(192, 128);
  g.stroke();
  g.beginPath();
  g.ellipse(128, 64, 40, 64, 0, 0, Math.PI * 2);
  g.stroke();
  ballTex = new THREE.CanvasTexture(cv);
  ballTex.colorSpace = THREE.SRGBColorSpace;
  return ballTex;
}
