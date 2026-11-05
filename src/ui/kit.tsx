import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { LEVELS, type Grade, type Level } from '@/engine/types';
import { LEVEL_NAMES } from '@/engine/difficulty';
import { useT } from '@/i18n';

/* Buttons: one primary per view. Ink on board; the court colours are reserved for teams. */
type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'onDark';
const BTN: Record<BtnVariant, string> = {
  primary: 'bg-ink text-board hover:bg-ink/90 active:bg-ink/80',
  secondary: 'border border-line bg-panel text-ink hover:border-ink/40 active:bg-board',
  ghost: 'text-ink hover:bg-ink/5 active:bg-ink/10',
  onDark: 'border border-white/15 bg-white/5 text-white hover:bg-white/10 active:bg-white/15',
};

export function Button({ variant = 'primary', size = 'md', className = '', children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: 'sm' | 'md' | 'lg' }) {
  const sz = size === 'sm' ? 'h-8 px-3 text-[13px]' : size === 'lg' ? 'h-12 px-5 text-[15px]' : 'h-10 px-4 text-sm';
  return (
    <button
      {...rest}
      className={`inline-flex select-none items-center justify-center gap-2 rounded font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${sz} ${BTN[variant]} ${className}`}
    >
      {children}
    </button>
  );
}

export function IconButton({ label, children, className = '', dark, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; dark?: boolean }) {
  return (
    <button
      aria-label={label}
      title={label}
      {...rest}
      className={`inline-flex h-10 w-10 items-center justify-center rounded transition-colors ${dark ? 'text-white/85 hover:bg-white/10 active:bg-white/15' : 'text-ink hover:bg-ink/5'} ${className}`}
    >
      {children}
    </button>
  );
}

export function Segmented<T extends string>({ value, options, onChange, dark, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; dark?: boolean; label?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className={`inline-flex rounded p-0.5 ${dark ? 'bg-white/10' : 'bg-ink/5'}`}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={`h-8 rounded-sm px-3 text-[13px] font-semibold transition-colors ${on ? (dark ? 'bg-white text-black' : 'bg-panel text-ink shadow-[0_1px_0_rgb(var(--line))]') : dark ? 'text-white/70 hover:text-white' : 'text-mute hover:text-ink'}`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

const GRADE_CLASS: Record<Grade, string> = {
  excellent: 'bg-excellent/[0.12] text-excellent',
  good: 'bg-good/[0.12] text-good',
  acceptable: 'bg-acceptable/[0.14] text-acceptable',
  risky: 'bg-risky/[0.12] text-risky',
  poor: 'bg-poor/[0.12] text-poor',
};

export function GradePill({ grade, size = 'sm' }: { grade: Grade; size?: 'sm' | 'lg' }) {
  const { t } = useT();
  return (
    <span className={`inline-flex items-center rounded-sm font-mono font-semibold uppercase tracking-wider ${GRADE_CLASS[grade]} ${size === 'lg' ? 'px-2.5 py-1 text-[13px]' : 'px-1.5 py-0.5 text-[10.5px]'}`}>
      {t(`grade.${grade}`)}
    </span>
  );
}

/** Six steps, shown as a ladder: the filled steps are the level's sophistication. */
export function LevelPicker({ value, onChange, label, tone, compact }: { value: Level; onChange: (l: Level) => void; label: string; tone: 'off' | 'def'; compact?: boolean }) {
  const { tr } = useT();
  const idx = LEVELS.indexOf(value);
  const color = tone === 'off' ? 'bg-off' : 'bg-def';
  return (
    <div className="min-w-0">
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <span className="eyebrow">{label}</span>
        <span className={`text-[13px] font-semibold ${tone === 'off' ? 'text-off' : 'text-def'}`}>{tr(LEVEL_NAMES[value])}</span>
      </div>
      <div className="flex gap-1" role="radiogroup" aria-label={label}>
        {LEVELS.map((l, i) => (
          <button
            key={l}
            role="radio"
            aria-checked={l === value}
            aria-label={tr(LEVEL_NAMES[l])}
            title={tr(LEVEL_NAMES[l])}
            onClick={() => onChange(l)}
            className={`group relative flex-1 ${compact ? 'h-7' : 'h-9'} rounded-sm transition-colors ${i <= idx ? color : 'bg-ink/[0.08] hover:bg-ink/15'}`}
          >
            <span className={`absolute inset-x-0 bottom-0.5 text-center font-mono text-[9.5px] font-semibold ${i <= idx ? 'text-white/90' : 'text-mute'}`}>{i + 1}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function Bar({ value, tone = 'ink', className = '' }: { value: number; tone?: 'ink' | 'off' | 'def' | 'clock' | 'excellent'; className?: string }) {
  const c = { ink: 'bg-ink', off: 'bg-off', def: 'bg-def', clock: 'bg-clock', excellent: 'bg-excellent' }[tone];
  return (
    <div className={`h-1.5 w-full overflow-hidden rounded-full bg-ink/[0.08] ${className}`}>
      <div className={`h-full rounded-full ${c}`} style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
    </div>
  );
}

export function Section({ title, aside, children, className = '' }: { title: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`min-w-0 ${className}`}>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="eyebrow">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function Toggle({ checked, onChange, label, hint, id }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string; id: string }) {
  return (
    <label htmlFor={id} className="flex cursor-pointer items-start justify-between gap-4 py-2">
      <span className="min-w-0">
        <span className="block text-sm font-medium">{label}</span>
        {hint && <span className="block text-[13px] text-mute">{hint}</span>}
      </span>
      <span className="relative mt-0.5 inline-flex shrink-0">
        <input id={id} type="checkbox" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span className="h-6 w-10 rounded-full bg-ink/15 transition-colors peer-checked:bg-ink peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-def" />
        <span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-panel shadow transition-transform peer-checked:translate-x-4" />
      </span>
    </label>
  );
}

/** Stat displayed as a scoreboard digit group. */
export function Stat({ value, label, tone }: { value: ReactNode; label: string; tone?: 'clock' | 'off' | 'def' }) {
  const c = tone === 'clock' ? 'text-clock' : tone === 'off' ? 'text-off' : tone === 'def' ? 'text-def' : 'text-ink';
  return (
    <div className="min-w-0">
      <div className={`display num text-[34px] font-extrabold ${c}`}>{value}</div>
      <div className="eyebrow mt-1">{label}</div>
    </div>
  );
}
