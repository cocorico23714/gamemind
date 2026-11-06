/** @type {import('tailwindcss').Config} */
const v = (n) => `rgb(var(--${n}) / <alpha-value>)`;
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      // Phones held sideways: short and wide. The read screen goes side by side.
      screens: { land: { raw: '(orientation: landscape) and (max-height: 540px)' } },
      colors: {
        board: v('board'), panel: v('panel'), ink: v('ink'), mute: v('mute'), line: v('line'),
        off: v('off'), def: v('def'), clock: v('clock'),
        excellent: v('g-excellent'), good: v('g-good'), acceptable: v('g-acceptable'), risky: v('g-risky'), poor: v('g-poor'),
      },
      fontFamily: {
        display: ['"Barlow Condensed"', '"Arial Narrow"', 'sans-serif'],
        sans: ['Barlow', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        // Labels and figures: semi-condensed with tabular numbers, not a code font.
        mono: ['"Barlow Semi Condensed"', 'Barlow', 'system-ui', 'sans-serif'],
      },
      borderRadius: { DEFAULT: '6px', sm: '4px', md: '8px' },
    },
  },
  plugins: [],
};
