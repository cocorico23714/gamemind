/** GameMind icon set: 20px grid, 1.6px strokes, drawn from court geometry. */
import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement> & { size?: number };
const base = (size = 20) => ({ width: size, height: size, viewBox: '0 0 20 20', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true });

export const IToday = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <circle cx="10" cy="10" r="7" />
    <path d="M10 6v4l2.5 2" />
  </svg>
);
export const IJourney = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <circle cx="4.5" cy="15.5" r="1.6" />
    <circle cx="15.5" cy="4.5" r="1.6" />
    <path d="M6 15.5h4.5a2.5 2.5 0 0 0 0-5h-1a2.5 2.5 0 0 1 0-5H14" />
  </svg>
);
export const ICourt = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <rect x="2.5" y="3" width="15" height="14" rx="1" />
    <path d="M7 3v5.5h6V3" />
    <path d="M4 3v3.5a6 6 0 0 0 12 0V3" />
    <path d="M2.5 17h15" />
  </svg>
);
export const IBook = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M4 3.5h8.5a3 3 0 0 1 3 3v10H7a3 3 0 0 1-3-3z" />
    <path d="M4 13.5a3 3 0 0 1 3-3h8.5" />
  </svg>
);
export const IPerson = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <circle cx="10" cy="6.5" r="3" />
    <path d="M4 17c.6-3.2 3-5 6-5s5.4 1.8 6 5" />
  </svg>
);
export const IPen = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M4 16l1-3.5L13.5 4a1.8 1.8 0 0 1 2.5 2.5L7.5 15z" />
    <path d="M12 5.5l2.5 2.5" />
  </svg>
);
export const IPlay = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M6.5 4.5v11l9-5.5z" fill="currentColor" />
  </svg>
);
export const IPause = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M7 4.5v11M13 4.5v11" strokeWidth="2.4" />
  </svg>
);
export const IReplay = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M4 10a6 6 0 1 0 2-4.5" />
    <path d="M4 3.5V7h3.5" />
  </svg>
);
export const ICamera = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M3 7h3l1.5-2h5L14 7h3v8.5H3z" />
    <circle cx="10" cy="11" r="2.6" />
  </svg>
);
export const IEye = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M2.5 10s2.8-5 7.5-5 7.5 5 7.5 5-2.8 5-7.5 5-7.5-5-7.5-5z" />
    <circle cx="10" cy="10" r="2.2" />
  </svg>
);
export const IClose = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M5 5l10 10M15 5L5 15" />
  </svg>
);
export const IChevron = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M8 5l5 5-5 5" />
  </svg>
);
export const IBack = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M12 5l-5 5 5 5" />
  </svg>
);
export const ILock = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <rect x="4.5" y="9" width="11" height="8" rx="1.2" />
    <path d="M7 9V6.5a3 3 0 0 1 6 0V9" />
  </svg>
);
export const ICheck = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M4.5 10.5l3.5 3.5 7.5-8" />
  </svg>
);
export const IFlame = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M10 17.5c3 0 5-2 5-5 0-3.5-3-5-3.5-8.5C9 6 7.5 8 8 10.5 6.5 10 6 8.8 6 8c-1 1.2-1.5 2.7-1.5 4.5 0 3 2.5 5 5.5 5z" />
  </svg>
);
export const IClipboard = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <rect x="4" y="4" width="12" height="13.5" rx="1.2" />
    <path d="M7.5 4V2.8h5V4" />
    <path d="M7 9h6M7 12h6M7 15h3.5" />
  </svg>
);
export const ISearch = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <circle cx="9" cy="9" r="5" />
    <path d="M13 13l4 4" />
  </svg>
);
export const IBall = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <circle cx="10" cy="10" r="7" />
    <path d="M3 10h14M10 3v14" />
    <path d="M5 5c2.5 2.5 2.5 7.5 0 10M15 5c-2.5 2.5-2.5 7.5 0 10" />
  </svg>
);
export const IShield = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M10 2.8l6 2.4v4.6c0 3.8-2.6 6.4-6 7.4-3.4-1-6-3.6-6-7.4V5.2z" />
  </svg>
);
export const ILayers = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M10 3l7 3.8-7 3.8-7-3.8z" />
    <path d="M3 10.2l7 3.8 7-3.8M3 13.6l7 3.8 7-3.8" />
  </svg>
);
export const IGlobe = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <circle cx="10" cy="10" r="7" />
    <path d="M3 10h14M10 3c2.2 2 3 4.5 3 7s-.8 5-3 7c-2.2-2-3-4.5-3-7s.8-5 3-7z" />
  </svg>
);

export const IChat = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M4 4.5h12a1.5 1.5 0 0 1 1.5 1.5v6.5A1.5 1.5 0 0 1 16 14H9l-4 3v-3H4a1.5 1.5 0 0 1-1.5-1.5V6A1.5 1.5 0 0 1 4 4.5z" />
    <path d="M6.5 8.5h7M6.5 11h4.5" />
  </svg>
);
