import { useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import type { PlayerDef } from '@/engine/types';
import { COURT } from '@/engine/court';
import type { PlayerFrame } from '@/engine/play';
import { numberTexture } from './textures';
import { live, usePlayback } from './playback';
import { contacts } from './bodies';

/**
 * Procedural basketball player.
 *
 * Anatomy: every segment is a lathe-turned profile (deltoid, biceps, forearm taper,
 * quadriceps, calf, ankle), scaled from the player's height with athletic
 * proportions (legs ≈ 0.49 of height, arm span ≈ 1.04 × height).
 * Motion: stride frequency follows ground speed so feet do not skate; the pelvis
 * bobs twice per stride, the chest counter-rotates against the hips, the head
 * tracks the ball, and every action has its own footwork.
 */

export const frames: Record<string, PlayerFrame> = {};
export const ballState = { holder: null as string | null, x: 0, y: 1, z: 6 };

export const SKIN = ['#4d2e1e', '#633c26', '#6e4128', '#8a5536', '#a86f4b', '#c48c66', '#dcae8a', '#ecc9a9'];
export const HAIR = ['#0e0907', '#1a120c', '#2a1b11', '#3b2716', '#120d0a', '#4b321b', '#6b4a2b'];
type HairStyle = 'buzz' | 'afro' | 'fade' | 'locs' | 'bald' | 'waves';
const STYLES: HairStyle[] = ['buzz', 'afro', 'fade', 'locs', 'bald', 'waves', 'fade', 'buzz'];

export const hashId = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

/** Lathe geometry from a (radius, y) profile, optionally flattened front-to-back. */
function lathe(profile: [number, number][], seg: number, scaleZ = 1, scaleX = 1) {
  const g = new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(Math.max(0.001, r), y)),
    seg,
  );
  if (scaleZ !== 1 || scaleX !== 1) g.scale(scaleX, 1, scaleZ);
  g.computeVertexNormals();
  return g;
}

export interface Pose {
  bob: number; // pelvis vertical offset (m)
  jump: number;
  crouch: number;
  lean: number; // torso pitch
  twist: number; // chest yaw against hips
  sway: number; // pelvis roll
  headYaw: number;
  hipLx: number; hipRx: number; hipLz: number; hipRz: number;
  kneeL: number; kneeR: number;
  ankL: number; ankR: number;
  shLx: number; shRx: number; shLz: number; shRz: number; shLy: number; shRy: number;
  elL: number; elR: number;
  wrL: number; wrR: number;
  /** Extra turn of the whole body (spin move), radians. */
  yaw: number;
}

export const NEUTRAL: Pose = {
  bob: 0, jump: 0, crouch: 0.02, lean: 0.05, twist: 0, sway: 0, headYaw: 0,
  hipLx: -0.04, hipRx: -0.04, hipLz: -0.05, hipRz: 0.05,
  kneeL: 0.1, kneeR: 0.1, ankL: -0.06, ankR: -0.06,
  shLx: 0.06, shRx: 0.06, shLz: -0.16, shRz: 0.16, shLy: 0, shRy: 0,
  elL: -0.28, elR: -0.28, wrL: 0, wrR: 0,
  yaw: 0,
};

