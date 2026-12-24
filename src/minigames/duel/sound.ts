/** 싸움에서 일어난 일 → 소리(M9-03) */
import { cue, type Cue } from '../../audio/cue';
import type { DuelEvent } from '../../core/duel';

const HEARD: Partial<Record<DuelEvent['type'], Cue>> = {
  blocked: 'block',
  hurt: 'hurt',
  wall: 'thud',
  land: 'thud',
  drop: 'thud',
  interrupt: 'crack',
  crack: 'crack',
  orbBreak: 'crack',
  unmask: 'crack',
  chip: 'block',
  orbHit: 'block',
  eat: 'eat',
  dash: 'dash',
  throw: 'throw',
  blast: 'blast',
  after: 'blast',
  breath: 'blast',
  flood: 'blast',
  dusk: 'blast',
  crumble: 'blast',
  rage: 'roar',
  swallow: 'roar',
  zap: 'zap',
  shock: 'zap',
  arc: 'zap',
  ward: 'magic',
  fend: 'block',
  flurry: 'swing',
  swat: 'block',
  quake: 'blast',
  parry: 'bell',
  revive: 'great',
  rise: 'magic',
  flow: 'magic',
  fang: 'magic',
  trick: 'magic',
  lit: 'magic',
  dawn: 'good',
  vital: 'good',
  trapped: 'snap',
  snuff: 'sizzle',
  snap: 'snap',
  free: 'snap',
};

export function duelCue(e: DuelEvent, bow: boolean): Cue | null {
  if (e.type === 'swing') return bow ? 'bow' : 'swing';
  if (e.type === 'hit') return e.burn ? 'sizzle' : e.heavy || e.open ? 'heavy' : 'hit';
  return HEARD[e.type] ?? null;
}

export function hearDuel(e: DuelEvent, bow: boolean): void {
  const name = duelCue(e, bow);
  if (name) cue(name);
}
