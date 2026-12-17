import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { hasSeenGuide, markGuideSeen, readSettings } from '../store/settings';
import { jobTexts } from './text.ko';

describe('노가다 시작 전 안내(M2-15)', () => {
  const data = getGameData();

  it('데이터의 모든 노가다에 안내 문구(목표·핵심·팁·조작)가 있다 — 새 노가다를 넣으면 문구도 넣어야 한다', () => {
    const jobIds = Object.keys(data.jobById);
    expect(jobIds.length).toBeGreaterThan(0);
    for (const id of jobIds) {
      const job = jobTexts[id];
      expect(job, `${id}의 안내 문구가 text.ko.ts jobTexts에 없습니다`).toBeDefined();
      expect(job!.title.length).toBeGreaterThan(0);
      expect(job!.guide.goal.length).toBeGreaterThan(0);
      expect(job!.guide.points.length).toBeGreaterThanOrEqual(2);
      expect(job!.guide.points.length).toBeLessThanOrEqual(4);
      expect(job!.guide.tip.length).toBeGreaterThan(0);
      expect(job!.helpPointer.length).toBeGreaterThan(0);
      expect(job!.helpTouch.length).toBeGreaterThan(0);
      expect(job!.steps.length).toBeGreaterThan(0);
    }
  });

  it('안내 문구가 데이터에 없는 노가다를 가리키지 않는다', () => {
    for (const id of Object.keys(jobTexts)) expect(data.jobById[id], id).toBeDefined();
  });

  it('본 안내는 기기 설정에 남고, 이상한 값은 버린다', () => {
    const map = new Map<string, string>();
    const store = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, v),
      removeItem: (k: string) => void map.delete(k),
    };
    expect(hasSeenGuide(store, 'job.fishing')).toBe(false);
    markGuideSeen(store, 'job.fishing');
    markGuideSeen(store, 'job.fishing');
    expect(hasSeenGuide(store, 'job.fishing')).toBe(true);
    expect(hasSeenGuide(store, 'job.carry')).toBe(false);
    expect(readSettings(store).seenGuides).toEqual(['job.fishing']);
    map.set('nogada-game/settings', JSON.stringify({ seenGuides: [1, 'x'] }));
    expect(readSettings(store).seenGuides).toBeUndefined();
  });
});
