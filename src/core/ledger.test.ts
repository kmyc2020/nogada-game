/** M8-06e: 전설 장부. 칸 수와 다 채웠을 때 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { fillLedger } from '../ui/try/fillLedger';
import { sendOff } from './essence';
import { ledger, ledgerFull, ledgerOpen, type LedgerId } from './ledger';
import { addPet } from './pets';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const fresh = (): GameState => structuredClone(createInitialState(data, { seed: 'led', now: 0 }));
const row = (s: GameState, id: LedgerId) => ledger(s, data).find((r) => r.id === id)!;

describe('전설 장부', () => {
  it('새로 시작하면 닫혀 있고, 최종 보스를 하나 이기면 펼친다', () => {
    const s = fresh();
    expect(ledgerOpen(s, data)).toBe(false);
    s.fields.doors['door.charcoal'] = 1;
    expect(ledgerOpen(s, data)).toBe(true);
    expect(row(s, 'final')).toMatchObject({ found: 1, total: 5 });
    expect(row(s, 'door')).toMatchObject({ found: 1, total: 28 });
  });

  it('전설 여섯, 초전설 다섯, 깨울 것 열하나, 이름난 분야 여섯을 센다', () => {
    const totals = Object.fromEntries(ledger(fresh(), data).map((r) => [r.id, r.total]));
    expect(totals).toMatchObject({ legend: 6, mythic: 5, awake: 11, fame: 6, dragon: 1, pet: 65 });
  });

  it('떠나보낸 펫의 속성도 칸으로 남는다', () => {
    const s = fresh();
    const { no } = addPet(s, data, 'pet.otter', { attr: 'light' });
    addPet(s, data, 'pet.otter', { attr: 'wind' });
    expect(row(s, 'pet').found).toBe(2);
    sendOff(s, data, [no], 'sell', null);
    expect(row(s, 'pet').found).toBe(2);
  });

  it('모든 줄을 채워야 다 찬 것이다', () => {
    const s = fresh();
    fillLedger(s, data, false);
    for (const r of ledger(s, data)) expect(r.found, r.id).toBeLessThan(r.total);
    const all = fresh();
    fillLedger(all, data, true);
    expect(ledger(all, data).filter((r) => r.left.length > 0)).toEqual([]);
    expect(ledgerFull(all, data)).toBe(true);
    // 숨은 곳 하나만 비어도 아직이다
    all.fields.secrets[data.fields.fields.flatMap((f) => f.secrets)[0]!.id] = 0;
    expect(ledgerFull(all, data)).toBe(false);
  });
});
