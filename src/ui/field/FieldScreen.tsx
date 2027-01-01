/**
 * 필드 화면 (M8-08a): 마을 문을 나서면 마을 위에 숲이 펼쳐진다. 나들이는 상태에 있어 새로고침해도 이어진다.
 * 장면이 알리는 일을 규칙에 넘기고, 지도와 저물녘 창을 띄운다.
 */
import { rivalWins } from '../../core/rivals';
import { rivalOf } from '../../data/rivals';
import type { OpenDoor } from '../../minigames/field';
import { heroWear } from '../../core/outfit';
import { isGreat } from '../../core/rarity';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Action } from '../../core/actions';
import { seasonOf } from '../../core/calendar';
import type { GameEvent, NoteFound } from '../../core/events';
import { doorBoss, fieldNow, PACK_STAT, scrollsLeft } from '../../core/field';
import { fieldTripFor, type PlanDoor } from '../../core/fieldPlan';
import { healOf } from '../../core/field';
import { BOX } from '../../core/together';
import { trailRecord } from '../../core/explore';
import { petKit } from '../../core/petSkills';
import {
  callOf,
  soarOf,
  duelPet,
  petLook,
  petName,
  petOf,
  petsOf,
  pickTreats,
} from '../../core/pets';
import { pupSteps, wantedFoes } from '../../core/pupGrow';
import { growText } from '../growText';
import { wildText } from '../wildText';
import { lordPlan } from '../../core/wildPlan';
import type { BigLoad } from '../../core/wild';
import { anyHurt, cureOf, isAlong, isDown, needsCare } from '../../core/petHeal';
import { squadNow, squadOf } from '../../core/mates';
import type { DayReport, GameState } from '../../core/state';
import { minutesLeftOf } from '../../core/time';
import type { FieldDef, GameData } from '../../data';
import { fillFieldProps } from '../../data/fieldProps';
import type { ReportReply } from '../../minigames/engine/types';
import type { FieldPlan, PetCareLook, RoadReply } from '../../minigames/field';
import { isDusk, roadBlocks, roadFoe, roadNow } from '../../core/road';
import { secretKey } from '../../core/secrets';
import { wayHere } from '../../core/ways';
import { isSealed } from '../../core/hunts';
import { useGame, useGameContext } from '../../store/useGame';
import { ScenePlayer } from '../chunks';
import type { FoeCard, WayDef } from '../../data/schema';
import { Dialog } from '../components/Dialog';
import { lateText } from '../lateText';
import { fieldText } from '../fieldText';
import { packText } from '../packText';
import { text } from '../text.ko';
import {
  eggText,
  joinedText,
  leftText,
  legendLines,
  lotGrade,
  petOddsText,
  raisedText,
} from '../village/kit';
import { meetInfo } from '../village/meet';
import { PinNote } from '../village/PinNote';
import { BossTips } from './BossTips';
import { HuntReady } from './HuntReady';
import { WayDialog, WayRun } from './WayRun';
import { wayText } from '../wayText';
import { NoteWindow } from '../windows/note';
import { FieldMapDialog, secretKeyEmoji } from './FieldMap';
import { RoadDialog, roadToast } from './RoadDialog';
import { wandererNow } from '../../core/wanderers';
import { WandererDialog } from './WandererDialog';
import { AbyssBag, AbyssGate, AbyssPick, TrialNext } from './AbyssDialog';
import { abyssCombat, abyssOf, boonOffer, wearsRobe } from '../../core/abyss';
import { hordeFloor } from '../../core/abyssHorde';
import { maskText } from '../maskText';
import { withHow, withOnce } from '../howText';
import { seedToString } from '../../core/rng';
import type { HordePlan } from '../../minigames/horde';
import { hordeText } from '../hordeText';
import { setWear } from '../../gfx/figure';
import { windowText } from '../windowText';
import { townText } from '../townText';

const t = fieldText;
const deep = windowText.abyss;
const TOAST_MS = 3200;
/** 끝없는 굴에서 올라왔다는 표시(필드 ID 자리에 쓴다) */
const FROM_HOLE = 'abyss';

/** 갈 수 있는 곳의 이름(필드이거나 마을) */
export const spotName = (data: GameData, id: string): string =>
  data.fieldById[id]?.name ?? data.regionById[id]?.name ?? id;

