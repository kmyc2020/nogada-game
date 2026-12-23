import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { NO_HAPPENING } from '../core/happenings';
import { addPet } from '../core/pets';
import { createInitialState } from '../core/state';
import { createHappening, HAPPENING_GOAL } from './happening';
import { todaysGoal, worldView } from './view';
import { buildWalkMap, canStand, findPath, nearestFree, slide, type Point } from './walk';

const data = getGameData();
const { radius } = data.maps.walk;

function setup(id: string, region = 'region.mulbitnaru', pet: string | null = null) {
  const s = structuredClone(createInitialState(data, { seed: 'w', now: 0 }));
  s.clock.day = 9;
  s.player.regionId = region;
  s.happening = { ...NO_HAPPENING, id };
  if (pet) addPet(s, data, pet);
  const map = buildWalkMap(data.mapByRegion[region]!, radius);
  const did: number[] = [];
  const throws: { to: Point; land(): void }[] = [];
  let traded = 0;
  const scene = createHappening({
    map: () => map,
    onDo: (part) => did.push(part),
    onTrade: () => (traded += 1),
    burst: () => {},
    throwAt: (to, land) => throws.push({ to, land }),
  });
  const view = worldView(s, data).happening;
  scene.setView(view);
  return { s, map, scene, view, did, throws, traded: () => traded };
}

describe('마을에 놓인 오늘의 일 (M8-01)', () => {
  it('모든 지역에서 걸어서 닿을 수 있다', () => {
    for (const def of data.happenings.kinds)
      for (const region of Object.keys(def.spots)) {
        const { scene, map, view, s } = setup(def.id, region);
        expect(view, def.id).not.toBeNull();
        const goal = todaysGoal(s, data);
        if (goal?.placeId !== HAPPENING_GOAL) continue; // 노가다를 바꾸는 일은 문 앞으로 간다
        const at = scene.stand(0)!;
        const [x, y] = map.def.spawn;
        const path = findPath(map, { x, y }, at);
        expect(path, `${def.id} ${region}`).not.toBeNull();
        const end = path!.at(-1)!;
        expect(canStand(map.def, end.x, end.y, radius)).toBe(true);
        if (def.play.kind !== 'calf') expect(scene.reach(end, 0), def.id).not.toBeNull();
        if (def.play.kind === 'mushroom')
          for (let i = 0; i < def.play.patch; i++) expect(nearestFree(map, at)).not.toBeNull();
      }
  });

  it('버섯은 가까운 것부터 하나씩, 같은 것은 두 번 알리지 않는다', () => {
    const { scene, did } = setup('happening.mushroom');
    const at = scene.stand(0)!;
    for (const dx of [-40, 4, 44, -40]) {
      const me = { x: at.x + dx, y: at.y + 8 };
      scene.use(me, 0);
    }
    expect(did).toEqual([0, 1, 2]);
    scene.retry(1);
    scene.use({ x: at.x + 4, y: at.y + 20 }, 0);
    expect(did).toEqual([0, 1, 2, 1]);
  });

  it('궤짝은 세 번 두드려야 열린다(막대로 쳐도 된다)', () => {
    const { scene, did } = setup('happening.crate');
    const at = scene.stand(0)!;
    scene.struck((p) => Math.hypot(p.x - at.x, p.y - at.y) < 40, 0);
    scene.use(at, 0);
    expect(did).toEqual([]);
    scene.use(at, 0);
    expect(did).toEqual([0]);
  });

  it('떠돌이 장수에게 말을 걸면 거래 창을 연다', () => {
    const { scene, traded } = setup('happening.peddler');
    expect(scene.use(scene.stand(0)!, 0)).toBe(true);
    expect(traded()).toBe(1);
  });

  it('까치는 딴 데 볼 때 던져야 맞고, 이쪽을 볼 때 던지면 옆 지붕으로 날아간다', () => {
    const { scene, did, throws } = setup('happening.magpie');
    const me = scene.stand(0)!;
    scene.update(me, 0.016, 1); // 첫 갱신에서 두리번거리기 시작한다
    expect(scene.inspect(1)!.watch).toBe(true);
    const before = scene.where(1)!;
    expect(scene.aim(me, 1)).toBe(true);
    throws[0]!.land();
    expect(did).toEqual([]);
    const after = scene.where(2000)!;
    expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeGreaterThan(30);
    const under = scene.stand(2000)!;
    expect(scene.inspect(2000)!.watch).toBe(false);
    expect(scene.aim(under, 2000)).toBe(true);
    throws[1]!.land();
    expect(did).toEqual([0]);
  });

  it('까치 동료와 함께 가면 저절로 되찾는다', () => {
    const { scene, did, view } = setup('happening.magpie', undefined, 'pet.magpie');
    expect(view!.helper).toBe(true);
    scene.update(scene.stand(0)!, 0.016, 100);
    expect(did).toEqual([0]);
  });

  it('까치가 둘째로 따라와도 돕는다(M8-08e)', () => {
    const { s } = setup('happening.magpie', undefined, 'pet.magpie');
    const puppy = addPet(s, data, 'pet.puppy');
    s.pets.with = [puppy.no, ...s.pets.with.filter((no) => no !== puppy.no)];
    expect(worldView(s, data).happening!.helper).toBe(true);
  });

  it('송아지는 뒤에서 따라가며 몰면 울타리까지 간다', () => {
    const { scene, did, view, map } = setup('happening.calf');
    const pen = view!.pen!;
    let me: Point = { x: 890, y: 575 };
    let now = 0;
    const speed = data.maps.walk.speed;
    // 송아지에서 울타리 반대쪽으로 60만큼 떨어진 곳을 향해 걷는다
    for (let t = 0; t < 90 && did.length === 0; t += 1 / 60) {
      now += 1000 / 60;
      const calf = scene.where(now)!;
      const route = findPath(map, calf, pen) ?? [pen];
      const to = route.find((p) => Math.hypot(p.x - calf.x, p.y - calf.y) > 14) ?? pen;
      const d = Math.hypot(to.x - calf.x, to.y - calf.y) || 1;
      const goal = {
        x: calf.x - ((to.x - calf.x) / d) * 55,
        y: calf.y - ((to.y - calf.y) / d) * 55,
      };
      const g = Math.hypot(goal.x - me.x, goal.y - me.y) || 1;
      const step = Math.min(g, speed / 60);
      me = slide(map, me, ((goal.x - me.x) / g) * step, ((goal.y - me.y) / g) * step);
      scene.update(me, 1 / 60, now);
    }
    expect(did).toEqual([0]);
    expect(now).toBeLessThan(45_000);
  });
});
