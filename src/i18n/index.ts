import type { Bi, Lang } from '@/engine/types';
import { useSettings } from '@/state/settings';
import { en, fr } from './strings';

const DICTS: Record<Lang, Record<string, string>> = { en, fr };

export function format(lang: Lang, key: string, vars?: Record<string, string | number>): string {
  let s = DICTS[lang][key] ?? DICTS.en[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

/** Translate vars that are themselves keys (shot types, sides). */
function localVars(lang: Lang, vars: Record<string, string | number>) {
  const out: Record<string, string | number> = { ...vars };
  if (typeof vars.shot === 'string') out.shot = format(lang, `shot.${vars.shot}`);
  if (typeof vars.side === 'string') out.side = format(lang, `side.${vars.side}`);
  return out;
}

export function useT() {
  const lang = useSettings((s) => s.lang);
  const t = (key: string, vars?: Record<string, string | number>) => format(lang, key, vars ? localVars(lang, vars) : undefined);
  const tr = (b: Bi | undefined) => (b ? b[lang] || b.en : '');
  return { t, tr, lang };
}