/** 들어서는 자리: 온 쪽의 길목. 야영한 다음 날은 모닥불 앞 */
function startAt(data: GameData, field: FieldDef, from: string | null): [number, number] {
  if (from === FROM_HOLE) return [data.abyss.hole[0], data.abyss.hole[1] + 62];
  // 노가다 자리에서 한 판 하고 나면 그 자리에서 이어 간다
  if (from === field.work?.id) return [...field.work!.at];
  const way = data.ways.list.find((w) => w.id === from);
  if (way) return [...way.at];
  if (from === field.id) return [field.fire[0], field.fire[1] + 54];
  const door = field.doors.find((d) => d.id === from);
  if (door) return [door.at[0], door.at[1] + 70];
  const exit = field.exits.find((e) => e.to === from);
  if (!exit) return [...field.spawn];
  const inside = (v: number, max: number) => Math.max(62, Math.min(max - 62, v));
  return [inside(exit.at[0], field.width), inside(exit.at[1], field.height)];
}

function roadPlan(state: GameState, data: GameData, field: FieldDef): FieldPlan['road'] {
  const id = roadNow(state, data);
  if (!id || !field.road) return null;
  return { id, at: field.road.at, must: roadBlocks(id), foe: roadFoe(state, data) };
}

/** 이 숲에 머무는 떠돌이 고수(M9-20c) */
function masterPlan(state: GameState, data: GameData, field: FieldDef) {
  const here = state.fields.out?.abyss ? null : wandererNow(state, data);
  if (here?.field !== field.id) return {};
  return { wanderer: { look: here.who.look, arm: here.who.arm, at: here.at } };
}

/** 강아지가 자라는 데 필요한 적을 함께 이겼다(M9-75) */
function deedText(
  state: GameState,
  data: GameData,
  e: Extract<GameEvent, { type: 'pet/deed' }>,
): string {
  const pet = petOf(state, data, e.no)!;
  return growText.real.deed(
    petName(pet),
    data.enemyById[e.foe]!.name,
    pupSteps(data, pet).some((s) => s.open && s.foe === e.foe),
  );
}

/** 다친 펫의 모습(M9-73) */
function careLook(state: GameState, data: GameData): PetCareLook {
  const along = petsOf(state, data).filter((p) => isAlong(state, p));
  const next = needsCare(state, data);
  return {
    down: along.filter((p) => isDown(p.own)).map((p) => p.def.id),
    hurt: anyHurt(state, data),
    wants: wantedFoes(state),
    next: next && {
      no: next.own.no,
      name: petName(next),
      emoji: next.def.emoji,
      cure: data.itemById[cureOf(next)]!.emoji,
      up: isDown(next.own),
    },
  };
}

function makePlan(state: GameState, data: GameData, from: string | null): FieldPlan | null {
  const trip = fieldTripFor(state, data);
  if (!trip) return null;
  const { field, petId } = trip;
  const out = state.fields.out!;
  const items = Object.fromEntries(
    data.items.map((i) => [i.id, { emoji: i.emoji, name: i.name }] as const),
  );
  const glows: Record<string, string> = {};
  const hidden = trip.secrets.flatMap((s) =>
    s.loot.map((l) => ({ itemId: l.itemId, rare: undefined })),
  );
  for (const { itemId, rare } of [...trip.nodes, ...hidden])
    for (const id of [itemId, rare]) {
      const grade = id && lotGrade(data, { itemId: id });
      if (id && grade) glows[id] = grade.color;
    }
  return {
    trip,
    params: data.fields.params,
    combat: abyssCombat(state, data),
    start: out.abyss ? [...field.spawn] : startAt(data, field, from),
    // 높은 산은 늘 겨울 빛깔이다
    season: field.high ? 'season.winter' : seasonOf(data, state.clock.day).id,
    minutesLeft: minutesLeftOf(state, data),
    foods: trip.belt.map((itemId) => ({
      itemId,
      emoji: foodPic(data, itemId),
      heal: Math.round(healOf(state, data, itemId)),
    })),
    items,
    glows,
    meet: petId
      ? meetInfo(state, data, petId, pickTreats(state, data, [petId], trip.belt)[petId] ?? null)
      : null,
    signs: field.exits.map((e) => spotName(data, e.to)),
    work: field.work
      ? {
          kind: field.work.job === data.jobs.fishing.id ? 'water' : 'vein',
          at: field.work.at,
          look: field.work.look ?? field.work.at,
          name: field.work.name,
        }
      : null,
    way: wayHere(state, data),
    keys: Object.fromEntries(field.secrets.map((s) => [s.id, secretKeyEmoji(data, s)])),
    bag: out.haul.reduce(
      (all, l) => ({ ...all, [l.itemId]: (all[l.itemId] ?? 0) + l.qty }),
      out.bag,
    ),
    name: `${field.emoji} ${field.name}`,
    // 처음 나선 그 자리에서만. 다시 열거나 야영한 뒤에는 되풀이하지 않는다
    hint:
      !out.abyss &&
      trailRecord(state, field.site).trips === 0 &&
      out.minutes <= data.fields.params.crossMin &&
      out.fights === 0 &&
      Object.keys(out.bag).length === 0,
    fade: minutesLeftOf(state, data) >= data.fields.params.crossMin,
    road: roadPlan(state, data, field),
    lord: lordPlan(state, data, field),
    tail: squadOf(state, data)
      .filter((p) => !p.def.soar && state.pets.with.indexOf(p.own.no) >= data.pets.company)
      .map((p) => ({ ...petLook(data, p), id: p.def.id })),
    teach: (state.stats[PACK_STAT] ?? 0) < 3,
    fell: rivalWins(state, rivalOf('neighbor.daepae')!) > 0,
    ...masterPlan(state, data, field),
  };
}