/** Footwork and upper body for one frame. `cyc` is the stride phase in radians. */
export function poseFor(f: PlayerFrame, cyc: number, clock: number, hasBall: boolean, seed: number): Pose {
  const p: Pose = { ...NEUTRAL };
  const moving = f.speed > 0.35;

  const stride = (amp: number, runFactor: number) => {
    const s = Math.sin(cyc);
    const c = Math.cos(cyc);
    p.hipLx = -s * amp - 0.08 * runFactor;
    p.hipRx = s * amp - 0.08 * runFactor;
    // swing leg folds under the body, stance leg stays nearly straight
    p.kneeL = 0.18 + Math.max(0, -c) * (0.9 + 0.7 * runFactor) * amp;
    p.kneeR = 0.18 + Math.max(0, c) * (0.9 + 0.7 * runFactor) * amp;
    p.ankL = -(p.hipLx + p.kneeL) * 0.55;
    p.ankR = -(p.hipRx + p.kneeR) * 0.55;
    p.bob = Math.abs(Math.sin(cyc)) * 0.045 * amp - 0.02 * runFactor;
    p.sway = Math.sin(cyc) * 0.05 * amp;
    p.twist = -Math.sin(cyc) * 0.16 * amp;
    p.shLx = s * amp * (1.1 + 0.25 * runFactor);
    p.shRx = -s * amp * (1.1 + 0.25 * runFactor);
    p.shLz = -0.14;
    p.shRz = 0.14;
    p.elL = -0.55 - 0.9 * runFactor;
    p.elR = -0.55 - 0.9 * runFactor;
    p.lean = 0.06 + 0.24 * runFactor;
  };

  const stance = (depth: number) => {
    p.crouch = 0.17 * depth;
    p.lean = 0.3 * depth;
    p.hipLx = -0.62 * depth;
    p.hipRx = -0.62 * depth;
    p.hipLz = -0.26;
    p.hipRz = 0.26;
    p.kneeL = 1.0 * depth;
    p.kneeR = 1.0 * depth;
    p.ankL = -0.38 * depth;
    p.ankR = -0.38 * depth;
    // active hands: upper arms out, forearms up, palms facing the ball
    p.shLz = -0.78;
    p.shRz = 0.78;
    p.shLx = -0.55;
    p.shRx = -0.55;
    p.elL = -1.15;
    p.elR = -1.15;
    p.wrL = 0.2;
    p.wrR = 0.2;
  };

  // Arm shapes, tuned joint by joint in the pose viewer. Inward rotation of the upper arm (shRy < 0,
  // shLy > 0) is what brings the hands together in front of the body.
  type Arms = Partial<Pick<Pose, 'shRx' | 'shRy' | 'shRz' | 'elR' | 'wrR' | 'shLx' | 'shLy' | 'shLz' | 'elL' | 'wrL'>>;
  const HOLD: Arms = { shRx: -0.6, elR: -1.5, shRy: -0.8, shLx: -0.6, elL: -1.5, shLy: 0.8, wrR: 0, wrL: 0 }; // ball at the belt, two hands
  const CHEST: Arms = { shRx: -1.5, elR: -2.0, shRy: -0.9, shLx: -1.4, elL: -1.9, shLy: 0.9, wrR: 0, wrL: 0 }; // ball under the chin
  const SET: Arms = { shRx: -1.9, elR: -1.9, shRy: -0.7, shLx: -1.7, elL: -1.8, shLy: 0.9, wrR: -0.3, wrL: 0 }; // set point above the forehead
  const RELEASE: Arms = { shRx: -2.75, elR: -0.1, shRy: -0.2, shLx: -1.9, elL: -1.5, shLy: 0.7, wrR: 1.2, wrL: 0 }; // arm straight, wrist snapped, guide hand stays
  const arms = (a: Arms, b: Arms = a, k = 0) => {
    const e = k * k * (3 - 2 * k);
    for (const key of Object.keys(a) as (keyof Arms)[]) p[key] = (a[key] ?? 0) + ((b[key] ?? a[key] ?? 0) - (a[key] ?? 0)) * e;
  };
  /** The jump shot from the moment the ball is gathered: dip, rise to the set point, release, follow through. */
  const jumper = (t: number) => {
    const u = Math.min(1, t / 0.75);
    if (u < 0.26) {
      const k = u / 0.26; // dip: knees load while the ball comes up to the chin
      p.crouch = 0.16 * k;
      p.kneeL = p.kneeR = 0.2 + 0.8 * k;
      p.hipLx = p.hipRx = -0.1 - 0.45 * k;
      p.ankL = p.ankR = -0.38 * k;
      p.lean = 0.12;
      arms(HOLD, CHEST, k);
    } else {
      const v = (u - 0.26) / 0.74;
      p.jump = Math.sin(Math.min(1, v * 1.12) * Math.PI) * 0.3;
      const land = Math.max(0, v - 0.78) / 0.22; // knees give on the landing
      p.kneeL = p.kneeR = 0.12 + 0.5 * land;
      p.hipLx = p.hipRx = -0.06 - 0.2 * land;
      p.ankL = p.ankR = 0.4 * Math.sin(Math.min(1, v * 1.4) * Math.PI); // toes point in the air
      p.crouch = 0.05 * land;
      p.lean = -0.03;
      if (v < 0.3) arms(CHEST, SET, v / 0.3);
      else if (v < 0.46) arms(SET, RELEASE, (v - 0.3) / 0.16);
      else arms(RELEASE);
    }
  };

  switch (f.anim) {
    case 'idle': {
      // athletic ready position, weight shifting
      const w = Math.sin(clock * 0.9 + seed) * 0.5 + 0.5;
      p.crouch = 0.05;
      p.hipLx = p.hipRx = -0.18;
      p.kneeL = 0.28 + w * 0.08;
      p.kneeR = 0.28 + (1 - w) * 0.08;
      p.ankL = p.ankR = -0.12;
      p.sway = (w - 0.5) * 0.06;
      p.lean = 0.1;
      p.hipLz = -0.1;
      p.hipRz = 0.1;
      p.shLx = p.shRx = -0.25;
      p.elL = p.elR = -0.9;
      if (hasBall) {
        // triple-threat: ball on the hip, shoulders square
        p.crouch = 0.1;
        p.kneeL = p.kneeR = 0.55;
        p.hipLx = p.hipRx = -0.38;
        p.ankL = p.ankR = -0.2;
        arms(HOLD);
      }
      break;
    }
    case 'stance':
      stance(1);
      p.sway = Math.sin(clock * 1.7 + seed) * 0.03;
      break;
    case 'jog':
    case 'run':
      if (moving) stride(f.anim === 'run' ? 0.85 : 0.55, f.anim === 'run' ? 1 : 0.35);
      break;
    case 'closeout':
      if (moving) stride(0.8, 0.9);
      p.shRx = -2.75;
      p.elR = -0.12;
      p.shLx = -0.9;
      p.elL = -0.5;
      // chop steps on arrival
      if (f.phase > 0.7) {
        p.crouch = 0.12;
        p.kneeL = p.kneeR = 0.7;
        p.hipLx = p.hipRx = -0.45;
      }
      break;
    case 'slide': {
      stance(0.9);
      // step–together: lead leg reaches, trail leg closes
      const s = Math.sin(cyc);
      p.hipLz = -0.26 - Math.max(0, s) * 0.32;
      p.hipRz = 0.26 + Math.max(0, -s) * 0.32;
      p.bob = Math.abs(s) * 0.025;
      break;
    }
    case 'dribble': {
      // The hand rides the ball: up with it, then pushes it back down.
      const bounce = 1 - 2 * Math.abs(Math.sin(clock * Math.PI * 2.2));
      if (moving) {
        stride(0.72, 0.75);
        p.lean = 0.26;
      } else {
        stance(0.55);
        p.shLz = -0.55;
      }
      // ball arm pumps from the shoulder and wrist; off arm protects
      p.shRx = -0.5 + bounce * 0.12;
      p.shRz = 0.28;
      p.elR = -0.65 + bounce * 0.15;
      p.wrR = 0.35 + bounce * 0.35;
      // Off arm: bent, forearm across the body to shield the ball.
      p.shLx = -0.7;
      p.elL = -1.5;
      p.shLy = 0.9;
      p.shLz = -0.1;
      if (moving) p.lean = 0.3;
      break;
    }
    case 'shoot':
      jumper(f.since);
      break;
    case 'pass': {
      // Chest pass: step, both arms snap straight from the chest, thumbs down.
      const u = Math.min(1, f.since / 0.3);
      p.hipLx = -0.5;
      p.hipRx = 0.2;
      p.kneeL = 0.5;
      p.kneeR = 0.25;
      p.crouch = 0.07;
      p.lean = 0.22;
      const OUT: Arms = { shRx: -1.45, elR: -0.08, shRy: -0.25, shLx: -1.45, elL: -0.08, shLy: 0.25, wrR: -0.6, wrL: -0.6 };
      arms({ ...CHEST, shRx: -1.2, shLx: -1.2 }, OUT, u);
      break;
    }
    case 'catch': {
      // Hands out to meet the ball, then it is pulled in to the belt.
      const k = Math.min(1, f.since / 0.3);
      arms({ shRx: -1.3, elR: -0.6, shRy: -0.35, shLx: -1.3, elL: -0.6, shLy: 0.35, wrR: 0, wrL: 0 }, HOLD, k);
      p.crouch = 0.09;
      p.kneeL = p.kneeR = 0.48;
      p.hipLx = p.hipRx = -0.3;
      p.ankL = p.ankR = -0.18;
      break;
    }
    case 'layup':
    case 'reverse':
    case 'floater': {
      // Last step, one-leg take-off, knee drive, ball up with one hand.
      const dur = f.anim === 'floater' ? 0.6 : 0.75;
      const u = Math.min(1, f.since / dur);
      const lift = Math.max(0, Math.min(1, (u - 0.22) / 0.78));
      const top = f.anim === 'floater' ? 0.24 : 0.42;
      p.jump = Math.sin(lift * Math.PI) * top;
      p.lean = 0.14 * (1 - lift);
      p.hipRx = -0.35 - 1.0 * Math.sin(lift * Math.PI * 0.9); // knee drive
      p.kneeR = 0.5 + 1.1 * Math.sin(lift * Math.PI * 0.9);
      p.hipLx = 0.15 * lift;
      p.kneeL = u < 0.22 ? 0.55 : 0.12 + 0.5 * Math.max(0, lift - 0.7);
      p.ankL = 0.3 * lift;
      // Two hands on the gather, then the ball goes up in one hand; the other arm shields it.
      const up = Math.min(1, lift * 1.5);
      const reach: Arms = { shRx: -2.95, elR: -0.12, shRy: -0.15, wrR: 0.9, shLx: -1.2, elL: -1.3, shLy: 0.5, wrL: 0 };
      if (u < 0.22) arms(HOLD, CHEST, u / 0.22);
      else arms(CHEST, reach, up);
      if (f.anim === 'reverse') {
        p.twist = 0.75 * lift;
        p.lean = -0.12 * lift;
        p.headYaw = 0.6 * lift;
      }
      break;
    }
    case 'euro': {
      // A long step one way, a long step the other way, then up.
      const u = Math.min(1, f.since / 0.9);
      if (u < 0.56) {
        const side = u < 0.28 ? 1 : -1;
        const k = Math.sin(((u % 0.28) / 0.28) * Math.PI);
        p.sway = 0.24 * side * k;
        p.twist = -0.3 * side * k;
        p.crouch = 0.12;
        p.lean = 0.2;
        p.hipLz = side > 0 ? -0.55 * k : -0.1;
        p.hipRz = side < 0 ? 0.55 * k : 0.1;
        p.hipLx = side > 0 ? -0.5 * k : 0.2;
        p.hipRx = side < 0 ? -0.5 * k : 0.2;
        p.kneeL = p.kneeR = 0.6;
        // The ball is carried in two hands and swung away from the defender on each step.
        arms(HOLD, CHEST, 0.6);
        p.shRz = -0.3 * side * k;
        p.shLz = -0.3 * side * k;
      } else {
        const lift = (u - 0.56) / 0.44;
        p.jump = Math.sin(lift * Math.PI) * 0.38;
        p.hipRx = -0.35 - 0.9 * Math.sin(lift * Math.PI * 0.9);
        p.kneeR = 0.5 + 1.0 * Math.sin(lift * Math.PI * 0.9);
        p.kneeL = 0.12;
        arms(CHEST, { shRx: -2.95, elR: -0.12, shRy: -0.15, wrR: 0.9, shLx: -1.2, elL: -1.3, shLy: 0.5, wrL: 0 }, Math.min(1, lift * 1.5));
      }
      break;
    }
    case 'dunk':
    case 'alleyoop': {
      // Gather, rise off two feet, ball high behind the head, throw it down.
      const gather = f.anim === 'dunk' ? 0.26 : 0.04;
      const dur = f.anim === 'dunk' ? 0.95 : 0.7;
      const u = Math.min(1, f.since / dur);
      if (u < gather) {
        const k = u / gather;
        p.crouch = 0.2 * k;
        p.kneeL = p.kneeR = 1.0 * k;
        p.hipLx = p.hipRx = -0.6 * k;
        p.ankL = p.ankR = -0.4 * k;
        p.lean = 0.2;
        arms(HOLD, CHEST, k);
      } else {
        const v = (u - gather) / (1 - gather);
        p.jump = Math.sin(Math.min(1, v * 1.05) * Math.PI) * 0.66;
        const slam = Math.max(0, Math.min(1, (v - 0.42) / 0.2));
        p.shRx = -3.25 + 0.95 * slam;
        // One hand: the ball arm cocks back and throws it down, the other arm stays low for balance.
        p.shRy = -0.15;
        p.shLx = -0.9;
        p.shLy = 0.4;
        p.elR = -0.9 * (1 - slam) - 0.1;
        p.elL = -1.0;
        p.wrR = 1.3 * slam;
        p.kneeL = p.kneeR = 0.25 + 0.75 * Math.sin(v * Math.PI);
        p.hipLx = p.hipRx = -0.25 - 0.3 * Math.sin(v * Math.PI);
        p.lean = -0.1 + 0.25 * slam;
      }
      break;
    }
    case 'stepback': {
      // Push off the front foot, hop back, land balanced, then the jumper.
      const u = f.since;
      if (u < 0.34) {
        const k = Math.sin((u / 0.34) * Math.PI);
        p.jump = 0.1 * k;
        p.lean = -0.16 * k + 0.1;
        p.crouch = 0.14;
        p.hipLx = -0.75 * k;
        p.hipRx = 0.35 * k;
        p.kneeL = 0.35 + 0.3 * k;
        p.kneeR = 0.8;
        arms(HOLD, CHEST, 0.5);
      } else {
        // Landed balanced: the same jumper, starting from the loaded knees.
        jumper(0.2 + (u - 0.34) * (0.55 / 0.55));
        p.lean = -0.06;
      }
      break;
    }
    case 'crossover':
    case 'hesi': {
      const u = Math.min(1, f.since / 0.36);
      const k = Math.sin(u * Math.PI);
      if (moving) stride(0.7, 0.7);
      else stance(0.6);
      if (f.anim === 'crossover') {
        // Low, weight thrown one way, ball snapped across the body.
        p.crouch = 0.2;
        p.lean = 0.34;
        p.sway = 0.26 * (u < 0.5 ? k : -k);
        p.twist = -0.45 * (u < 0.5 ? k : -k);
        p.shRx = -0.55;
        p.shRz = 0.3 - 0.85 * u;
        p.elR = -0.55;
        p.wrR = 0.6;
        p.shLx = -0.7;
        p.elL = -0.9;
      } else {
        // Hesitation: stand up as if stopping, shoulders rise, then go.
        p.crouch = 0.14 * (1 - k);
        p.lean = 0.24 - 0.22 * k;
        p.shRx = -0.75 - 0.3 * k;
        p.elR = -0.95;
        p.wrR = 0.5;
        p.shLx = -0.8;
        p.elL = -1.1;
        p.headYaw = 0;
      }
      break;
    }
    case 'spin': {
      const u = Math.min(1, f.since / 0.55);
      if (moving) stride(0.6, 0.6);
      p.yaw = Math.PI * 2 * (u * u * (3 - 2 * u));
      p.crouch = 0.16;
      p.lean = 0.2;
      p.shRx = -0.9;
      p.elR = -1.5;
      p.shRz = -0.2;
      p.shLx = -0.9;
      p.elL = -1.4;
      break;
    }
    case 'btl':
    case 'btb': {
      const u = Math.min(1, f.since / 0.5);
      const k = Math.sin(u * Math.PI);
      stance(0.62);
      p.lean = 0.34;
      if (f.anim === 'btl') {
        // Split stance, ball pushed down through the legs.
        p.hipLx = -0.75;
        p.hipRx = 0.25;
        p.kneeL = 0.85;
        p.kneeR = 0.7;
        p.shRx = -0.25 - 0.15 * k;
        p.shRz = 0.25 - 0.7 * k;
        p.elR = -0.35;
        p.wrR = 0.7;
        p.twist = -0.25 * k;
      } else {
        // Ball wrapped behind the back.
        p.shRx = 0.15 + 0.55 * k;
        p.shRz = 0.3 - 0.55 * k;
        p.elR = -0.75;
        p.wrR = 0.4;
        p.twist = 0.3 * k;
        p.lean = 0.2;
      }
      p.shLx = -0.8;
      p.elL = -1.0;
      break;
    }
    case 'rebound': {
      const u = Math.min(1, f.since / 0.45);
      p.jump = Math.sin(u * Math.PI) * 0.4;
      p.shRx = p.shLx = -3.05 + 1.6 * Math.max(0, u - 0.55) * 2.2;
      p.elR = p.elL = -0.15 - 1.2 * Math.max(0, u - 0.55) * 2.2;
      p.kneeL = p.kneeR = 0.2 + 0.5 * u;
      p.hipLz = -0.22;
      p.hipRz = 0.22;
      break;
    }
    case 'dropstep': {
      // Long step around the defender with a half turn to the rim, then up off both feet.
      const u = Math.min(1, f.since / 0.95);
      if (u < 0.5) {
        const k = u / 0.5;
        p.yaw = Math.PI * 0.75 * k;
        p.crouch = 0.2;
        p.lean = 0.2;
        p.hipLx = -0.9 * Math.sin(k * Math.PI);
        p.hipLz = -0.45 * Math.sin(k * Math.PI);
        p.kneeL = 0.5;
        p.kneeR = 0.9;
        p.shRx = p.shLx = -1.2;
        p.elR = p.elL = -1.7;
      } else {
        const v = (u - 0.5) / 0.5;
        p.yaw = Math.PI * 0.75;
        p.jump = Math.sin(v * Math.PI) * 0.36;
        p.shRx = -3.05;
        p.shLx = -2.6;
        p.elR = -0.9 * (1 - Math.min(1, v * 1.8)) - 0.05;
        p.elL = -0.7;
        p.wrR = v > 0.5 ? 0.9 : 0;
        p.kneeL = p.kneeR = 0.2 + 0.4 * Math.sin(v * Math.PI);
      }
      break;
    }
    case 'hook': {
      // Shoulder to the defender, the far arm sweeps the ball over the head.
      const u = Math.min(1, f.since / 0.85);
      const lift = Math.max(0, (u - 0.25) / 0.75);
      p.yaw = Math.PI * 0.5 * Math.min(1, u / 0.3);
      p.jump = Math.sin(lift * Math.PI) * 0.24;
      p.lean = -0.05;
      p.sway = 0.1;
      p.shRx = -1.4 - 1.7 * Math.min(1, lift * 1.5);
      p.shRz = 0.75 * (1 - Math.min(1, lift * 1.5)) + 0.25;
      p.elR = -0.5 * (1 - Math.min(1, lift * 1.6)) - 0.05;
      p.wrR = lift > 0.45 ? 1.2 : 0.2;
      p.shLx = -1.3;
      p.shLz = -0.7;
      p.elL = -1.3;
      p.hipRx = -0.7 * Math.sin(lift * Math.PI);
      p.kneeR = 0.9 * Math.sin(lift * Math.PI) + 0.2;
      p.kneeL = u < 0.25 ? 0.7 : 0.15;
      break;
    }
    case 'upunder': {
      // Show the shot, feet on the floor; then a long step under the defender's arms and finish.
      const u = f.since;
      if (u < 0.36) {
        const k = Math.sin((u / 0.36) * Math.PI * 0.5);
        p.yaw = Math.PI * 0.6;
        p.shRx = -1.2 - 1.7 * k;
        p.shLx = -1.2 - 1.3 * k;
        p.elR = -1.6 + 0.3 * k;
        p.elL = -1.3;
        p.kneeL = p.kneeR = 0.35 - 0.25 * k;
      } else if (u < 0.62) {
        const k = (u - 0.36) / 0.26;
        p.yaw = Math.PI * 0.6 + 0.5 * k;
        p.crouch = 0.24 * Math.sin(k * Math.PI);
        p.lean = 0.3;
        p.hipLx = -1.0 * Math.sin(k * Math.PI);
        p.kneeL = 0.5;
        p.kneeR = 1.0;
        p.shRx = p.shLx = -1.0;
        p.elR = p.elL = -1.7;
      } else {
        const v = Math.min(1, (u - 0.62) / 0.5);
        p.yaw = Math.PI * 0.6 + 0.5;
        p.jump = Math.sin(v * Math.PI) * 0.3;
        p.shRx = -1.4 - 1.6 * Math.min(1, v * 1.7);
        p.elR = -1.2 * (1 - Math.min(1, v * 1.6)) - 0.05;
        p.wrR = v > 0.5 ? 0.9 : 0.1;
        p.shLx = -1.1;
        p.elL = -1.2;
        p.hipRx = -0.9 * Math.sin(v * Math.PI);
        p.kneeR = 1.0 * Math.sin(v * Math.PI) + 0.2;
        p.kneeL = 0.15;
      }
      break;
    }
    case 'contest': {
      const u = Math.min(1, f.since / 0.6);
      p.jump = Math.sin(u * Math.PI) * 0.26;
      p.shRx = -3.0;
      p.shLx = -2.2;
      p.elR = -0.04;
      p.elL = -0.4;
      p.wrR = -0.2;
      p.lean = 0.02;
      p.kneeL = p.kneeR = 0.2;
      break;
    }
    case 'screen':
      p.crouch = 0.1;
      p.hipLz = -0.34;
      p.hipRz = 0.34;
      p.kneeL = p.kneeR = 0.5;
      p.hipLx = p.hipRx = -0.25;
      p.ankL = p.ankR = -0.2;
      // A legal screen: feet wide, arms folded tight against the chest.
      arms({ shRx: -0.55, elR: -1.95, shRy: -1.15, shLx: -0.5, elL: -1.9, shLy: 1.15, wrR: 0, wrL: 0 });
      p.lean = 0.14;
      break;
    case 'post':
    case 'box':
      stance(1.05);
      p.hipLz = -0.42;
      p.hipRz = 0.42;
      p.shLz = -1.3;
      p.shRz = 1.3;
      p.shLx = -0.1;
      p.shRx = -0.1;
      p.elL = -1.0;
      p.elR = -1.0;
      p.lean = 0.3;
      break;
  }
  return p;
}

