/**
 * Scouting for every player, derived from the same numbers the engine grades with,
 * so what the user reads before deciding is exactly what decides the grade.
 */
import { shotPct } from './evaluate';
import type { Bi, PlayerDef, Scouting } from './types';

const b = (en: string, fr: string): Bi => ({ en, fr });
const pc = (p: number) => `${Math.round(p * 100)}%`;
const rating = (n: number) => `${n}`;

export function autoScouting(p: PlayerDef): Scouting {
  if (p.scouting) return p.scouting;
  const m = p.model ?? {};
  if (p.team === 'O') {
    const rows = [
      { label: b('Catch-and-shoot three', 'Tir à 3 pts en catch-and-shoot'), values: [pc(shotPct(p, 'three'))] },
      { label: b('Pull-up three', 'Tir à 3 pts après dribble'), values: [pc(shotPct(p, 'pullup3'))] },
      { label: b('Finishing at the rim', 'Finition au cercle'), values: [pc(shotPct(p, 'rim'))] },
      { label: b('Mid-range pull-up', 'Tir à mi-distance après dribble'), values: [pc(shotPct(p, 'pullup2'))] },
    ];
    if (m.drive?.left || m.drive?.right)
      rows.push({ label: b('Drive FG% left / right', 'Réussite en pénétration gauche / droite'), values: [`${pc(m.drive?.left?.fg ?? 0)} / ${pc(m.drive?.right?.fg ?? 0)}`] });
    if (m.postPPP) rows.push({ label: b('Points per post-up', 'Points par poste bas'), values: [m.postPPP.toFixed(2)] });
    rows.push({ label: b('Ball handling', 'Dribble'), values: [rating(p.attrs.handle)] });
    rows.push({ label: b('Passing', 'Passe'), values: [rating(p.attrs.passing)] });
    return { title: b('Scouting', 'Scouting'), columns: [b('Value', 'Valeur')], rows };
  }
  const rows = [
    { label: b('Perimeter defense', 'Défense extérieure'), values: [rating(p.attrs.perimeterD)] },
    { label: b('Rim protection', 'Protection du cercle'), values: [rating(p.attrs.rimProtect)] },
    { label: b('Lateral speed', 'Vitesse latérale'), values: [rating(p.attrs.speed)] },
  ];
  if (m.stopDrive) rows.unshift({ label: b('Drives stopped left / right', 'Pénétrations stoppées gauche / droite'), values: [`${pc(m.stopDrive.left ?? 0)} / ${pc(m.stopDrive.right ?? 0)}`] });
  return { title: b('Scouting', 'Scouting'), columns: [b('Value', 'Valeur')], rows };
}

/** One-line headline used in compact chips: the number that matters most for this player. */
export function headline(p: PlayerDef): Bi {
  if (p.team === 'O') {
    const three = shotPct(p, 'three');
    const rim = shotPct(p, 'rim');
    if (p.model?.postPPP && p.model.postPPP >= 1) return b(`${p.model.postPPP.toFixed(2)} pts per post-up`, `${p.model.postPPP.toFixed(2)} pt par poste bas`);
    if (three >= 0.36) return b(`${pc(three)} from three`, `${pc(three)} à 3 points`);
    if (three < 0.3) return b(`${pc(three)} from three · ${pc(rim)} at the rim`, `${pc(three)} à 3 pts · ${pc(rim)} au cercle`);
    return b(`${pc(three)} from three`, `${pc(three)} à 3 points`);
  }
  if (p.attrs.rimProtect >= 75) return b(`Rim protection ${p.attrs.rimProtect}`, `Protection du cercle ${p.attrs.rimProtect}`);
  if (p.model?.stopDrive) return b(`Stops ${pc(p.model.stopDrive.left ?? 0)} left · ${pc(p.model.stopDrive.right ?? 0)} right`, `Stoppe ${pc(p.model.stopDrive.left ?? 0)} à g. · ${pc(p.model.stopDrive.right ?? 0)} à d.`);
  return b(`Perimeter D ${p.attrs.perimeterD}`, `Défense ext. ${p.attrs.perimeterD}`);
}