/** 허리춤의 먹을 것. 달래의 도시락은 창고의 물건이 아니다(M9-76) */
const foodPic = (data: GameData, id: string) => (id === BOX ? '🍱' : data.itemById[id]!.emoji);

/** 끝없는 굴에서 졸개가 쏟아지는 층(M9-101) */
function deepPlan(state: GameState, data: GameData, onHole: () => void): HordePlan | null {
  const floor = hordeFloor(state, data);
  if (!floor) return null;
  const pic = (id: string) => foodPic(data, id);
  return {
    seed: seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!),
    from: 0,
    only: true,
    deep: {
      ...floor,
      foodPics: floor.foods.map((f) => pic(f.itemId)),
      lootPics: floor.loot.map(pic),
      onHole,
    },
  };
}

const GROWTH = new Set([
  'self/gained',
  'self/leveled',
  'pet/leveled',
  'fame/gained',
  'fame/raised',
]);

/** 무기의 갈래가 한 단 자랐다(M9-20b) */
const skilledText = (data: GameData, e: Extract<GameEvent, { type: 'gear/skilled' }>) => {
  const { emoji, name } = data.gear.paths.list.find((x) => x.id === e.pathId)!;
  return `${emoji} ${townText.smith.path.grew(name, e.tier)}`;
};

/** 숨은 곳과 우두머리에게서 들은 전설 소식. 만났으면 그 이름을 크게 알린다 */
function legendToast(data: GameData, events: readonly GameEvent[]): string | null {
  const e = events.find((x) => x.type === 'field/secret-taken');
  const taken = e?.type === 'field/secret-taken' ? e : null;
  const got = taken?.items.find((i) => isGreat(data.itemById[i.itemId]?.rarity));
  if (got) return `⭐ ${t.legendFound(data.itemById[got.itemId]!.name)}`;
  return legendLines(data, events, taken?.legend).join(' ') || null;
}

