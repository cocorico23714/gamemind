/**
 * What this device can do, measured once. Phones with a strong GPU get the full
 * picture at a sensible resolution; older or power-saving devices get a light scene
 * that stays smooth. Desktop gets everything.
 */
export type Tier = 'low' | 'mid' | 'high';

export interface DeviceProfile {
  tier: Tier;
  mobile: boolean;
  touch: boolean;
  gpu: string;
  /** Highest pixel ratio worth rendering at on this device. */
  maxDpr: number;
  shadowMap: number;
}

let cached: DeviceProfile | null = null;

function gpuName(): string {
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) return '';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return String(name || '');
  } catch {
    return '';
  }
}

export function deviceProfile(): DeviceProfile {
  if (cached) return cached;
  const nav = (typeof navigator !== 'undefined' ? navigator : {}) as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  const touch = typeof window !== 'undefined' && ('ontouchstart' in window || (nav.maxTouchPoints ?? 0) > 0);
  const ua = nav.userAgent ?? '';
  const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (touch && typeof window !== 'undefined' && Math.min(window.screen.width, window.screen.height) < 820);
  const gpu = typeof document !== 'undefined' ? gpuName() : '';
  const g = gpu.toLowerCase();
  const mem = nav.deviceMemory;
  const cores = nav.hardwareConcurrency ?? 4;
  let tier: Tier = 'mid';
  const strongGpu = /apple (m\d|gpu)|nvidia|geforce|rtx|radeon|adreno.*(6[4-9]\d|7\d\d|8\d\d)|mali-g(7[1-9]|[6-9]\d\d|9\d\d)|immortalis|xclipse|iris xe|arc/.test(g);
  const weakGpu = /swiftshader|llvmpipe|mali-(4|t)|adreno.*([2-4]\d\d|5[0-3]\d)|powervr|intel.*hd graphics [2-5]\d\d|gma/.test(g);
  if (weakGpu || (mem !== undefined && mem <= 2) || cores <= 2 || nav.connection?.saveData) tier = 'low';
  else if (strongGpu && (mem === undefined || mem >= 4) && cores >= 4) tier = 'high';
  else if (!mobile && (mem === undefined || mem >= 4)) tier = 'high';
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  // Sharp picture first: strong phones render at up to 2.25x, desktops at up to 2.5x.
  const maxDpr = tier === 'low' ? Math.min(dpr, 1.0) : mobile ? Math.min(dpr, tier === 'high' ? 2.25 : 1.6) : Math.min(dpr, 2.5);
  cached = { tier, mobile, touch, gpu, maxDpr, shadowMap: tier === 'high' ? (mobile ? 1024 : 2048) : 512 };
  return cached;
}
