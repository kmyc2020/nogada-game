/** M2-08: 의뢰 게시판 — 생성 규칙, 맡기·납품·포기, 기한, 평판 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { questBoard, openOffers, deliverableQty, type QuestOffer } from './quests';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const q = data.quests;

const fresh = (seed = 'quest', grade = 'grade.g1'): GameState => {
  const s = createInitialState(data, { seed, now: 0 });
  s.player.gradeId = grade;
  return s;
};
const give = (s: GameState, itemId: string, qty: number, age = 0) =>
  s.inventory.push({ itemId, qty, age, quality: 0 });
const sleep = (s: GameState) => reduce(s, { type: 'day/sleep' }, data).state;
const accept = (s: GameState, offer: QuestOffer) =>
  reduce(s, { type: 'quest/accept', key: offer.key }, data);

describe('게시판 생성', () => {
  it('같은 시드·날짜면 같은 게시판, 날이 바뀌면 새 게시판', () => {
    const a = fresh('board');
    expect(questBoard(a, data)).toEqual(questBoard(fresh('board'), data));
    const next = sleep(a);
    expect(questBoard(next, data).map((o) => o.key)).not.toEqual(
      questBoard(a, data).map((o) => o.key),
    );
  });

  it('하루 의뢰 수는 perDay 범위, 같은 틀은 겹치지 않고, 해금된 틀만 나온다', () => {
    const counts = new Set<number>();
    for (let i = 0; i < 200; i++) {
      const s = fresh(`b${i}`);
      const board = questBoard(s, data);
      counts.add(board.length);
      expect(board.length).toBeGreaterThanOrEqual(q.perDay[0]);
      expect(board.length).toBeLessThanOrEqual(q.perDay[1]);
      expect(new Set(board.map((o) => o.templateId)).size).toBe(board.length);
      for (const offer of board) {
        const tpl = data.questTemplateById[offer.templateId]!;
        expect(tpl.unlock).toEqual({ grade: 'grade.g1' });
        expect(offer.qty).toBeGreaterThanOrEqual(tpl.qty[0]);
        expect(offer.qty).toBeLessThanOrEqual(tpl.qty[1]);
        expect(offer.days).toBeGreaterThanOrEqual(tpl.days[0]);
        expect(offer.days).toBeLessThanOrEqual(tpl.days[1]);
        expect(offer.reward % q.rewardRound).toBe(0);
      }
    }
    expect(counts.size).toBe(q.perDay[1] - q.perDay[0] + 1);
  });

  it('보수는 기준가보다 높다(배율 구간 안)', () => {
    for (let i = 0; i < 100; i++) {
      for (const offer of questBoard(fresh(`r${i}`), data)) {
        const tpl = data.questTemplateById[offer.templateId]!;
        const base = offer.qty * data.itemById[offer.itemId]!.basePrice;
        expect(offer.reward).toBeGreaterThanOrEqual(base * tpl.rewardMul[0] - q.rewardRound);
        expect(offer.reward).toBeLessThanOrEqual(base * tpl.rewardMul[1] + q.rewardRound);
      }
    }
  });

  it('좌판상이 되면 좌판상 의뢰 틀도 나오고, 같은 틀의 의뢰 내용은 등급과 무관하게 같다', () => {
    let g2Seen = false;
    for (let i = 0; i < 100; i++) {
      const g1 = questBoard(fresh(`g${i}`), data);
      const g2 = questBoard(fresh(`g${i}`, 'grade.g2'), data);
      if (
        g2.some((o) =>
          JSON.stringify(data.questTemplateById[o.templateId]!.unlock).includes('grade.g2'),
        )
      )
        g2Seen = true;
      for (const offer of g2) {
        const same = g1.find((o) => o.templateId === offer.templateId);
        if (same) expect(same).toEqual(offer);
      }
    }
    expect(g2Seen).toBe(true);
  });

  it('가게 주인이 되면 공방·밭 물건 의뢰 틀이 더해진다', () => {
    const g3Ids = new Set(
      q.templates
        .filter((tpl) => !tpl.named && 'grade' in tpl.unlock && tpl.unlock.grade === 'grade.g3')
        .map((tpl) => tpl.id),
    );
    expect(g3Ids.size).toBeGreaterThan(0);
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      for (const offer of questBoard(fresh(`h${i}`, 'grade.g2'), data))
        expect(g3Ids.has(offer.templateId)).toBe(false);
      for (const offer of questBoard(fresh(`h${i}`, 'grade.g3'), data))
        if (g3Ids.has(offer.templateId)) seen.add(offer.templateId);
    }
    expect(seen).toEqual(g3Ids);
  });
});

describe('맡기·납품·포기', () => {
  it('맡으면 내용이 적히고 게시판에서 빠지며, 같은 의뢰를 두 번 맡을 수 없다', () => {
    const s = fresh();
    const [offer] = questBoard(s, data);
    const r = accept(s, offer!);
    expect(r.events[0]).toMatchObject({ type: 'quest/accepted', questId: 1, dueDay: offer!.days });
    expect(r.state.quests.active[0]).toMatchObject({
      id: 1,
      itemId: offer!.itemId,
      qty: offer!.qty,
      reward: offer!.reward,
      acceptedDay: 1,
      dueDay: offer!.days,
    });
    expect(openOffers(r.state, data).map((o) => o.key)).not.toContain(offer!.key);
    expect(accept(r.state, offer!).events[0]).toMatchObject({ reason: 'quest-taken' });
    expect(reduce(s, { type: 'quest/accept', key: '1:quest.nope' }, data).events[0]).toMatchObject({
      reason: 'unknown-quest',
    });
  });

  it('동시에 맡을 수 있는 의뢰 수를 넘지 못한다', () => {
    const s = structuredClone(fresh());
    const [offer] = questBoard(s, data);
    for (let i = 0; i < q.maxActive; i++) {
      s.quests.active.push({
        id: 100 + i,
        templateId: 'quest.goby',
        clientId: 'client.inn',
        itemId: 'fish.goby',
        qty: 1,
        reward: 10,
        acceptedDay: 1,
        dueDay: 3,
        minTier: 0,
      });
    }
    expect(accept(s, offer!).events[0]).toMatchObject({ reason: 'quest-limit' });
    s.quests.active.pop();
    expect(accept(s, offer!).events[0]!.type).toBe('quest/accepted');
  });

  it('납품하면 오래된 재고부터 빠지고, 보수는 현금·오늘 번 돈·통계로, 평판이 오른다', () => {
    const s = fresh();
    const [offer] = questBoard(s, data);
    const accepted = accept(s, offer!).state;
    expect(reduce(accepted, { type: 'quest/deliver', questId: 1 }, data).events[0]).toMatchObject({
      reason: 'not-enough-items',
    });
    let t = structuredClone(accepted);
    give(t, offer!.itemId, offer!.qty, 0);
    give(t, offer!.itemId, 1, 2);
    const money = t.player.money;
    const r = reduce(t, { type: 'quest/deliver', questId: 1 }, data);
    expect(r.events[0]).toMatchObject({
      type: 'quest/delivered',
      reward: offer!.reward,
      reputation: q.reputation.complete,
    });
    t = r.state;
    expect(t.player.money).toBe(money + offer!.reward);
    expect(t.today.earned).toBe(offer!.reward);
    expect(t.stats['income.quests']).toBe(offer!.reward);
    expect(t.stats['quests.completed']).toBe(1);
    expect(t.quests.active).toHaveLength(0);
    // 나이 2인 1개가 먼저 빠지고, 새것 1개가 남는다
    expect(t.inventory).toEqual([{ itemId: offer!.itemId, qty: 1, age: 0, quality: 0 }]);
  });

  it('장비 재료를 덤으로 주는 의뢰는 납품하면 그 물건도 받는다(M5-07)', () => {
    const s = fresh('gift', 'grade.g4');
    s.quests.active = [
      {
        id: 1,
        templateId: 'quest.steel',
        clientId: 'client.smithy',
        itemId: 'ware.steel',
        qty: 3,
        reward: 500,
        acceptedDay: 1,
        dueDay: 5,
        minTier: 0,
      },
    ];
    give(s, 'ware.steel', 3);
    const r = reduce(s, { type: 'quest/deliver', questId: 1 }, data);
    expect(r.events[0]).toMatchObject({ gift: { item: 'loot.tusk', qty: 1 } });
    expect(r.state.inventory).toEqual([{ itemId: 'loot.tusk', qty: 1, age: 0, quality: 0 }]);
  });
  it('상한 물건은 납품에 쓰지 않는다', () => {
    const s = fresh('spoil');
    const offer = questBoard(s, data).find((o) => data.itemById[o.itemId]!.perish);
    if (!offer) return;
    const t = structuredClone(accept(s, offer).state);
    const spoiledAge =
      data.market.freshness[data.itemById[offer.itemId]!.perish!]!.multipliers.length;
    give(t, offer.itemId, offer.qty, spoiledAge);
    expect(deliverableQty(t, data, offer.itemId)).toBe(0);
    expect(reduce(t, { type: 'quest/deliver', questId: 1 }, data).events[0]).toMatchObject({
      reason: 'not-enough-items',
    });
  });

  it('포기하면 평판이 내려가고(벌금 없음), 실패로 센다', () => {
    const s = fresh();
    const [offer] = questBoard(s, data);
    const t = accept(s, offer!).state;
    const r = reduce(t, { type: 'quest/abandon', questId: 1 }, data);
    expect(r.events[0]).toMatchObject({ type: 'quest/abandoned', reputation: q.reputation.fail });
    expect(r.state.player.money).toBe(t.player.money);
    expect(r.state.quests.active).toHaveLength(0);
    expect(r.state.stats['quests.failed']).toBe(1);
  });
});

describe('기한', () => {
  it('기한 날 정산까지는 납품할 수 있고, 그 정산에서 실패로 처리된다', () => {
    const s = fresh('due');
    const offer = questBoard(s, data).reduce((a, b) => (b.days > a.days ? b : a));
    let t = accept(s, offer).state;
    for (let d = 1; d < offer.days; d++) t = sleep(t);
    expect(t.clock.day).toBe(offer.days);
    expect(t.quests.active).toHaveLength(1);
    const settled = reduce(t, { type: 'day/sleep' }, data);
    t = settled.state;
    expect(t.quests.active).toHaveLength(0);
    expect(t.player.reputation).toBe(q.reputation.fail);
    expect(t.lastReport!.questsFailed).toEqual([
      { templateId: offer.templateId, itemId: offer.itemId, qty: offer.qty },
    ]);
  });

  it('맡은 기록은 정산 때 비워진다(다음 날 게시판은 새로)', () => {
    const s = fresh();
    const t = accept(s, questBoard(s, data)[0]!).state;
    expect(t.quests.taken).toHaveLength(1);
    expect(sleep(t).quests.taken).toEqual([]);
  });

  it('평판은 범위 안으로 잘린다', () => {
    const s = fresh();
    s.player.reputation = data.reputation.min;
    const [offer] = questBoard(s, data);
    const t = accept(s, offer!).state;
    expect(reduce(t, { type: 'quest/abandon', questId: 1 }, data).state.player.reputation).toBe(
      data.reputation.min,
    );
  });
});