export function FieldScreen(props: {
  /** 정산 리포트 같은 다른 창이 위에 떠 있다 */
  covered: boolean;
  /** 마을에 닿았다. events에는 나들이의 셈(job/completed)이 들어 있다 */
  onHome(events: GameEvent[], before: GameState, elapsedMs: number): void;
  /** 야영하며 하루가 넘어갔다 */
  onReport(report: DayReport): void;
  /** 노가다 자리에서 한 판 하려 한다 */
  onWork?(jobId: string, siteId: string): void;
  /** 노가다 판을 하는 중. 숲은 내려 두었다가 끝나면 그 자리에서 다시 연다 */
  away?: boolean;
  /** 이정표 돌로 왔으면 그 문 */
  arrive?: string | null;
  /** 맛보기: 큰 재주의 기운을 채워 두고 시작한다 */
  brim?: boolean;
}) {
  const spirit = useRef({ now: props.brim ? 1 : 0 });
  const { game, data } = useGameContext();
  const v = useGame(
    (s, d) => ({
      field: fieldNow(s, d)?.id ?? null,
      day: s.clock.day,
      hour: s.clock.hour,
      minute: s.clock.minute,
      late: !!s.fields.out && isDusk(s, d),
      held: s.note.held,
      /** 끝없는 굴의 층과 고른 힘의 수. 바뀌면 장면을 새로 연다 */
      floor: abyssOf(s)?.floor ?? 0,
      boons: abyssOf(s)?.boons.length ?? 0,
      picks: abyssOf(s)?.picks ?? 0,
      /** 다섯 문 이어 달리기인지 */
      trial: typeof abyssOf(s)?.trial === 'number',
      wear: heroWear(s, d, wearsRobe(s)),
    }),
    (a, b) => JSON.stringify(a) === JSON.stringify(b),
  );
  const { late } = v;
  setWear(v.wear);
  const [open, setOpen] = useState<
    'map' | 'way' | 'dusk' | 'road' | 'master' | 'hole' | 'pin' | 'note' | { peek: PlanDoor } | null
  >(late ? 'dusk' : null);
  /** 철에만 열리는 길을 가는 중(M9-50b). 숲은 내려 두었다가 그 앞에서 다시 연다 */
  const [mask, setMask] = useState<{ seed: string; first: boolean } | null>(null);
  const [way, setWay] = useState<WayDef | null>(null);
  /** 방금 파낸 쪽지의 상자(M9-30i) */
  const dugUp = useRef<NoteFound | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const from = useRef<string | null>(props.arrive ?? null);
  const since = useRef(performance.now());
  /** 숲에 있는 동안 오른 경험치와 명성. 돌아온 창에서 함께 보여 준다 */
  const grown = useRef<GameEvent[]>([]);
  const inspect = useRef<(() => Readonly<Record<string, unknown>> | null) | null>(null);
  /** 등에 진 산삼(M9-98). 야영하거나 노가다를 하고 와도 남는다 */
  const packed = useRef<BigLoad>({ spots: [], how: 'sell' });
  /** 방금 따라나선 펫. 장면이 한 번 가져간다 */
  const joined = useRef<Extract<GameEvent, { type: 'pet/joined' }> | null>(null);
  const masterAnswer = useRef<((r: { gone: boolean; minutesLeft: number }) => void) | null>(null);
  const roadAnswer = useRef<((r: RoadReply) => void) | null>(null);
  const answer = useRef<((go: boolean, breath?: boolean) => void) | null>(null);
  const plan = useMemo(() => {
    fillFieldProps(data);
    const base = makePlan(game.getState(), data, from.current);
    const made = base && {
      ...base,
      spirit: spirit.current,
      pack: packed.current,
      squad: () => squadNow(game.getState(), data),
      care: () => careLook(game.getState(), data),
      // 노가다 판을 띄울 데가 없는 맛보기에서는 자리를 숨긴다
      work: props.onWork ? base.work : null,
      joined: () => {
        const e = joined.current;
        joined.current = null;
        const pet = e && petOf(game.getState(), data, e.no);
        if (!e || !pet) return null;
        return {
          duel: duelPet(data, pet, petKit(game.getState(), data, pet)),
          line: t.joined(pet.def.name),
          follows: e.follows,
        };
      },
      canOpen: (id: string) =>
        secretKey(
          game.getState(),
          data,
          base.trip.field.secrets.find((s) => s.id === id)!,
        ),
      startWork: () => {
        const { work } = base.trip.field;
        from.current = work!.id;
        props.onWork?.(work!.job, work!.site);
      },
      enterWay: () => setOpen('way'),
      atHole: () => setOpen('hole'),
      ...(v.floor === 0 && { dig: digHere, digs: () => game.getState().note.held }),
      meetWanderer: () =>
        new Promise<{ gone: boolean; minutesLeft: number }>((resolve) => {
          masterAnswer.current = resolve;
          setOpen('master');
        }),
      meetRoad: () =>
        new Promise<RoadReply>((resolve) => {
          roadAnswer.current = resolve;
          setOpen('road');
        }),
    };
    // 싸우기 전에 문틈으로 패턴부터 본다. 이긴 적 있어도 늘 보여 준다(사용자 요청)
    return (
      made && {
        ...made,
        peek: (door: PlanDoor) => {
          return new Promise<OpenDoor | null>((resolve) => {
            // 필드에 들어선 뒤에 바뀐 준비(여기서 막 사귄 펫)까지 셈한다
            answer.current = (go, breath = false) => {
              if (v.floor > 0) return resolve(go ? door : null);
              const { field } = base.trip;
              const def = field.doors.find((d) => d.id === door.id)!;
              resolve(
                go ? { ...door, ...doorBoss(game.getState(), data, field, def), breath } : null,
              );
            };
            setOpen({ peek: door });
          });
        },
      }
    );
  }, [v.field, v.day, v.floor, v.boons, props.away, way, mask]);
  const horde = useMemo(
    () => deepPlan(game.getState(), data, () => setOpen('hole')),
    [v.field, v.day, v.floor, v.boons, v.trial],
  );
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(id);
  }, [toast]);

  /** 규칙에 넘기고, 마을에 닿았거나 날이 저물었으면 그에 맞는 창을 띄운다 */
  function act(asked: Action): ReportReply {
    const action = burdened(asked);
    const before = game.getState();
    const wasIn = before.fields.out?.at ?? null;
    // 이어 달리는 동안에는 저녁 창이 끼어들지 않고, 올라온 뒤에 뜬다
    const racing = (s: GameState) => typeof abyssOf(s)?.trial === 'number';
    const soon = !!before.fields.out && !racing(before) && isDusk(before, data);
    // 다음 필드는 떠나온 곳의 길목에서 시작한다. 야영하면 같은 곳이다
    from.current =
      action.type === 'abyss/up' ? FROM_HOLE : action.type === 'field/way' ? action.id : wasIn;
    const events = game.dispatch(action);
    const after = game.getState();
    for (const e of events) if (e.type === 'pet/joined') joined.current = e;
    const no = events.find((e) => e.type === 'action/rejected');
    const minutesLeft = minutesLeftOf(after, data);
    if (no?.type === 'action/rejected') {
      // 이어 달리기는 저녁이 되기 전에도 시간이 모자랄 수 있다
      if (no.reason === 'not-enough-time' && (action.type !== 'abyss/trial' || isDusk(after, data)))
        setOpen('dusk');
      else if (no.reason === 'locked' && action.type === 'field/go' && data.fieldById[action.to])
        // 무엇을 해야 열리는지 남은 것만 알려 준다
        setToast(t.pathLocked(leftText(after, data, data.fieldById[action.to]!.unlock)));
      else setToast(text.reject[no.reason]);
      return { ok: false, minutesLeft };
    }
    if (events.some((e) => e.type === 'guise/used')) {
      setToast(maskText.used);
      return { ok: false, minutesLeft };
    }
    if (events.some((e) => e.type === 'guise/enter')) {
      from.current = 'field.den';
      setMask({
        seed: seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!),
        first: !before.stats['mask.day'],
      });
      return { ok: true, minutesLeft };
    }
    const settled = events.find((e) => e.type === 'day/settled');
    if (settled?.type === 'day/settled') props.onReport(settled.report);
    if (!after.fields.out)
      props.onHome(
        [...grown.current, ...events],
        before,
        Math.round(performance.now() - since.current),
      );
    else {
      grown.current.push(...events.filter((e) => GROWTH.has(e.type)));
      if (!soon && !racing(after) && isDusk(after, data)) setOpen('dusk');
      // 한꺼번에 온 소식은 한 칸에 모아 서로 덮지 않게 한다
      const news = [
        events.some((e) => e.type === 'guise/found') ? maskText.found : '',
        ...events.flatMap((e) =>
          e.type === 'field/way-done'
            ? [wayNews(e)]
            : e.type === 'self/leveled'
              ? [`⭐ ${text.village.mirror.up(e.level, after.self.auto)}`]
              : e.type === 'fame/raised'
                ? [raisedText(data, e)]
                : e.type === 'field/road-met'
                  ? [roadToast(e.event, e.choice)]
                  : e.type === 'pet/joined'
                    ? [joinedText(data, e)]
                    : e.type === 'pet/deed'
                      ? [deedText(after, data, e)]
                      : e.type === 'pet/first-down'
                        ? [
                            `${data.itemById[e.itemId]!.emoji} ${text.village.pets.fell(data.itemById[e.itemId]!.name)}`,
                          ]
                        : e.type === 'pet/egg'
                          ? [eggText(data, e.itemId)]
                          : e.type === 'pet/leveled'
                            ? [
                                `${data.petById[e.petId]!.emoji} ${text.village.pets.leveled(callOf(game.getState(), data, e.petId), e.level)}`,
                              ]
                            : e.type === 'gear/skilled'
                              ? [skilledText(data, e)]
                              : e.type === 'gear/awakened'
                                ? [
                                    `🌠 ${townText.smith.awaken.won(data.toolById[e.toolId]!.awake!.name)}`,
                                  ]
                                : [],
        ),
        legendToast(data, events),
        ...deepNews(events),
        ...trialNews(events),
      ].filter(Boolean);
      if (news.length > 0) setToast(news.join('\n'));
    }
    // 굴의 보스를 이기면 기운을 차리고, 숲의 주인에게 받히면 준다. 장면의 체력도 맞춘다
    const healed =
      action.type === 'field/lord' ||
      events.some(
        (e) => e.type === 'abyss/cleared' && (e.essence || e.floor % data.abyss.mark === 0),
      );
    const { out } = after.fields;
    return { ok: true, minutesLeft, ...(healed && out && { hp: out.hp }) };
  }

  /** 등에 진 산삼은 주문서로 돌아가거나 늦게 걸어 돌아가도 어귀에서 고른 대로(안 골랐으면 넉살에게) 넘긴다(M9-98) */
  function homeward(action: Action): Action {
    const { spots, how } = packed.current;
    if (spots.length === 0 || (action.type !== 'field/scroll' && action.type !== 'field/walk'))
      return action;
    return { ...action, big: { spots: [...spots], how } };
  }

  /** 산삼을 지고 쓰러지면 보따리에 함께 남는다(M9-76d) */
  function burdened(action: Action): Action {
    const { spots } = packed.current;
    if (
      action.type !== 'field/fight' &&
      action.type !== 'field/door' &&
      action.type !== 'field/road'
    )
      return action;
    if (spots.length === 0 || action.result?.outcome !== 'lost') return action;
    return { ...action, big: { spots: [...spots], how: 'brew' } };
  }

  function wayNews({ id, prize }: Extract<GameEvent, { type: 'field/way-done' }>): string {
    const def = data.ways.list.find((w) => w.id === id)!;
    return prize ? wayText.prize(def.prize.emoji, def.prize.name) : wayText.done(def.name);
  }

  /** 층을 비운 소식: 받은 정수와 새 이정표, 가장 깊은 기록 */
  function deepNews(events: readonly GameEvent[]): string[] {
    const e = events.find((x) => x.type === 'abyss/cleared');
    if (e?.type !== 'abyss/cleared') return [];
    const { essence } = e;
    const name = data.rarity.grades.find((g) => g.id === essence?.grade)?.name;
    return [
      ...(essence && name ? [deep.essence(name, essence.qty)] : []),
      ...(e.prize ? [deep.prize(data.itemById[e.prize.itemId]!.name, e.prize.qty)] : []),
      ...(e.first ? [deep.dawn] : []),
      ...(e.best && e.floor % data.abyss.mark === 0
        ? [deep.record(e.floor), deep.milestone(e.floor + 1)]
        : []),
    ];
  }

  function trialNews(events: readonly GameEvent[]): string[] {
    const e = events.find((x) => x.type === 'trial/passed');
    if (e?.type !== 'trial/passed') return [];
    const { trial } = deep;
    if (!e.won) return [trial.passed(e.n, e.hits)];
    return [trial.won(e.hits), ...(e.first ? [trial.robe] : e.best ? [trial.record] : [])];
  }

  /** 남은 힘을 앞에 나온 것부터 모두 고른다 */
  function pickAll() {
    while (abyssOf(game.getState())?.picks) {
      const [boon] = boonOffer(game.getState(), data);
      if (!boon || !act({ type: 'abyss/pick', boon: boon.id }).ok) return;
    }
  }

  /** 쪽지를 지녔으면 발밑을 파 본다 */
  function digHere({ x, y }: { x: number; y: number }) {
    for (const e of game.dispatch({ type: 'note/dig', x, y })) {
      if (e.type === 'note/dug') return { say: e.near ? ('dugNear' as const) : ('dug' as const) };
      if (e.type !== 'note/found') continue;
      dugUp.current = e;
      setOpen('note');
      return { loot: e.items };
    }
    return {};
  }

  if (!plan) return null;
  const { field } = plan.trip;
  const sceneKey = `${v.field}/${v.day}/${v.floor}/${v.boons}`;
  const sceneTitle = `${plan.trip.sky?.emoji ?? field.emoji} ${v.trial ? deep.trial.head(v.floor, data.abyss.trial.foes.length) : v.floor > 0 ? deep.title(v.floor) : field.name} · ${t.clock(v.hour, v.minute)}`;
  const bagButton = (
    <button type="button" class="button" onClick={() => setOpen('map')} data-testid="field-map">
      {v.trial
        ? `${data.abyss.trial.emoji} ${deep.trial.short}`
        : v.floor > 0
          ? `✨ ${deep.bagTab}`
          : `🗺️ ${t.map}`}
    </button>
  );
  return (
    <>
      {way && !props.away && (
        <WayRun
          way={way}
          hold={props.covered}
          onDone={(done) => {
            from.current = way.id;
            if (done) act({ type: 'field/way', id: way.id });
            setWay(null);
          }}
        />
      )}
      {mask && (
        <ScenePlayer
          scene={(s) => s.maskMinigame}
          plan={{
            seed: mask.seed,
            field: data.fieldById['field.den']!,
            from: 'start',
            dressed: true,
          }}
          labels={withHow(maskText.labels, 'mask', mask.first)}
          title={maskText.title}
          help={maskText.help}
          fluid
          onFinish={(r) => {
            setMask(null);
            setToast(r.lid ? maskText.done : r.throws ? maskText.caught : maskText.left);
            if (isDusk(game.getState(), data)) setOpen('dusk');
          }}
        />
      )}
      {!props.away && !way && !horde && !mask && (
        <ScenePlayer
          key={sceneKey}
          scene={(s) => s.fieldMinigame}
          plan={plan}
          title={sceneTitle}
          help={v.floor > 0 ? deep.help : t.help}
          labels={{
            ...wildText.field,
            ...packText.labels,
            ...growText.labels,
            ...lateText.arena.labels,
            ...t.labels,
            ...(v.trial ? deep.trial.labels : deep.labels),
          }}
          fluid
          noFinish
          hold={open !== null || v.picks > 0 || props.covered}
          tools={bagButton}
          onReport={act}
          onInspect={(fn) => (inspect.current = fn)}
          onFinish={() => {}}
        />
      )}
      {!props.away && !way && horde && (
        <ScenePlayer
          key={sceneKey}
          scene={(s) => s.hordeMinigame}
          plan={horde}
          title={sceneTitle}
          help={hordeText.deepHelp}
          labels={withOnce(hordeText.deep, 'horde')}
          fluid
          noFinish
          hold={open !== null || v.picks > 0 || props.covered}
          tools={bagButton}
          onReport={act}
          onInspect={(fn) => (inspect.current = fn)}
          onFinish={() => {}}
        />
      )}
      {!props.away && !way && !v.trial && (open === null || open === 'pin') && !props.covered && (
        <PinNote field onOpen={(on) => setOpen(on ? 'pin' : null)} />
      )}
      {toast && (
        <p class="toast toast--play" role="status" data-testid="field-toast">
          {toast}
        </p>
      )}
      {v.floor === 0 && open === 'hole' && (
        <AbyssGate
          onEnter={(floor) => {
            setOpen(null);
            act({ type: 'abyss/enter', floor });
          }}
          onTrial={() => {
            setOpen(null);
            act({ type: 'abyss/trial' });
          }}
          onClose={() => setOpen(null)}
        />
      )}
      {v.trial && !props.covered && (open === 'hole' || open === 'map') && (
        <TrialNext
          fighting={inspect.current?.()?.phase === 'fight'}
          onNext={() => {
            setOpen(null);
            act({ type: 'abyss/down', boon: null });
          }}
          onUp={() => {
            setOpen(null);
            act({ type: 'abyss/up' });
          }}
          onClose={() => setOpen(null)}
        />
      )}
      {v.floor > 0 && !v.trial && !props.covered && (v.picks > 0 || open === 'hole') && (
        <AbyssPick
          onPick={(boon) => {
            setOpen(null);
            if (v.picks > 0) act({ type: 'abyss/pick', boon: boon! });
            else act({ type: 'abyss/down', boon });
          }}
          onAuto={pickAll}
          onUp={() => {
            setOpen(null);
            act({ type: 'abyss/up' });
          }}
          onClose={v.picks > 0 ? null : () => setOpen(null)}
        />
      )}
      {v.floor > 0 && !v.trial && open === 'map' && (
        <AbyssBag
          fighting={inspect.current?.()?.phase === 'fight'}
          onScroll={() => {
            setOpen(null);
            act({ type: 'field/scroll' });
          }}
          onUp={() => {
            setOpen(null);
            act({ type: 'abyss/up' });
          }}
          onClose={() => setOpen(null)}
        />
      )}
      {v.floor === 0 && open === 'map' && (
        <FieldMapDialog
          field={field}
          season={plan.season}
          look={inspect.current?.() ?? null}
          onScroll={() => {
            setOpen(null);
            act(homeward({ type: 'field/scroll' }));
          }}
          {...(v.held && { onNote: () => setOpen('note') })}
          onClose={() => setOpen(null)}
        />
      )}
      {open === 'way' && !props.covered && plan.way && (
        <WayDialog
          way={data.ways.list.find((w) => w.id === plan.way!.id)!}
          onGo={() => {
            setOpen(null);
            setWay(data.ways.list.find((w) => w.id === plan.way!.id)!);
          }}
          onClose={() => setOpen(null)}
        />
      )}
      {open === 'note' && (
        <NoteWindow
          found={dugUp.current}
          onClose={() => {
            dugUp.current = null;
            setOpen(null);
          }}
        />
      )}
      {typeof open === 'object' && open && (
        <PeekDialog
          plan={open.peek}
          boss={plan.combat.enemies.find((e) => e.id === open.peek.foeId)!}
          deep={v.floor > 0}
          onAnswer={(go, breath) => {
            setOpen(null);
            answer.current?.(go, breath);
          }}
        />
      )}
      {open === 'road' && (
        <RoadDialog
          onPick={(choice, spent) => {
            setOpen(null);
            const answerRoad = roadAnswer.current;
            const minutesLeft = minutesLeftOf(game.getState(), data);
            const none = { fed: 0, blown: 0, got: [] };
            // 날이 저물어 아무것도 고를 수 없으면 쉴 곳부터 정한다
            if (!choice && late) setOpen('dusk');
            if (!choice || choice === 'fight')
              return answerRoad?.({ ...none, kind: choice ? 'fight' : 'later', minutesLeft });
            const reply = act({ type: 'field/road', choice });
            answerRoad?.({
              ...none,
              ...(reply.ok && spent),
              // 두고 온 내 상단의 짐은 그 자리에서 기다린다(M9-30f)
              kind: reply.ok && roadNow(game.getState(), data) !== 'caravan' ? 'done' : 'later',
              minutesLeft: reply.minutesLeft ?? minutesLeft,
            });
          }}
        />
      )}
      {open === 'master' && (
        <WandererDialog
          onDone={(gone, events) => {
            grown.current.push(...events.filter((e) => GROWTH.has(e.type)));
            const after = game.getState();
            setOpen(isDusk(after, data) ? 'dusk' : null);
            masterAnswer.current?.({ gone, minutesLeft: minutesLeftOf(after, data) });
          }}
        />
      )}
      {open === 'dusk' && !props.covered && (
        <DuskDialog
          onPick={(action) => {
            setOpen(null);
            act(homeward(action));
          }}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}

/** 문틈으로 엿본다: 우두머리의 버릇 세 가지를 보고 들어갈지 정한다 */
function PeekDialog(props: {
  plan: PlanDoor;
  boss: FoeCard;
  /** 끝없는 굴의 보스: 새끼 용의 숨결이 닿지 않는다 */
  deep: boolean;
  onAnswer(go: boolean, breath?: boolean): void;
}) {
  const { boss } = props;
  const { foeId, id } = props.plan;
  const door = useGame((s, d) => fieldNow(s, d)?.doors.find((x) => x.id === id));
  const sealed = useGame((s, d) => !!door && isSealed(s, d, door));
  const odds = useGame((s, d) => petOddsText(s, d, foeId));
  // 새끼 용의 숨결은 정예와 우두머리까지다. 큰 사냥은 겨뤄야 한다(M8-06e)
  const dragon = useGame(soarOf);
  const breath = dragon && !props.deep && !door?.guard?.hunt;
  return (
    <Dialog label={t.peek.title} testId="field-peek" onClose={() => props.onAnswer(false)}>
      <h2 class="dialog__title">
        {boss.emoji} {boss.name}
      </h2>
      {door?.guard?.hunt && <HuntReady door={door} />}
      {!sealed && (
        <>
          <p class="muted">{t.peek.title}</p>
          <BossTips foeId={boss.id} />
          {props.plan.crew && (
            <p class="center" data-testid="peek-crew">
              {lateText.crew}
            </p>
          )}
          {props.plan.band && (
            <p class="center" data-testid="peek-band">
              {lateText.band(props.plan.band.length)}
            </p>
          )}
        </>
      )}
      {odds && (
        <p class="center" data-testid="peek-pet">
          {odds}
        </p>
      )}
      <div class="button-row">
        <button
          type="button"
          class="button"
          onClick={() => props.onAnswer(false)}
          data-testid="peek-back"
        >
          {t.peek.back}
        </button>
        {breath && (
          <button
            type="button"
            class="button"
            onClick={() => props.onAnswer(true, true)}
            data-testid="peek-breath"
          >
            {dragon.def.emoji} {t.peek.breath}
          </button>
        )}
        <button
          type="button"
          class="button button--primary"
          disabled={sealed}
          onClick={() => props.onAnswer(true)}
          data-testid="peek-go"
          data-autofocus
        >
          {sealed ? t.peek.sealed : t.peek.go}
        </button>
      </div>
    </Dialog>
  );
}

/** 날이 저물었다: 주문서로 돌아갈지, 걸어서 늦게 갈지, 여기서 잘지 */
function DuskDialog(props: { onPick(action: Action): void; onClose(): void }) {
  const { data } = useGameContext();
  const scrolls = useGame(scrollsLeft);
  const { lateHours, scroll } = data.fields.params;
  const item = data.itemById[scroll]!;
  const choice = (
    id: string,
    emoji: string,
    name: string,
    note: string,
    action: Action,
    off = false,
  ) => (
    <button
      type="button"
      class="button dusk__pick"
      disabled={off}
      onClick={() => props.onPick(action)}
      data-testid={`dusk-${id}`}
    >
      <span class="dusk__emoji" aria-hidden="true">
        {emoji}
      </span>
      <span>
        <strong>{name}</strong>
        <small>{note}</small>
      </span>
    </button>
  );
  return (
    <Dialog label={t.dusk.title} testId="field-dusk" onClose={props.onClose}>
      <h2 class="dialog__title">🌙 {t.dusk.title}</h2>
      <p>{t.dusk.body}</p>
      <div class="stack">
        {choice('camp', '🏕️', t.dusk.camp, t.dusk.campNote, { type: 'field/camp' })}
        {choice(
          'scroll',
          item.emoji,
          item.name,
          scrolls > 0 ? t.dusk.scrollNote(scrolls) : t.dusk.noScroll,
          { type: 'field/scroll' },
          scrolls === 0,
        )}
        {choice('walk', '🚶', t.dusk.walk, t.dusk.walkNote(lateHours), { type: 'field/walk' })}
      </div>
      <button type="button" class="button" onClick={props.onClose} data-testid="dusk-stay">
        {t.dusk.stay}
      </button>
    </Dialog>
  );
}