interface Props {
  def: PlayerDef;
  color: string;
  trim: string;
  isUser: boolean;
  selected: boolean;
  quality: 'high' | 'low';
  onSelect?: (id: string) => void;
  onHover?: (id: string | null) => void;
  /** Hidden when the camera is inside this player's head. */
  hidden?: boolean;
}

export function Humanoid({ def, color, trim, isUser, selected, quality, onSelect, onHover, hidden }: Props) {
  const h = hashId(def.id + def.name);
  const skin = SKIN[h % SKIN.length];
  const hair = HAIR[(h >>> 4) % HAIR.length];
  const style = STYLES[(h >>> 9) % STYLES.length];
  const sleeve = (h >>> 13) % 5 === 0; // shooting sleeve
  const band = (h >>> 17) % 6 === 0; // headband
  const S = def.heightCm / 198;
  const build = def.pos === 'C' || def.pos === 'PF' ? 1.1 : def.pos === 'SF' ? 1.03 : 0.97;
  const high = quality === 'high';

  const geo = useMemo(() => {
    const seg = high ? 14 : 8;
    const W = build;
    const d = {
      shin: 0.255 * S * 1.98 * 0.94,
      thigh: 0.245 * S * 1.98,
      torso: 0.3 * S * 1.98,
      ua: 0.17 * S * 1.98,
      fa: 0.15 * S * 1.98,
      shoulder: 0.19 * S * W,
      hipW: 0.095 * S * W,
    };
    const hipY = d.thigh + d.shin + 0.075 * S;
    const torso = lathe(
      [
        [0.13 * S * W, -0.02],
        [0.142 * S * W, 0.06 * S],
        [0.13 * S * W, 0.17 * S], // waist
        [0.142 * S * W, 0.27 * S],
        [0.168 * S * W, 0.38 * S], // chest
        [0.172 * S * W, 0.46 * S],
        [0.15 * S * W, 0.53 * S],
        [0.1 * S, 0.575 * S],
        [0.055 * S, 0.59 * S],
      ],
      seg,
      0.68,
      1.12,
    );
    const shorts = lathe(
      [
        [0.15 * S * W, 0.05 * S],
        [0.165 * S * W, -0.04 * S],
        [0.19 * S * W, -0.16 * S],
        [0.17 * S * W, -0.2 * S],
      ],
      seg,
      0.8,
      1.05,
    );
    const shortLeg = lathe(
      [
        [0.098 * S * W, 0.02],
        [0.112 * S * W, -0.12 * S],
        [0.118 * S * W, -0.3 * S],
        [0.11 * S * W, -0.32 * S],
      ],
      seg,
    );
    const thigh = lathe(
      [
        [0.085 * S * W, 0],
        [0.09 * S * W, -0.08 * d.thigh],
        [0.088 * S * W, -0.4 * d.thigh],
        [0.07 * S * W, -0.8 * d.thigh],
        [0.058 * S * W, -d.thigh],
      ],
      seg,
    );
    const shin = lathe(
      [
        [0.056 * S * W, 0],
        [0.062 * S * W, -0.22 * d.shin], // calf
        [0.055 * S * W, -0.45 * d.shin],
        [0.038 * S, -0.82 * d.shin],
        [0.034 * S, -d.shin],
      ],
      seg,
    );
    const ua = lathe(
      [
        [0.062 * S * W, 0.02],
        [0.065 * S * W, -0.15 * d.ua], // deltoid
        [0.052 * S * W, -0.35 * d.ua],
        [0.05 * S * W, -0.6 * d.ua], // biceps
        [0.04 * S * W, -d.ua],
      ],
      seg,
    );
    const fa = lathe(
      [
        [0.04 * S * W, 0],
        [0.044 * S * W, -0.2 * d.fa],
        [0.036 * S, -0.65 * d.fa],
        [0.027 * S, -d.fa],
      ],
      seg,
    );
    const neck = lathe(
      [
        [0.07 * S, 0],
        [0.052 * S, 0.05 * S],
        [0.048 * S, 0.11 * S],
      ],
      seg,
    );
    const head = new THREE.SphereGeometry(0.1 * S, seg + 4, seg + 2);
    head.scale(0.86, 1.12, 0.98);
    const shoe = new THREE.BoxGeometry(0.105 * S, 0.1 * S, 0.29 * S, 1, 1, 2);
    const sole = new THREE.BoxGeometry(0.112 * S, 0.028 * S, 0.3 * S);
    const palm = new THREE.CapsuleGeometry(0.03 * S, 0.045 * S, 3, 8);
    palm.scale(1.05, 1, 0.55);
    const fingers = new THREE.CapsuleGeometry(0.028 * S, 0.04 * S, 3, 8);
    fingers.scale(1.05, 1, 0.4);
    const thumb = new THREE.CapsuleGeometry(0.012 * S, 0.04 * S, 2, 6);
    const ear = new THREE.SphereGeometry(0.022 * S, 6, 6);
    ear.scale(0.5, 1, 0.8);
    const nose = new THREE.ConeGeometry(0.017 * S, 0.04 * S, 6);
    const hairGeo =
      style === 'afro'
        ? new THREE.SphereGeometry(0.118 * S, seg + 2, seg, 0, Math.PI * 2, 0, Math.PI * 0.58)
        : style === 'bald'
          ? null
          : new THREE.SphereGeometry(0.103 * S, seg + 2, seg, 0, Math.PI * 2, 0, style === 'fade' ? Math.PI * 0.32 : Math.PI * 0.5);
    hairGeo?.scale(0.88, style === 'afro' ? 1.0 : 1.1, 1.0);
    const loc = new THREE.CylinderGeometry(0.009 * S, 0.008 * S, 0.14 * S, 5);
    return { d, hipY, torso, shorts, shortLeg, thigh, shin, ua, fa, neck, head, shoe, sole, palm, fingers, thumb, ear, nose, hairGeo, loc, seg };
  }, [S, build, high, style]);

  const mats = useMemo(() => {
    const c = new THREE.Color(color);
    return {
      jersey: new THREE.MeshStandardMaterial({ color: c, roughness: 0.62, sheen: 0.5 } as THREE.MeshStandardMaterialParameters),
      trimMat: new THREE.MeshStandardMaterial({ color: trim, roughness: 0.6 }),
      shorts: new THREE.MeshStandardMaterial({ color: c.clone().multiplyScalar(0.88), roughness: 0.66 }),
      skin: new THREE.MeshStandardMaterial({ color: skin, roughness: 0.55, metalness: 0.02 }),
      hair: new THREE.MeshStandardMaterial({ color: hair, roughness: 0.95 }),
      shoe: new THREE.MeshStandardMaterial({ color: (h >>> 21) % 3 === 0 ? '#151515' : '#f4f4f2', roughness: 0.45 }),
      sole: new THREE.MeshStandardMaterial({ color: '#e9e5dc', roughness: 0.7 }),
      sock: new THREE.MeshStandardMaterial({ color: (h >>> 23) % 2 ? '#f4f4f2' : '#151515', roughness: 0.85 }),
      sleeve: new THREE.MeshStandardMaterial({ color: trim, roughness: 0.7 }),
      num: new THREE.MeshBasicMaterial({ map: numberTexture(def.number, trim), transparent: true, depthWrite: false }),
    };
  }, [color, trim, skin, hair, def.number, h]);

  const r = {
    root: useRef<THREE.Group>(null),
    pelvis: useRef<THREE.Group>(null),
    spine: useRef<THREE.Group>(null),
    head: useRef<THREE.Group>(null),
    shL: useRef<THREE.Group>(null),
    shR: useRef<THREE.Group>(null),
    elL: useRef<THREE.Group>(null),
    elR: useRef<THREE.Group>(null),
    wrL: useRef<THREE.Group>(null),
    wrR: useRef<THREE.Group>(null),
    hipL: useRef<THREE.Group>(null),
    hipR: useRef<THREE.Group>(null),
    knL: useRef<THREE.Group>(null),
    knR: useRef<THREE.Group>(null),
    anL: useRef<THREE.Group>(null),
    anR: useRef<THREE.Group>(null),
    handR: useRef<THREE.Object3D>(null),
    ring: useRef<THREE.Mesh>(null),
  };
  const cur = useRef<Pose>({ ...NEUTRAL });
  const heading = useRef<number>(def.team === 'O' ? Math.PI : 0);
  const cyc = useRef((h % 628) / 100);
  const seed = (h % 100) / 16;
  const tmp = useMemo(() => new THREE.Vector3(), []);

  useFrame((state, delta) => {
    const f = frames[def.id];
    const root = r.root.current;
    if (!f || !root) return;
    const clock = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);
    // Stride: about 2.3 m per cycle at a run, 1.5 m jogging, so feet track the floor.
    const strideLen = f.anim === 'run' || f.anim === 'closeout' ? 2.4 : f.anim === 'slide' ? 1.1 : 1.6;
    cyc.current += (f.speed / strideLen) * Math.PI * 2 * dt;
    const hasBall = ballState.holder === def.id;
    const target = poseFor(f, cyc.current, clock, hasBall, seed);

    // Facing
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

    // Head tracks the ball within a natural range.
    if (!hasBall) {
      let hy = Math.atan2(bx - f.p.x, bz - f.p.z) - heading.current;
      while (hy > Math.PI) hy -= Math.PI * 2;
      while (hy < -Math.PI) hy += Math.PI * 2;
      target.headYaw = Math.max(-1.0, Math.min(1.0, hy)) * 0.8;
    }

    // Contact reaction: the body that absorbed a push leans away from it and braces.
    const ct = contacts[def.id];
    const now = usePlayback.getState().t;
    if (ct && now >= ct.t && now - ct.t < 0.6) {
      const kk = ct.strength * (1 - (now - ct.t) / 0.6);
      const hcur = heading.current;
      const lx = ct.dx * Math.cos(hcur) - ct.dz * Math.sin(hcur);
      const lz = ct.dx * Math.sin(hcur) + ct.dz * Math.cos(hcur);
      target.lean += lz * 0.45 * kk;
      target.sway += -lx * 0.32 * kk;
      target.twist += lx * 0.25 * kk;
      target.crouch += 0.05 * kk;
      target.shLz -= 0.45 * kk;
      target.shRz += 0.45 * kk;
      target.shLx -= 0.35 * kk;
      target.shRx -= 0.35 * kk;
      target.kneeL += 0.2 * kk;
      target.kneeR += 0.2 * kk;
    }

    const k = 1 - Math.exp(-dt * 16);
    const c = cur.current;
    for (const key of Object.keys(target) as (keyof Pose)[]) c[key] += (target[key] - c[key]) * k;

    root.position.set(f.p.x, c.jump, f.p.z);
    c.yaw = target.yaw;
    root.rotation.y = heading.current + c.yaw;
    r.pelvis.current!.position.y = geo.hipY - c.crouch + c.bob;
    r.pelvis.current!.rotation.set(0, -c.twist * 0.5, c.sway);
    r.spine.current!.rotation.set(c.lean, c.twist, -c.sway * 0.6);
    r.head.current!.rotation.set(-c.lean * 0.6, c.headYaw - c.twist, 0);
    r.shL.current!.rotation.set(c.shLx, c.shLy, c.shLz);
    r.shR.current!.rotation.set(c.shRx, c.shRy, c.shRz);
    r.elL.current!.rotation.x = c.elL;
    r.elR.current!.rotation.x = c.elR;
    r.wrL.current!.rotation.x = c.wrL;
    r.wrR.current!.rotation.x = c.wrR;
    r.hipL.current!.rotation.set(c.hipLx, 0, c.hipLz);
    r.hipR.current!.rotation.set(c.hipRx, 0, c.hipRz);
    r.knL.current!.rotation.x = c.kneeL;
    r.knR.current!.rotation.x = c.kneeR;
    r.anL.current!.rotation.set(c.ankL, 0, -c.hipLz * 0.8);
    r.anR.current!.rotation.set(c.ankR, 0, -c.hipRz * 0.8);

    live.pos[def.id] = f.p;
    live.heading[def.id] = heading.current;
    if (r.handR.current) {
      r.handR.current.getWorldPosition(tmp);
      live.hand[def.id] = { x: tmp.x, y: tmp.y, z: tmp.z };
    }
    if (r.head.current) {
      r.head.current.getWorldPosition(tmp);
      live.eye[def.id] = { x: tmp.x, y: tmp.y + 0.03 * S, z: tmp.z };
      live.gaze[def.id] = heading.current + c.headYaw;
    }
    if (r.ring.current) (r.ring.current.material as THREE.MeshBasicMaterial).opacity = 0.75 + Math.sin(clock * 3) * 0.12;
  });

  const { d, hipY } = geo;
  const cast = high;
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

  const arm = (side: -1 | 1, sh: React.RefObject<THREE.Group>, el: React.RefObject<THREE.Group>, wr: React.RefObject<THREE.Group>, withHand: boolean) => (
    <group ref={sh} position={[side * d.shoulder, d.torso * 0.88, 0]}>
      {/* deltoid cap */}
      <mesh position={[side * -0.012 * S, -0.025 * S, 0]} scale={[1, 1.15, 0.9]} material={mats.skin} castShadow={cast}>
        <sphereGeometry args={[0.052 * S * build, geo.seg, geo.seg]} />
      </mesh>
      <mesh geometry={geo.ua} material={mats.skin} castShadow={cast} />
      <group ref={el} position={[0, -d.ua, 0]}>
        <mesh geometry={geo.fa} material={sleeve && side === 1 ? mats.sleeve : mats.skin} castShadow={cast} />
        <group ref={wr} position={[0, -d.fa, 0]}>
          <mesh geometry={geo.palm} position={[0, -0.045 * S, 0.005]} material={mats.skin} />
          {high && <mesh geometry={geo.fingers} position={[0, -0.12 * S, 0.012]} rotation-x={-0.25} material={mats.skin} />}
          {high && <mesh geometry={geo.thumb} position={[side * -0.04 * S, -0.04 * S, 0.02]} rotation-z={side * 0.5} material={mats.skin} />}
          {withHand && <object3D ref={r.handR} position={[0, -0.1 * S, 0.07]} />}
        </group>
      </group>
    </group>
  );

  const leg = (side: -1 | 1, hip: React.RefObject<THREE.Group>, knee: React.RefObject<THREE.Group>, ankle: React.RefObject<THREE.Group>) => (
    <group ref={hip} position={[side * d.hipW, -0.02 * S, 0]}>
      <mesh geometry={geo.shortLeg} material={mats.shorts} castShadow={cast} />
      <mesh geometry={geo.thigh} material={mats.skin} castShadow={cast} />
      <group ref={knee} position={[0, -d.thigh, 0]}>
        <mesh material={mats.skin}>
          <sphereGeometry args={[0.058 * S * build, geo.seg, geo.seg]} />
        </mesh>
        <mesh geometry={geo.shin} material={mats.skin} castShadow={cast} />
        <mesh position={[0, -d.shin * 0.8, 0]} material={mats.sock}>
          <cylinderGeometry args={[0.042 * S, 0.039 * S, d.shin * 0.34, geo.seg]} />
        </mesh>
        <group ref={ankle} position={[0, -d.shin, 0]}>
          <mesh geometry={geo.shoe} position={[0, -0.025 * S, 0.06 * S]} material={mats.shoe} castShadow={cast} />
          <mesh geometry={geo.sole} position={[0, -0.075 * S, 0.06 * S]} material={mats.sole} />
        </group>
      </group>
    </group>
  );

  return (
    <group ref={r.root} visible={!hidden} {...events}>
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
      <mesh position={[0, hipY, 0]} visible={false}>
        <boxGeometry args={[0.8, hipY * 2.1, 0.8]} />
        <meshBasicMaterial />
      </mesh>
      <group ref={r.pelvis} position={[0, hipY, 0]}>
        <mesh geometry={geo.shorts} material={mats.shorts} castShadow={cast} />
        <group ref={r.spine}>
          <mesh geometry={geo.torso} material={mats.jersey} castShadow={cast} />
          {/* collar and arm-hole trim */}
          <mesh position={[0, d.torso * 0.96, 0]} rotation-x={Math.PI / 2} material={mats.trimMat}>
            <torusGeometry args={[0.07 * S, 0.008 * S, 6, 18]} />
          </mesh>
          <mesh position={[0, d.torso * 0.66, 0.168 * S * build * 0.68 + 0.006]} material={mats.num}>
            <planeGeometry args={[0.15 * S, 0.15 * S]} />
          </mesh>
          <mesh position={[0, d.torso * 0.64, -(0.168 * S * build * 0.68 + 0.006)]} rotation-y={Math.PI} material={mats.num}>
            <planeGeometry args={[0.23 * S, 0.23 * S]} />
          </mesh>
          <mesh geometry={geo.neck} position={[0, d.torso * 0.94, 0]} material={mats.skin} />
          <group ref={r.head} position={[0, d.torso * 0.94 + 0.25 * S, 0.008]}>
            <mesh geometry={geo.head} material={mats.skin} castShadow={cast} />
            {/* jaw */}
            <mesh position={[0, -0.06 * S, 0.02 * S]} material={mats.skin}>
              <boxGeometry args={[0.12 * S, 0.06 * S, 0.12 * S]} />
            </mesh>
            {high && <mesh geometry={geo.nose} position={[0, -0.005 * S, 0.1 * S]} rotation-x={Math.PI / 2} material={mats.skin} />}
            {high && <mesh geometry={geo.ear} position={[-0.088 * S, 0.0, 0]} material={mats.skin} />}
            {high && <mesh geometry={geo.ear} position={[0.088 * S, 0.0, 0]} material={mats.skin} />}
            {geo.hairGeo && <mesh geometry={geo.hairGeo} position={[0, style === 'afro' ? 0.025 * S : 0.012 * S, -0.008]} material={mats.hair} />}
            {style === 'locs' &&
              high &&
              Array.from({ length: 10 }).map((_, i) => {
                const a = Math.PI * 0.25 + (i / 9) * Math.PI * 1.5;
                return <mesh key={i} geometry={geo.loc} position={[Math.sin(a) * 0.085 * S, -0.04 * S, Math.cos(a) * 0.085 * S - 0.02]} material={mats.hair} />;
              })}
            {band && (
              <mesh position={[0, 0.045 * S, 0]} material={mats.trimMat}>
                <cylinderGeometry args={[0.093 * S, 0.093 * S, 0.028 * S, geo.seg + 4, 1, true]} />
              </mesh>
            )}
          </group>
          {arm(-1, r.shL, r.elL, r.wrL, false)}
          {arm(1, r.shR, r.elR, r.wrR, true)}
        </group>
        {leg(-1, r.hipL, r.knL, r.anL)}
        {leg(1, r.hipR, r.knR, r.anR)}
      </group>
    </group>
  );
}
