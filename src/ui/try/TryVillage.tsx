/** 맛보기: 마을의 창 (M8-08f). 주소 `?try=bag`처럼 이름으로 연다.
 * 그 창을 해 볼 만한 저장을 메모리에만 만들고, 마을을 띄운 뒤 창을 열어 둔다. 하던 저장은 건드리지 않는다 */
import { bigOfSeason } from '../../core/bigWeather';
import { BODY_IDS } from '../../core/body';
import { NO_HAPPENING } from '../../core/happenings';
import { NEW_NEIGHBOR } from '../../core/neighbors';
import { seePrices } from '../../core/region';
import { ENDING_FLAG } from '../../core/works';
import { huntDoors, traceNeed } from '../../core/hunts';
import { LORD_STAT, TRIAL_STAT } from '../../core/abyss';
import { maxPlus } from '../../core/gear';
import { daysUntilMarketDay } from '../../core/calendar';
import { useEffect, useMemo } from 'preact/hooks';
import { xpForLevel } from '../../core/growth';
import { isNightOn } from '../../core/night';
import { addToInventory } from '../../core/inventory';
import { homeGuest } from '../../core/homeRoom';
import { EVO_STAT } from '../../core/evolve';
import { addPet, bestTeam, petGrade } from '../../core/pets';
import { arrangePosts } from '../../core/posts';
import { RECORD } from '../../core/statIds';
import { deriveRng, seedToString } from '../../core/rng';
import { awakenItems } from '../../core/gear';
import { isLegendTime } from '../../core/legends';
import { NEW_TRAIL } from '../../core/explore';
import { mishapFor } from '../../core/jobs/mishap';
import { isJobClosedByWeather, weatherOn } from '../../core/world';
import { whereabouts } from '../../core/whereabouts';
import { createInitialState, type GameState } from '../../core/state';
import type { GameData } from '../../data';
import { FROST } from '../../data/frost';
import { PALACE } from '../../data/palace';
import { SAND } from '../../data/sand';
import { createGameStore } from '../../store/gameStore';
import { createMemoryStore } from '../../store/storage';
import { GameContext } from '../../store/useGame';
import { open } from '../router';
import { CASES } from '../../core/courtCases';
import { reduce } from '../../core/reducer';
import { togetherData } from '../../data/together';
import { folkData } from '../../data/folk';
import { FIRST_PAGE, STALL_TALE } from '../../core/folk';
import { installTestHooks, walkWorldTo } from '../testHooks';
import { putPrefill } from '../village/prefill';
import { fillLedger } from './fillLedger';
import { riverMarks } from '../../core/river';
import { RIVER_ROOMS, riverData } from '../../data/river';
import { sledData } from '../../data/sled';
import { CATCHES, rodData } from '../../data/rod';
import { packBag, rodMarks } from '../../core/rod';
import { packHats, sledMarks } from '../../core/sled';
import { neighborGoal } from '../../world/scene';
import { Village } from '../village/Village';

interface Preset {
  /** 열어 둘 창. 비우면 마을에 서 있는 채로 시작한다 */
  place: string;
  /** 마을이 뜨면 이 이웃에게 걸어간다 */
  visit?: string;
  prepare(state: GameState, data: GameData): void;
}

/** 맛보기에서 이미 이긴 것으로 하는 최종 보스들 */
const FINALS = [
  'door.charcoal',
  'door.mist_spider',
  'door.thunder_imugi',
  'door.white_tiger',
  'door.water_dragon',
];

/** 낚시하다 끌려간 적이 이만큼 있는 사람 */
function troubled(won: number, seen: Record<string, number> = {}) {
  return (s: GameState, data: GameData) => {
    addPet(s, data, 'pet.puppy', { exp: 0, locked: true });
    s.stats['rounds.job.fishing'] = 5;
    for (const [k, v] of Object.entries({ won, quiet: 9, ...seen }))
      s.stats[`mishap.fish.${k}`] = v;
    // 나루가 열리고 두 번째 던지기에서 일어나는 날로. 새것까지 1분 안에 닿게
    const { id, round } = data.jobs.fishing;
    const soon = () => {
      const active = { jobId: id, zoneId: 'zone.dock', day: s.clock.day, hour: s.clock.hour };
      const jobs = { ...s.jobs, active } as GameState['jobs'];
      return mishapFor({ ...s, jobs }, data, round.casts)?.cast === 1;
    };
    while (isJobClosedByWeather(data, s.meta, s.clock.day, id) || !soon()) s.clock.day += 1;
  };
}

/** 언 강이나 얼음 동굴 앞. won이면 곰과 박쥐까지 이긴 다음 날 */
const riverTry = (won: boolean, cave = won, gulped = false): Preset => ({
  place: cave && !won ? riverData.cave.place : riverData.place,
  prepare(s, data) {
    s.player.gradeId = 'grade.g5';
    s.player.regionId = riverData.region;
    s.self.xp = xpForLevel(data, 40);
    for (const id of ['tool.weapon.sword4', 'tool.armor.vest4']) {
      s.tools.owned.push(id);
      s.tools.equipped[data.toolById[id]!.slot] = id;
    }
    for (const id of ['pet.puppy', 'pet.goat', 'pet.badger'])
      addPet(s, data, id, { exp: xpForLevel(data, 40), locked: true });
    s.pets.with = s.pets.owned.map((p) => p.no);
    if (won)
      for (const site of ['river', 'cave'] as const)
        for (const r of RIVER_ROOMS) {
          s.stats[riverMarks.wonKey(r, site)] = 1;
          s.stats[riverMarks.toldKey(r, site)] = 1;
        }
    if (gulped) s.stats[riverMarks.GULPED] = 3;
  },
});

/** 눈보라 능선 어귀. done이면 눈거인을 이긴 다음 날 */
const peakTry = (done: boolean): Preset => ({
  place: riverData.ridge.place,
  prepare(s, data) {
    s.player.gradeId = 'grade.g5';
    s.player.regionId = riverData.region;
    s.self.xp = xpForLevel(data, 40);
    addPet(s, data, 'pet.puppy', { exp: xpForLevel(data, 20), locked: true });
    s.pets.with = s.pets.owned.map((p) => p.no);
    if (!done) return;
    for (const r of RIVER_ROOMS) {
      s.stats[riverMarks.wonKey(r, 'ridge')] = 1;
      s.stats[riverMarks.toldKey(r, 'ridge')] = 1;
    }
  },
});

/** 썰매 터 앞. done이면 머리에 넷을 얹고 내려온 뒤 */
const hillTry = (done: boolean): Preset => ({
  place: sledData.place,
  prepare(s, data) {
    s.player.gradeId = 'grade.g5';
    s.player.regionId = sledData.region;
    s.self.xp = xpForLevel(data, 40);
    addPet(s, data, 'pet.puppy', { exp: xpForLevel(data, 20), locked: true });
    s.pets.with = s.pets.owned.map((p) => p.no);
    if (!done) return;
    s.stats[sledMarks.TOLD] = s.stats[sledMarks.RIDES] = s.stats[sledMarks.BEST] = 1;
    s.stats[sledMarks.HATS_ON] = packHats(['nest', 'snow', 'bucket', 'fish']);
  },
});

/** 막둥이의 배 앞. done이면 끝까지 다녀와 거의 다 낚은 뒤 */
const kidTry = (done: boolean): Preset => ({
  place: rodData.place,
  prepare(s) {
    s.stats['rounds.job.fishing'] = 5;
    if (!done) return;
    s.stats[rodMarks.DONE] = 1;
    s.stats[rodMarks.BAG] = packBag(CATCHES);
  },
});

/** 거울이 깨어나는 레벨의 나(M9-89). leak = 그 앞에서 힘이 샐 때, after = 진화한 뒤 */
const mirrorTry = (at: 'leak' | 'ready' | 'after'): Preset => ({
  place: 'place.home',
  prepare(s, data) {
    s.player.gradeId = 'grade.g5';
    const { level } = data.level.evolve;
    s.self.xp = xpForLevel(data, at === 'leak' ? level - 2 : level);
    s.self.auto = true;
    for (const id of ['tool.weapon.sword4', 'tool.armor.vest4']) {
      s.tools.owned.push(id);
      s.tools.equipped[data.toolById[id]!.slot] = id;
    }
    addPet(s, data, 'pet.puppy', { exp: xpForLevel(data, 40), locked: true });
    s.pets.with = s.pets.owned.map((p) => p.no);
    if (at === 'after') s.stats[EVO_STAT.done] = 1;
  },
});

const PRESETS: Record<string, Preset> = {
  mirror: mirrorTry('ready'),
  'mirror.leak': mirrorTry('leak'),
  'mirror.after': mirrorTry('after'),
  // 마을 사람의 말과 별명(M9-40d): 이웃이 다 나온 비 오는 마을. 엉뚱한 기록이 많아 별명이 몇 개 생겨 있다
  names: {
    place: '',
    prepare(s, data) {
      s.player.gradeId = 'grade.g4';
      s.player.money = 40_000;
      s.clock.day = 6;
      while (!weatherOn(data, s.meta, s.clock.day).wet) s.clock.day += 1;
      s.explore['trail.backhill'] = { ...NEW_TRAIL, wins: 1 };
      Object.assign(s.stats, {
        [RECORD.earned]: 60_000,
        'rounds.job.fishing': 64,
        'rounds.job.haggle': 9,
        'rounds.job.workshop': 6,
        'caught.junk.old_sandal': 16,
        'carried.dropped': 27,
        'odd.rain': 14,
        'haggle.gouges': 11,
      });
      for (const n of data.neighbors.people)
        s.neighbors[n.id] = { ...NEW_NEIGHBOR, step: n.favors.length, heard: n.favors.length };
      addPet(s, data, 'pet.puppy', { exp: 0, locked: true });
      s.pets.with = [s.pets.owned[0]!.no];
      s.talk.got = ['nick.rain', 'nick.sandal', 'nick.drop'];
      s.talk.name = 'nick.rain';
    },
  },
  // 이웃의 하루(M9-40g): 이웃이 다 나온 맑은 저녁. 평상의 둘에게 다가가면 나누는 말이 들린다. 지도에서 누구든 찾아간다
  neighbors: {
    place: '',
    prepare(s, data) {
      PRESETS.names!.prepare(s, data);
      s.clock.hour = 17;
      while (
        weatherOn(data, s.meta, s.clock.day).id !== 'weather.clear' ||
        !whereabouts(s, data).some((w) => w.spot.id === 'spot.bench' && w.mate)
      )
        s.clock.day += 1;
      s.talk.name = null;
    },
  },
  // 내가 여는 잔치(M9-40g): 이웃 여덟을 다 알고, 먹을 것이 넉넉한 집
  feast: {
    place: 'place.home',
    prepare(s, data) {
      PRESETS.names!.prepare(s, data);
      s.stats['rounds.job.dive'] = 3;
      for (const id of [
        'fish.mackerel',
        'fish.squid',
        'crop.radish',
        'crop.potato',
        'herb.bellflower',
        'crop.peach',
        'crop.tangerine',
        'craft.dried_persimmon',
        'meal.spicy_stew',
        'meal.lunch_box',
      ])
        addToInventory(s.inventory, id, 4);
    },
  },
  // 모래 고장(M9-60c): 솔재 길목의 낙타 행렬. full은 별자리를 넷 이은 뒤라 마지막 자리를 털 수 있다
  sand: {
    place: 'place.sol_road',
    prepare(s) {
      s.player.gradeId = 'grade.g4';
      s.player.regionId = SAND.region;
    },
  },
  'sand.full': {
    place: 'place.sol_road',
    prepare(s, data) {
      PRESETS.sand!.prepare(s, data);
      Object.assign(s.sand, { dug: 4, stars: 4, water: 30 });
    },
  },
  // 얼음 고장(M9-60d): 눈 고개에 가 본 뒤. full은 장작 하나면 잔치가 열린다
  frost: {
    place: 'place.sol_road',
    prepare(s, data) {
      PRESETS.sand!.prepare(s, data);
      s.player.gradeId = 'grade.g5';
      s.fields.days[FROST.field] = { day: 1, foes: [], nodes: [], rested: false, fed: false };
    },
  },
  'frost.full': {
    place: 'place.sol_road',
    prepare(s, data) {
      PRESETS.frost!.prepare(s, data);
      addPet(s, data, 'pet.puppy', { exp: 0, locked: true });
      s.pets.with = [s.pets.owned[0]!.no];
      s.frost.logs = FROST.stages.at(-1)! - 1;
    },
  },
  // 바닷속 용궁(M9-60b): 용궁 문에 들어가 본 뒤의 깊은 자리. full은 다 밝힌 마을
  palace: {
    place: PALACE.place,
    prepare(s, data) {
      s.player.gradeId = data.grades.at(-1)!.id;
      s.player.regionId = PALACE.region;
      s.stats['favors.neighbor.mulgyeol'] = 3;
      s.stats[`legends.${PALACE.legend}`] = 1;
    },
  },
  'palace.full': {
    place: PALACE.place,
    prepare(s, data) {
      PRESETS.palace!.prepare(s, data);
      s.palace.lit = data.fete.palace.after;
    },
  },
  // 여러 마리가 모인 펫 가방과 정수
  bag: {
    place: 'place.yard',
    prepare(s, data) {
      s.pets.yard = 2;
      const rng = deriveRng(s.meta.seed, 'try.bag', 1, 0);
      const { pets, attrs, grades } = data.pets;
      for (const def of pets) {
        // 전설은 알에서 깨어나는 것이라 `?try=egg`에서 본다
        if (def.from?.egg) continue;
        const copies = def.rarity === 'epic' ? 1 : def.rarity ? 3 : 2;
        for (let i = 0; i < copies; i++) {
          const { cap } = grades[def.rarity ?? 'common'];
          addPet(s, data, def.id, {
            attr: attrs[rng.int(0, attrs.length - 1)]!.id,
            exp: xpForLevel(data, i === 0 ? cap : rng.int(1, 5)),
            locked: i === 0,
          });
        }
      }
      s.pets.essence = { common: 5, rare: 2, epic: 1 };
    },
  },
  // 레벨 20: 자리 넷에 둘만 함께하고 있다. 알아서 고르기와 동무 물약, 정수로 바꾸기를 해 본다
  team: {
    place: 'place.yard',
    prepare(s, data) {
      s.player.gradeId = 'grade.g3';
      s.self.xp = xpForLevel(data, 20);
      for (const { id, rarity, soar } of data.pets.pets)
        if (!soar) addPet(s, data, id, { exp: rarity ? 0 : xpForLevel(data, 8), locked: true });
      s.pets.with = s.pets.with.slice(0, 2);
      addToInventory(s.inventory, data.pets.extra.tonic.item, 2);
    },
  },
  // 재주를 가르치고, 장비를 만들고, 빛깔을 찾고, 둥지를 트는 마당(M9-04 ②③). 장날이다
  care: {
    place: 'place.yard',
    prepare(s, data) {
      s.player.gradeId = 'grade.g4';
      s.player.money = 3_000_000;
      s.clock.day = 1 + daysUntilMarketDay(data, 1);
      for (const id of ['pet.goat', 'pet.magpie', 'pet.charcoal_pig', 'pet.firebird'])
        if (data.petById[id]) addPet(s, data, id, { exp: xpForLevel(data, 12), locked: true });
      for (const p of s.pets.owned) {
        p.bond = 41;
        p.coats = p.kind === 'pet.goat' ? ['coat.snow', 'coat.dusk'] : ['coat.wave'];
      }
      const [goat] = s.pets.owned;
      goat!.coat = 'coat.dusk';
      goat!.skills = {
        known: ['skill.stride', 'skill.bite'],
        on: ['skill.stride'],
        hearts: { 'skill.dig': 2 },
        goal: 'skill.dig',
      };
      for (const c of data.pets.gear.cost)
        for (const i of Object.values(c.items).flat()) addToInventory(s.inventory, i.item, i.qty);
      for (const id of ['gem.ruby', 'gem.amethyst']) addToInventory(s.inventory, id, 2);
    },
  },
  // 달래의 솥(M9-75): 국을 기다리는 강아지, 갈래를 고를 길동무개, 두 모습을 오가는 눈썰매개
  pot: {
    place: 'place.inn',
    prepare(s, data) {
      s.player.gradeId = 'grade.g3';
      const boar = 'foe.boar';
      const both = [boar, 'foe.bandit_chief', 'foe.snowwolf'];
      for (const [level, form, branch, deeds] of [
        [6, 0, null, [boar]],
        [10, 1, null, both],
        [10, 2, 'b', both],
      ] as const)
        Object.assign(addPet(s, data, 'pet.puppy', { exp: xpForLevel(data, level) }), {
          form,
          branch,
          deeds: [...deeds],
        });
      const nos = s.pets.owned.filter((p) => p.kind === 'pet.puppy').map((p) => p.no);
      s.pets.with = nos.slice(-3);
    },
  },
  // 눈마루 온천(M9-04 ④). 이름과 빛깔이 있는 펫 넷과 함께
  spa: {
    place: 'place.sol_spa',
    prepare(s, data) {
      s.player.gradeId = 'grade.g6';
      s.player.regionId = 'region.soljae';
      s.self.xp = xpForLevel(data, 40);
      for (const id of ['pet.white_cub', 'pet.firebird', 'pet.puppy', 'pet.otter'])
        addPet(s, data, id, { exp: xpForLevel(data, 60), locked: true });
      s.pets.with = s.pets.owned.map((p) => p.no);
      s.pets.owned[2]!.coat = 'coat.blossom';
      s.pets.owned[2]!.coats = ['coat.blossom'];
    },
  },
  // 언 강(M9-61 나): 진짜 무기와 싸움 펫 셋으로 얼음 위의 싸움. river.bear는 곰과 박쥐를 이긴 뒤(큰 빙어가 열림)
  river: riverTry(false),
  'river.bear': riverTry(true),
  // 삼켜진 채, 뱃속의 마지막 방부터. 나오면 흰 담비를 얻는다(M9-62e)
  'river.belly': riverTry(true, true, true),
  // 얼음 동굴(M9-62 나)
  icecave: riverTry(false, true),
  // 눈보라 능선(M9-64 나). peak.after는 눈거인을 이긴 다음 날
  peak: peakTry(false),
  'peak.after': peakTry(true),
  // 어부네 막둥이(M9-113 나): 낚싯바늘을 쓰는 아이. kid.after는 다 낚고 온 다음
  kid: kidTry(false),
  'kid.after': kidTry(true),
  // 썰매 터(M9-63 나): 강아지와 눈 고개를 내려간다. hill.after는 한 번도 안 부딪히고 내려온 다음
  hill: hillTry(false),
  'hill.after': hillTry(true),
  // 하늘 날기(M9-05 ③): 불새·하늘 고래·천마·새끼 용 가운데 하나를 골라 난다
  fly: {
    place: 'place.yard',
    prepare(s, data) {
      s.player.gradeId = 'grade.g6';
      s.self.xp = xpForLevel(data, 60);
      s.pets.yard = 2;
      for (const def of data.pets.pets)
        if (def.ride?.sky) addPet(s, data, def.id, { exp: xpForLevel(data, 60), locked: true });
      s.pets.with = s.pets.owned.slice(0, 2).map((p) => p.no);
    },
  },
  // 하루 한 번 큰 부탁 아홉(M9-05 ②). 저마다 할 일이 있고, 밖을 걸으면 마을이 알아본다
  favor: {
    place: 'place.yard',
    prepare(s, data) {
      s.player.gradeId = 'grade.g6';
      s.player.money = 3_000_000;
      s.self.xp = xpForLevel(data, 60);
      s.clock.hour = 14;
      s.pets.yard = 2;
      for (const def of data.pets.pets)
        if (def.favor) addPet(s, data, def.id, { exp: xpForLevel(data, 60), locked: true });
      const no = (kind: string) => s.pets.owned.find((p) => p.kind === kind)!.no;
      s.pets.with = [no('pet.firebird'), no('pet.moon_rabbit')];
      for (const id of ['tool.weapon.sword4', 'tool.armor.vest4']) {
        s.tools.owned.push(id);
        s.tools.equipped[data.toolById[id]!.slot] = id;
        s.gear.wear[id] = 80;
      }
      const lots = (s.depots['region.soljae'] ??= []);
      addToInventory(lots, 'ore.silver', 20);
      for (const x of data.workers.sites) if (x.kind === 'gather') s.resources[x.id] = 5;
      for (const { door } of huntDoors(data).slice(0, 4)) {
        s.fields.traces[door.id] = { found: traceNeed(data, door), missed: 0 };
        s.fields.doors[door.id] = s.clock.day;
      }
      const day = s.clock.day;
      s.farm.plantings = data.farm.crops.slice(0, 3).map((c, i) => ({
        id: i + 1,
        cropId: c.id,
        sownDay: day,
        care: [],
        find: null,
        strain: 0,
      }));
      s.farm.nextId = 4;
    },
  },
  // 먹이 한 번이면 처음 자라는 불새와, 다 자란 전설·초전설들(M9-04)
  nursery: {
    place: 'place.yard',
    prepare(s, data) {
      s.player.gradeId = 'grade.g5';
      s.pets.yard = 2;
      for (const def of data.pets.pets) {
        if (!['legend', 'mythic'].includes(petGrade(def))) continue;
        const { cap, raise, grow = [] } = data.pets.grades[petGrade(def)];
        const level = def.id === 'pet.firebird' ? 99 : grow.at(-1)!;
        // 불새는 한 입 모자란다
        const exp = level === 99 ? xpForLevel(data, 100) - 1 : xpForLevel(data, level);
        const pet = addPet(s, data, def.id, { exp, locked: true });
        pet.cap = Math.max(0, Math.ceil((level + 5 - cap) / raise.step));
        for (const id of def.likes.items) addToInventory(s.inventory, id, 40);
      }
      const no = (kind: string) => s.pets.owned.find((p) => p.kind === kind)!.no;
      s.pets.with = [no('pet.firebird'), no('pet.white_cub')];
    },
  },
  // 끝 레벨까지 자란 강아지와 수달, 승급에 줄 것을 다 가진 마당. 둘을 함께 데리고 있어 짝패도 보인다
  promote: {
    place: 'place.yard',
    prepare(s, data) {
      s.pets.yard = 2;
      s.player.gradeId = 'grade.g5';
      const { cap, raise } = data.pets.grades.common;
      const last = cap + raise.step * raise.cost.length;
      for (const { id, meet } of data.pets.pets)
        if (meet) addPet(s, data, id, { exp: xpForLevel(data, last), locked: true });
      for (const p of s.pets.owned) p.cap = raise.cost.length;
      s.pets.essence = { rare: 30, epic: 30, legend: 6 };
      for (const id of ['fish.gold_rockfish', 'fish.lantern_squid', 'fish.moon_bream'])
        addToInventory(s.inventory, id, 3);
      addToInventory(s.inventory, 'meal.moon_porridge', 2, 0, data.cooking.tiers.length - 1);
    },
  },
  // 펫이 일하는 마을: 일터마다 벌써 둘씩 가 있고, 하룻밤 자면 가져온 것이 보인다
  posts: {
    place: 'place.yard',
    prepare(s, data) {
      PRESETS.bag!.prepare(s, data);
      s.player.gradeId = 'grade.g5';
      s.stats[RECORD.earned] = 50_000;
      s.fields.days = {
        'field.bamboo': { day: 1, foes: [], nodes: [], rested: false, fed: false },
      };
      s.kitchen.known = { 'meal.grilled_fish': 0, 'meal.spicy_stew': 0 };
      s.pets.orders = { 'post.kitchen': 'meal.grilled_fish', 'post.cart': 'craft.dried_mackerel' };
      for (const [itemId, qty] of [
        ['fish.mackerel', 30],
        ['crop.radish', 10],
        ['craft.dried_mackerel', 30],
      ] as const)
        addToInventory(s.inventory, itemId, qty);
      s.pets.posts = arrangePosts(s, data);
    },
  },
  // 전리품으로 준비물과 작업 도구를 만들 재료를 다 들고 선 솔재 대장간. 막장이 가까워 바로 써 볼 수 있다
  work: {
    place: 'place.sol_smith',
    prepare(s, data) {
      s.player.gradeId = 'grade.g5';
      s.player.regionId = 'region.soljae';
      s.player.money = 400_000;
      for (const { id } of data.jobs.explore.sites) s.explore[id] = { ...NEW_TRAIL, wins: 1 };
      for (const id of ['tool.pickaxe.steel', 'tool.lamp.kerosene', 'tool.helmet.leather']) {
        s.tools.owned.push(id);
        s.tools.equipped[data.toolById[id]!.slot] = id;
      }
      for (const [itemId, qty] of [
        ['ware.steel', 20],
        ['ware.brass_bowl', 2],
        ['ore.copper', 2],
        ['wood.oak', 4],
        ['loot.dragon', 3],
        ['loot.claw', 1],
        ['loot.pearl', 2],
        ['loot.horn', 4],
        ['loot.scale', 4],
        ['loot.plume', 2],
        ['loot.shell', 2],
      ] as const)
        addToInventory(s.inventory, itemId, qty);
    },
  },
  // 보석을 종류마다 들고 선 대장간. 무기·갑옷·곡괭이에 박아 본다
  gems: {
    place: 'place.sol_smith',
    prepare(s, data) {
      PRESETS.work!.prepare(s, data);
      for (const id of ['tool.weapon.sword4', 'tool.armor.vest4', 'tool.pickaxe.claw']) {
        s.tools.owned.push(id);
        s.tools.equipped[data.toolById[id]!.slot] = id;
      }
      for (const { items } of data.gear.gems.natures)
        for (const id of items) addToInventory(s.inventory, id, 2);
    },
  },
  // 달구고 두드리기(M9-20a): 무기 넷과 석탄을 갖춘 대장간
  forge: {
    place: 'place.sol_smith',
    prepare(s, data) {
      PRESETS.work!.prepare(s, data);
      for (const kind of ['sword', 'spear', 'club', 'bow'])
        s.tools.owned.push(`tool.weapon.${kind}4`);
      s.tools.equipped[data.gear.forge.slot] = 'tool.weapon.sword4';
      for (const { item, qty } of data.gear.forge.items) addToInventory(s.inventory, item, qty * 9);
    },
  },
  // 이름난 장인이 되어 여덟 쇠의 재료를 들고 선 대장간
  alloy: {
    place: 'place.sol_smith',
    prepare(s, data) {
      PRESETS.gems!.prepare(s, data);
      const field = data.fameByJob[data.jobs.workshop.id]!;
      s.fame.points[field.id] = data.fame.tiers[1]!.min;
      for (const { items } of data.gear.alloys.list)
        for (const { item, qty } of items) addToInventory(s.inventory, item, qty * 2);
    },
  },
  // 천하제일 장인의 화덕. 여섯 차례를 모두 맞추면 이름을 새긴다
  name: {
    place: 'place.sol_forge',
    prepare(s, data) {
      s.player.gradeId = 'grade.g5';
      s.player.regionId = 'region.soljae';
      s.fame.points[data.fameByJob[data.jobs.workshop.id]!.id] = data.fame.tiers[2]!.min;
      s.tools.owned.push('tool.forge.small');
      s.tools.equipped[data.toolById['tool.forge.small']!.slot] = 'tool.forge.small';
      for (const id of ['ore.iron', 'ore.coal', 'ore.silver']) addToInventory(s.inventory, id, 12);
    },
  },
  // 내 요리(M9-20a): 여러 맛의 재료를 갖춘 부뚜막
  own: {
    place: 'place.kitchen',
    prepare(s, data) {
      s.player.gradeId = 'grade.g5';
      s.stats[RECORD.earned] = 100_000;
      for (const { items } of data.cooking.own.tastes)
        for (const id of items.slice(0, 3)) addToInventory(s.inventory, id, 3);
      s.kitchen.tasted = data.cooking.own.tastes.slice(0, 4).map((x) => x.items[0]!);
    },
  },
  // 먹으면 바뀌는 몸(M9-107): 재료가 넉넉한 부뚜막. 이웃이 다 나온 맑은 저녁이라 바뀐 몸으로 나가 볼 수 있다
  body: {
    place: 'place.kitchen',
    prepare(s, data) {
      PRESETS.neighbors!.prepare(s, data);
      s.player.gradeId = 'grade.g5';
      for (const { items, body } of data.cooking.own.tastes)
        if (body) addToInventory(s.inventory, items[0]!, 9);
      if (s.pets.owned.length === 0) addPet(s, data, 'pet.puppy', { exp: 0, locked: true });
    },
  },
  // 이름난 요리사의 부뚜막. 비법 쪽지 몇 장과 재료가 있고, 두 그릇을 먹을 수 있다
  cook: {
    place: 'place.kitchen',
    prepare(s, data) {
      s.player.gradeId = 'grade.g5';
      s.stats[RECORD.earned] = 100_000;
      s.fame.points[data.fameByCategory.meal!.id] = data.fame.tiers[1]!.min;
      const { secrets } = data.cooking;
      secrets.slice(0, 8).forEach((x, i) => {
        if (i < 5) s.stats[`recipe.${x.item}`] = i < 3 ? 7 : 3;
        for (const id of x.items) addToInventory(s.inventory, id, 1);
      });
      // 앞의 둘은 이미 끓여 본 것이라 알아서 끓일 수 있다
      for (const x of secrets.slice(0, 2)) s.kitchen.known[x.item] = x.tier;
      // 눈꽃 불로초를 넣으면 하늘 상이 된다(M8-11a)
      for (const id of [
        'fish.lantern_squid',
        'fish.squid',
        'fish.silver_hairtail',
        'herb.snow_elixir',
      ])
        addToInventory(s.inventory, id, 1);
    },
  },
  // 전설 펫의 알 넷과 갓 지은 음식(M8-06c). 앞의 셋은 두 그릇씩 먹어서 한 그릇이면 깨어난다
  egg: {
    place: 'place.kitchen',
    prepare(s, data) {
      s.player.gradeId = 'grade.g5';
      s.stats[RECORD.earned] = 100_000;
      s.self.xp = xpForLevel(data, 40);
      const eggs = data.pets.pets.flatMap((p) =>
        p.from?.egg && p.rarity === 'legend' ? [{ id: p.id, ...p.from }] : [],
      );
      eggs.forEach(({ id, egg }, i) => {
        addToInventory(s.inventory, egg!, 1);
        if (i < 3) s.pets.gifts[id] = data.pets.promote.bowls - 1;
      });
      for (const id of ['meal.sea_stew', 'meal.herb_soup', 'meal.herb_bibim'])
        addToInventory(s.inventory, id, 3, 0, 1);
    },
  },
  // 초전설 펫 넷(M8-06d). 앞의 둘(불새·하늘 고래)이 곁에서 걷고, 마당에서 골라 바꾼다. 알 하나는 한 그릇이면 깨어난다
  mythic: {
    place: 'place.yard',
    prepare(s, data) {
      s.player.gradeId = 'grade.g5';
      s.stats[RECORD.earned] = 100_000;
      s.pets.yard = 2;
      s.self.xp = xpForLevel(data, 60);
      s.pets.essence = { mythic: 1 };
      const kinds = ['pet.firebird', 'pet.sky_whale', 'pet.moon_rabbit', 'pet.sky_horse'];
      kinds.forEach((id, i) =>
        addPet(s, data, id, { attr: data.pets.attrs[i]!.id, exp: xpForLevel(data, 100) }),
      );
      s.pets.gifts['pet.sky_horse'] = data.pets.promote.bowls - 1;
      addToInventory(s.inventory, 'loot.egg_sky_horse', 1);
      addToInventory(s.inventory, 'meal.sea_stew', 3, 0, 1);
    },
  },
  // 새끼 용(M8-06e): 마당에서 힘과 용 울음을 본다. 마을 문·나루·이정표 돌로 하늘길도 간다
  dragon: {
    place: 'place.yard',
    prepare(s, data) {
      s.player.gradeId = 'grade.g5';
      s.stats[RECORD.earned] = 100_000;
      s.pets.yard = 2;
      s.self.xp = xpForLevel(data, 65);
      for (const id of FINALS) s.fields.doors[id] = 1;
      addPet(s, data, 'pet.baby_dragon', { attr: 'light', exp: xpForLevel(data, 100) });
      addPet(s, data, 'pet.firebird', { attr: 'wind', exp: xpForLevel(data, 100) });
    },
  },
  // 거의 다 채운 전설 장부(M8-06e). `ledger.full`은 다 채운 마을의 비석과 황금 장부
  ledger: { place: 'place.home', prepare: (s, data) => fillLedger(s, data, false) },
  'ledger.full': { place: 'place.home', prepare: (s, data) => fillLedger(s, data, true) },
  // 용의 알과 바칠 것 다섯, 천하일미 한 그릇이 있는 부뚜막(M8-06e)
  'dragon.egg': {
    place: 'place.kitchen',
    prepare(s, data) {
      s.player.gradeId = 'grade.g5';
      s.stats[RECORD.earned] = 100_000;
      s.self.xp = xpForLevel(data, 65);
      const { from, soar } = data.petById['pet.baby_dragon']!;
      for (const id of [from!.egg!, ...soar!.offer]) addToInventory(s.inventory, id, 1);
      addToInventory(s.inventory, 'meal.sea_stew', 1, 0, 1);
      addToInventory(s.inventory, 'meal.herb_soup', 1, 0, soar!.tier);
    },
  },
  // 최종 보스를 이긴 이튿날, 비 오는 물빛나루. 장터의 모닥불, 고갯길의 돌등, 집의 기념물이 보인다
  bonfire: {
    place: 'place.home',
    prepare(s, data) {
      s.player.gradeId = 'grade.g5';
      while (weatherOn(data, s.meta, s.clock.day).id !== 'weather.rain') s.clock.day += 1;
      for (const id of FINALS) s.fields.doors[id] = s.clock.day - 1;
    },
  },
  // 최종 보스들의 전설 재료를 들고 선 섬 대장간. 전설 장비를 벼려 본다
  legend: {
    place: 'place.isl_smith',
    prepare(s) {
      s.player.gradeId = 'grade.g5';
      s.player.regionId = 'region.meonmul';
      s.player.money = 900_000;
      s.explore['trail.grotto'] = { ...NEW_TRAIL, wins: 1 };
      for (const id of FINALS) s.fields.doors[id] = s.clock.day - 1;
      for (const [itemId, qty] of [
        ['loot.coal_heart', 4],
        ['loot.mist_silk', 4],
        ['loot.moth_dust', 4],
        ['loot.thunder_bead', 4],
        ['loot.moon_fang', 4],
        ['loot.shadow_plume', 4],
        ['loot.dragon_scale', 5],
        ['loot.snowflake', 4],
        ['loot.icicle', 10],
        ['loot.eel_skin', 4],
        ['loot.legend_shard', 4],
        ['loot.ember_tail', 4],
        ['ware.steel', 60],
      ] as const)
        addToInventory(s.inventory, itemId, qty);
    },
  },
  // 해 먹는 어둠을 이긴 뒤(M8-11a): 해와 달이 함께 뜬 섬에서 해 조각으로 전설 장비를 더 두드린다
  sun: {
    place: 'place.isl_smith',
    prepare(s, data) {
      PRESETS.awaken!.prepare(s, data);
      s.fields.abyss = 100;
      s.stats[LORD_STAT] = 1;
      addToInventory(s.inventory, data.abyss.lord.prize, 5);
      for (const x of data.tools)
        if (s.tools.owned.includes(x.id)) s.gear.plus[x.id] = maxPlus(data);
    },
  },
  // 초전설 재료 다섯을 들고, 다 벼려 둔 전설 장비 앞에 선 섬 대장간(M8-06d)
  awaken: {
    place: 'place.isl_smith',
    prepare(s, data) {
      PRESETS.legend!.prepare(s, data);
      for (const x of data.tools) {
        if (!x.awake) continue;
        s.tools.owned.push(x.id);
        s.tools.equipped[x.slot] = x.id;
      }
      for (const x of awakenItems(data)) addToInventory(s.inventory, x.id, 1);
    },
  },
  // 하늘 나루: 다 지은 구름섬(sky.full)과, 큰장을 짓고 돈이 넘쳐 이제 첫 다리를 놓을 사업소(sky)
  'sky.full': {
    place: 'place.sky_market',
    prepare(s, data) {
      PRESETS.sky!.prepare(s, data);
      for (const p of data.works.projects)
        s.works.projects[p.id] = {
          paid: p.money,
          items: Object.fromEntries(p.needs.map((n, i) => [i, n.qty])),
          startedDay: 1 - p.days,
        };
      for (const { id } of data.pets.pets.slice(0, 3)) addPet(s, data, id);
      addToInventory(s.inventory, 'fish.moon_bream', 60);
    },
  },
  sky: {
    place: 'place.works',
    prepare(s, data) {
      s.player.gradeId = data.grades.at(-1)!.id;
      s.player.money = 20_000_000;
      s.stats[RECORD.earned] = 5_000_000;
      const grand = data.works.projects.find((p) => p.finale)!;
      s.works.projects[grand.id] = {
        paid: grand.money,
        items: Object.fromEntries(grand.needs.map((n, i) => [i, n.qty])),
        startedDay: 1 - grand.days,
      };
    },
  },
  // 큰 장날의 무대(M8-04): 초전설 동료가 있어 명인들도 와 있다
  fairday: {
    place: 'place.fair',
    prepare(s, data) {
      s.player.gradeId = 'grade.g5';
      s.clock.day = data.game.calendar.seasonLength * 2;
      s.self.xp = xpForLevel(data, 30);
      for (const id of ['pet.firebird', 'pet.dog']) if (data.petById[id]) addPet(s, data, id);
      s.kitchen.meal = { day: s.clock.day, itemId: 'meal.grilled_fish', tier: 0 };
    },
  },
  // 장날의 상과 사냥 기념물을 놓아 볼 방(M8-04)
  room: {
    place: 'place.home',
    prepare(s, data) {
      s.player.gradeId = 'grade.g5';
      s.player.money = 5_000_000;
      for (const id of FINALS) s.fields.doors[id] = 1;
      for (const { id } of [...data.fair.contests, ...data.fair.masters]) s.fair.wins[id] = 1;
      for (const id of ['pet.cat', 'pet.puppy', 'pet.mole'])
        if (data.petById[id]) addPet(s, data, id);
      s.pets.with = bestTeam(s, data);
      s.fair.own = ['decor.cushion', 'decor.lantern', 'decor.plant'];
      s.home.put = {
        'prize.scale': [1, 0],
        'prize.belt': [3, 0],
        'prize.ladle': [1, 4],
        'prize.ox': [5, 3],
        'prize.boat': [5, 5],
        'decor.cushion': [6, 4],
      };
      for (const { items } of data.fair.home)
        for (const { item, qty } of items) addToInventory(s.inventory, item, qty);
      // 친한 이웃이 놀러 온 날로 맞춘다
      s.neighbors['neighbor.dallae'] = { step: 1, heard: 1, day: 1, bond: 5, told: 0, shown: [] };
      while (!homeGuest(s, data)) s.clock.day += 1;
    },
  },
  // 이야기를 들려줄 일꾼이 있는 일꾼 쉼터(M9-30f)
  crew: {
    place: 'place.workers',
    prepare(s) {
      s.player.gradeId = 'grade.g5';
      s.player.money = 300_000;
      s.workers.crew = [
        ['worksite.fishery', 'crew.p01', 26, 2],
        ['worksite.fishery', 'crew.p05', 5, 0],
        ['worksite.field', 'crew.p09', 13, 1],
      ].map(([siteId, who, days, heard], i) => ({
        id: i + 1,
        siteId: siteId as string,
        who: who as string,
        days: days as number,
        heard: heard as number,
      }));
      s.workers.nextId = 4;
    },
  },
  // 창고에 물건이 있는 장돌뱅이. 수레 터 창이 열린 채(M9-84)
  haul: {
    place: 'place.cart',
    prepare(s, data) {
      haulGoods(s, data);
      const own = addPet(s, data, 'pet.puppy', { exp: xpForLevel(data, 12) });
      s.pets.with = [own.no];
    },
  },
  // 셋째 날 저녁, 집 앞. 원님 댁 담 위에서 누가 부른다(M9-91)
  folk: {
    place: '',
    prepare(s) {
      s.player.gradeId = 'grade.g1';
      s.player.money = 300;
      s.clock.day = folkData.wall.fromDay;
      s.clock.hour = folkData.wall.hour + 1;
    },
  },
  // 둘째 날, 넉살이 부른다. 좌판을 들고 튀는 그날(M9-111)
  'folk.stall': {
    place: '',
    visit: folkData.stall.neighbor,
    prepare(s) {
      s.player.money = 60;
      s.clock.day = folkData.stall.fromDay;
    },
  },
  // 그날에서 이틀 뒤 저녁, 넉살이 할머니 장부를 들고 왔다
  'folk.page': {
    place: '',
    visit: folkData.stall.neighbor,
    prepare(s) {
      const { id, fromDay, rest, hour } = folkData.stall;
      s.player.money = 300;
      s.clock.day = fromDay + rest;
      s.clock.hour = hour;
      s.folk.who[id] = { step: 1, day: fromDay, put: 0 };
      s.folk.who[folkData.wall.id] = { step: 1, day: 3, put: 0 };
      s.folk.tales[STALL_TALE] = { day: fromDay, won: true };
    },
  },
  // 다 우스워진 넉살의 좌판과 장터에 걸린 그림
  'folk.silly': {
    place: '',
    prepare(s) {
      const { id, silly } = folkData.stall;
      s.player.gradeId = 'grade.g2';
      s.player.money = 3000;
      s.clock.day = 3 + silly;
      s.folk.who[id] = { step: 2, day: 5, put: 0 };
      s.folk.tales[STALL_TALE] = { day: 2, won: true };
      s.folk.pages[FIRST_PAGE] = { day: 5, mine: false, seen: [] };
    },
  },
  // 우두머리 셋을 이기고 돌아온 마을 대장간. 넋 셋이 단지에서 덜컹거린다(M9-105)
  smithy: {
    place: 'place.smith',
    prepare(s, data) {
      s.player.gradeId = 'grade.g5';
      s.player.money = 50_000;
      for (const x of data.gear.souls) s.fields.doors[x.door] = 1;
      for (const style of ['style.club', 'style.spear', 'style.sword']) {
        const { id, slot } = data.tools.find((x) => x.style === style && x.tier === 2)!;
        s.tools.owned.push(id);
        s.tools.equipped[slot] = id;
      }
    },
  },
  // 첫날 낮, 장터의 넉살 앞과 공방 마당의 대패 앞(M9-82)
  rival: { place: '', visit: 'neighbor.daepae', prepare: rookie },
  'rival.2': { place: '', visit: 'neighbor.neoksal', prepare: rookie },
  // 나루 낚시에서 꼭 물이 검어지는 날(M9-83): 처음 만나는 작은 놈, 터줏대감, 놀러 온 터줏대감, 그 아우
  drag: { place: 'place.dock', prepare: troubled(0) },
  'drag.2': { place: 'place.dock', prepare: troubled(2, { met: 2 }) },
  'drag.3': { place: 'place.dock', prepare: troubled(3, { met: 3 }) },
  'drag.4': { place: 'place.dock', prepare: troubled(3, { met: 4, visit: 1, sore: 1 }) },
  // 대패를 두 번 이기고 며칠 쉰 날. 통나무 셋 판
  'rival.3': {
    place: '',
    visit: 'neighbor.daepae',
    prepare(s) {
      rookie(s);
      s.clock.day = 20;
      s.stats['rivals.daepae'] = 2;
      s.stats['rivals.neoksal'] = 1;
      s.folk.who['rivals.daepae'] = { step: 2, day: 8, put: 0 };
      s.folk.who['rivals.neoksal'] = { step: 1, day: 8, put: 0 };
    },
  },
  // 넉살을 한 번 이기고 좌판을 편다. "안 팔아!"를 할 수 있다
  'rival.4': {
    place: 'place.stall',
    prepare(s) {
      s.stats['rivals.neoksal'] = 1;
      for (const id of ['fish.red_seabream', 'ore.gold', 'fish.rockfish'])
        addToInventory(s.inventory, id, 8);
    },
  },
  // 달구지와 펫 둘. 숲 셋을 지나 솔재까지 간다
  'haul.pet': {
    place: 'place.cart',
    prepare(s, data) {
      haulGoods(s, data);
      s.player.gradeId = 'grade.g6';
      s.tools.owned.push('tool.carrier.cart', 'tool.vehicle.handcart', 'tool.vehicle.oxcart');
      s.explore['trail.grotto'] = { trips: 1, best: 4, dry: 0, wins: 1, tired: 0 };
      s.pets.with = (['pet.goat', 'pet.badger'] as const).map((kind) => {
        const own = addPet(s, data, kind, { exp: xpForLevel(data, 20) });
        own.cap = 3;
        return own.no;
      });
    },
  },
  // 솔재에서 전설 펫 하나와 나루로 되돌아온다. 끌던 녀석이 도적까지 쫓는다
  'haul.back': {
    place: 'place.sol_cart',
    prepare(s, data) {
      haulGoods(s, data);
      s.player.gradeId = 'grade.g6';
      s.player.regionId = 'region.soljae';
      s.tools.owned.push('tool.vehicle.handcart');
      s.stats['cart.last'] = 2;
      const own = addPet(s, data, 'pet.charcoal_pig', { exp: 0 });
      s.pets.with = [own.no];
    },
  },
  // 다 지은 큰장. 여섯 자리에 장사꾼이 앉아 있다(M9-30f)
  grand: {
    place: 'place.grand',
    prepare(s, data) {
      s.player.gradeId = 'grade.g6';
      s.player.money = 500_000;
      s.clock.day = 70;
      s.flags[ENDING_FLAG] = true;
      const { finale } = { finale: data.works.projects.find((p) => p.finale)! };
      s.works.projects[finale.id] = { paid: finale.money, items: {}, startedDay: 50 };
      s.trade.stalls = ['yeot', 'tteok', 'soup', null, 'clown', 'book', 'bowl', null];
      s.trade.found = ['clown+yeot', 'tteok+yeot', 'bowl+soup', 'book+clown'];
    },
  },
  // 지점 둘과 일꾼·이웃이 있는 상단(M9-30f)
  house: {
    place: 'place.road',
    prepare(s, data) {
      s.player.gradeId = 'grade.g6';
      s.player.money = 500_000;
      const { hearts } = data.neighbors.bond;
      for (const id of ['neighbor.moru', 'neighbor.dallae'])
        s.neighbors[id] = { ...NEW_NEIGHBOR, bond: hearts[3]! };
      s.workers.crew = [{ id: 1, siteId: 'worksite.fishery', who: 'crew.p02', days: 32, heard: 3 }];
      s.workers.nextId = 2;
      s.trade.branches['region.soljae'] = { head: { neighbor: 'neighbor.moru' }, sold: 8200 };
      addToInventory(s.inventory, 'fish.mackerel', 25);
      addToInventory(s.inventory, 'crop.cucumber', 12);
      seePrices(s, data, 'region.soljae');
      putPrefill('travel', 'house');
    },
  },
  // 이웃 가게에 밑천을 댄 마을(M9-30f). 주막 앞에서 시작한다
  backed: {
    place: 'place.inn',
    prepare(s, data) {
      s.player.gradeId = 'grade.g5';
      s.player.money = 500_000;
      for (const n of data.neighbors.people)
        s.neighbors[n.id] = {
          ...NEW_NEIGHBOR,
          step: n.favors.length,
          heard: n.favors.length,
          told: data.neighbors.bond.hearts.length,
          bond: data.neighbors.bond.hearts[4]!,
        };
      s.trade.backed = {
        'neighbor.dallae': 3,
        'neighbor.moru': 1,
        'neighbor.daepae': 2,
        'neighbor.neoksal': 3,
        'neighbor.noeul': 3,
      };
    },
  },
  // 과일이 달린 나무 둘, 짐승 셋, 벌통 하나가 있는 뒤뜰(M9-30e)
  grove: {
    place: 'place.farm',
    prepare(s, data) {
      s.player.money = 60_000;
      s.stats[RECORD.earned] = 60_000;
      // 가을이 무르익은 날
      const day = (s.clock.day = data.game.calendar.seasonLength * 2 + 8);
      const since = day - 3;
      s.grove = {
        trees: [
          { kind: 'tree.apple', since, grown: 20, graft: null },
          { kind: 'tree.persimmon', since, grown: 20, graft: null },
          null,
          { kind: 'tree.plum', since: day + 2, grown: day + 2, graft: null },
        ],
        animals: [
          ['animal.hen', '콩떡', 88],
          ['animal.goat', '몽실', 38],
          ['animal.cow', '보리', 58],
        ].map(([kind, name, love], i) => ({
          id: i + 1,
          kind: kind as string,
          name: name as string,
          love: love as number,
          since,
          made: 0,
          stroked: 0,
          fed: 0,
          known: false,
        })),
        nextId: 4,
        hives: [{ flower: 'flower.buckwheat', since: day - 6 }],
      };
      for (const c of data.farm.crops) addToInventory(s.inventory, c.item, 3);
      putPrefill('farm', 'grove');
    },
  },
  // 방패 다섯, 무기 갈래, 전설 둘이 있는 대장간(M9-20b)
  arms: {
    place: 'place.isl_smith',
    prepare(s, data) {
      s.player.gradeId = 'grade.g5';
      s.player.money = 5_000_000;
      s.player.regionId = 'region.meonmul';
      const { slot, tier } = data.gear.fuse;
      const tools = data.tools.filter((x) => x.slot === slot && x.tier === tier && !x.deprecated);
      s.tools.owned.push(...tools.slice(0, 3).map((x) => x.id), 'tool.shield.wood');
      s.tools.equipped[slot] = tools[0]!.id;
      s.gear.skill = { 'path.sword_quick': 60, 'path.spear_tip': 150 };
    },
  },
  // 일옷 일곱 벌을 파는 도구점. 어부 옷은 이미 입었다(M9-20b)
  wear: {
    place: 'place.tools',
    prepare(s) {
      s.player.gradeId = 'grade.g5';
      s.player.money = 200_000;
      s.fields.doors['door.bandit_chief'] = s.clock.day;
      s.outfit.guises = ['bandit'];
      s.outfit.owned = ['hat', 'top', 'feet'].map((x) => `wear.fisher/${x}`);
      s.outfit.worn = { hat: 'wear.fisher', top: 'wear.fisher', feet: 'wear.fisher' };
    },
  },
  // 다섯 문을 잇달아 이겨 얻은 무지개 옷. 집 거울에서 입고 벗는다
  robe: {
    place: 'place.home',
    prepare(s) {
      s.stats[TRIAL_STAT.wins] = 1;
      s.stats[TRIAL_STAT.best] = 12;
      s.stats[TRIAL_STAT.robe] = 1;
    },
  },
  // 바닷길이 열린 날의 섬. 해녀 명인이라 푸른 바다 심장의 문이 반드시 있다(M8-06d)
  searoad: {
    place: 'place.isl_searoad',
    prepare(s, data) {
      PRESETS.legend!.prepare(s, data);
      // 캔 것을 담을 자리를 비워 둔다
      s.inventory = [];
      const def = data.legendById['legend.sea_heart']!;
      s.fame.points[data.fameByJob[def.job]!.id] = 1_000_000;
      s.legends.clues[def.id] = [0, 1, 2, 3];
      s.legends.misses[def.id] = 9;
      while (!isLegendTime(s, data, def, s.clock.day)) s.clock.day += 1;
      const suit = data.tools.find((x) => x.slot === data.jobs.dive.toolSlot && x.tier === 4)!;
      s.tools.owned.push(suit.id);
      s.tools.equipped[suit.slot] = suit.id;
    },
  },
  // 닳은 칼과 망가진 갑옷을 들고 선 솔재 대장간. 화덕이 있어 직접 벼려 볼 수도 있다
  repair: {
    place: 'place.sol_smith',
    prepare(s, data) {
      s.player.gradeId = 'grade.g5';
      s.player.regionId = 'region.soljae';
      const weapon = 'tool.weapon.sword4';
      const armor = 'tool.armor.vest4';
      for (const id of [
        'tool.weapon.sword1',
        'tool.armor.vest1',
        weapon,
        armor,
        'tool.forge.small',
      ]) {
        s.tools.owned.push(id);
        s.tools.equipped[data.toolById[id]!.slot] = id;
      }
      s.gear.wear = { [weapon]: 66, [armor]: 100 };
      s.gear.plus = { [weapon]: 2, [armor]: 1 };
      for (const [itemId, qty] of [
        ['ware.steel', 8],
        ['ore.silver', 10],
        ['loot.moss', 12],
      ] as const)
        addToInventory(s.inventory, itemId, qty);
    },
  },
};

/** `?try=today.<이름>`: 그 오늘의 일이 있는 날(M9-30g) */
const today = (name: string, data: GameData): Preset => ({
  place: '',
  prepare(s) {
    const id = name.replace('today.', 'happening.');
    const { seasons, seasonLength } = data.game.calendar;
    const season = seasons.findIndex((x) => x.id === data.happeningById[id]?.season);
    s.clock.day = Math.max(0, season) * seasonLength + 5;
    s.happening = { ...NO_HAPPENING, id };
  },
});

/** `?try=affair.<이름>[.<단계>]`: 그 이어지는 사건의 앞(M9-30h). 드는 물건은 넉넉히 준다 */
const affair = (name: string, data: GameData): Preset => ({
  place: '',
  prepare(s) {
    const [, id, step] = name.split('.');
    const def = data.affairs.list.find((a) => a.id === `affair.${id}`) ?? data.affairs.list[0]!;
    s.affair = { id: def.id, step: step ?? def.start, day: s.clock.day, ended: {} };
    for (const { picks } of Object.values(def.steps))
      for (const { give } of picks) if (give) addToInventory(s.inventory, give.item, give.qty);
  },
});

/** `?try=note.<이름>`: 그 쪽지를 지닌 채(M9-30i). `?try=note`는 병이 떠내려온 바닷가 */
const noteTry = (name: string, data: GameData): Preset => ({
  place: '',
  prepare(s) {
    const { riddles, pictures } = data.notes;
    const got = [...riddles, ...pictures].find((n) => n.id === name);
    s.note = { id: got?.id ?? pictures[0]!.id, held: !!got, day: s.clock.day, found: [] };
    s.happening = { ...NO_HAPPENING };
  },
});

/** `?try=night`: 도깨비 야시장이 서는 밤(M9-30i) */
const nightTry: Preset = {
  place: 'place.home',
  prepare(s, data) {
    while (!isNightOn(data, s.meta.seed, s.clock.day)) s.clock.day += 1;
    for (const id of data.night.wants) addToInventory(s.inventory, id, 8);
  },
};

/** `?try=fete.<blossom|river|moon|fire>`: 그 명절날의 마을, `?try=birthday.<이웃>`: 그 이웃의 생일(M9-40c) */
const feteTry = (name: string, data: GameData): Preset => {
  const [what, id] = name.split('.');
  const { list, birthdays } = data.fete;
  const cake = what === 'birthday';
  const at = cake
    ? (birthdays.find((b) => b.id === `neighbor.${id}`) ?? birthdays[0]!)
    : (list.find((f) => f.kind === id) ?? list[0]!);
  return {
    place: cake ? '' : 'place.fair',
    ...(cake && { visit: at.id }),
    prepare(s) {
      const { seasons, seasonLength } = data.game.calendar;
      s.clock.day = seasons.findIndex((x) => x.id === at.season) * seasonLength + at.day;
      s.happening = { ...NO_HAPPENING };
      for (const pet of ['pet.puppy', 'pet.otter']) if (data.petById[pet]) addPet(s, data, pet);
      if (!cake) return;
      const def = data.neighborById[at.id]!;
      s.player.regionId = def.region;
      s.neighbors[def.id] = { ...NEW_NEIGHBOR, shown: [], heard: 1 };
      for (const x of data.items.filter((i) => def.loves.includes(i.category)).slice(0, 2))
        addToInventory(s.inventory, x.id, 2);
    },
  };
};

/** `?try=big.<typhoon|drought|harvest>[.now|.after]`: 큰 날씨가 다가온·온·지나간 마을(M9-50a) */
const bigTry = (name: string, data: GameData): Preset => {
  const [, id, when] = name.split('.');
  return {
    place: '',
    prepare(s) {
      const { kinds, lead } = data.world.big;
      const want = kinds.find((k) => k.id === `big.${id}`) ?? kinds[0]!;
      const { seasons } = data.game.calendar;
      let nth = seasons.findIndex((x) => x.id === want.season);
      let found = bigOfSeason(data, s.meta.seed, nth);
      while (found?.def.id !== want.id)
        found = bigOfSeason(data, s.meta.seed, (nth += seasons.length));
      s.clock.day = found.start + (when === 'now' ? 0 : when === 'after' ? want.days : -(lead - 1));
      if (when) s.diary.ready[want.id] = found.start;
      s.happening = { ...NO_HAPPENING };
    },
  };
};
/** `?try=court`: 원님 자리, `?try=court.<다툼>`: 그 다툼부터, `?try=court.pick`: 철마다 하나 고르기, `?try=court.all`: 다 서 있는 마을(M9-40h) */
const courtTry = (name: string): Preset => {
  const id = name.split('.')[1];
  return {
    place: id?.startsWith('all') ? '' : 'place.hall',
    prepare(s, data) {
      s.player.reputation = 30;
      s.clock.day = id === 'pick' ? data.game.calendar.seasonLength + 1 : 20;
      s.happening = { ...NO_HAPPENING };
      if (id === 'pick') s.player.reputation = 0;
      else if (id === 'all' || id === 'all2') {
        s.clock.day = 25;
        for (const p of data.court.picks)
          s.court.picks[p.id] = { to: id === 'all' ? 0 : 1, day: 1 };
        for (const r of data.court.rules) s.court.rules[r.id] = r.options[id === 'all' ? 0 : 1]!;
      } else if (id)
        for (const c of CASES)
          if (c.id !== `suit.${id}`) s.court.cases[c.id] = { way: 2, right: true };
    },
  };
};

function haulGoods(s: GameState, data: GameData) {
  s.player.gradeId = 'grade.g3';
  s.stats['cart.last'] = 0;
  for (const [id, n] of [
    ['fish.mackerel', 60],
    ['crop.cucumber', 40],
    ['wood.pine', 30],
  ] as const)
    if (data.itemById[id]) addToInventory(s.inventory, id, n);
}

/** 갓 온 첫날의 장돌뱅이 */
function rookie(s: GameState) {
  s.player.gradeId = 'grade.g1';
  s.player.money = 200;
  s.clock.day = 1;
}

/** 벌써 바뀐 몸으로 마을에 선다: `?try=body.puff` */
const bodyTry = (id: string): Preset => ({
  place: '',
  prepare(s, data) {
    PRESETS.body!.prepare(s, data);
    s.kitchen.body = { day: s.clock.day, id: BODY_IDS.find((b) => id.endsWith(b)) ?? 'dough' };
  },
});

/** 달래와 저녁의 일(M9-76). 그날 저녁, 쓸 것을 들고 주막 창이 열린 채. after = 다 마친 뒤 달래 앞 */
const eveTry = (id: string): Preset => {
  const { eves, neighbor, place, hour, fromDay } = togetherData;
  const at = eves.findIndex((e) => id.endsWith(e.id));
  const after = id.endsWith('after');
  const now = after ? eves.length : Math.max(0, at);
  return {
    place: after ? '' : place,
    ...(after && { visit: neighbor }),
    prepare(s, data) {
      s.player.gradeId = 'grade.g1';
      s.player.money = 300;
      s.clock.day = fromDay + now;
      s.clock.hour = eves[now]?.morning ? 9 : hour;
      s.neighbors[neighbor] = { step: 1, heard: 2, day: 1, bond: 5, told: 0, shown: [] };
      eves.slice(0, now).forEach((e, i) => (s.together.done[e.id] = fromDay + i));
      if (now > 3) s.fields.doors['door.boar'] = fromDay + now;
      const needs = eves[now]?.needs;
      if (needs) addToInventory(s.inventory, needs.items[0]!, needs.qty);
      const pup = addPet(s, data, 'pet.puppy', { exp: xpForLevel(data, 5) });
      pup.hp = 0.3;
      s.pets.with = [pup.no];
      if (now <= 4) return;
      pup.form = 1;
      s.together.grown = fromDay + 4;
      if (now > eves.findIndex((e) => e.id === 'sign')) s.together.sign = 1;
      // 비 새는 밤은 사흘을 다 기다린 날
      s.clock.day += eves[now]?.rain ?? 0;
    },
  };
};

/** 쓰러지는 날(M9-76d). `?try=fell` 한 대 맞으면 쓰러진다 · `.back` 이튿날 그 숲에서 되찾기 · `.inn` 그날 저녁 주막 */
const fellTry = (id: string): Preset => ({
  place: id.endsWith('inn') ? togetherData.place : '',
  prepare(s, data) {
    const gate = data.fieldById['field.bamboo']!;
    const back = id.endsWith('back');
    const inn = id.endsWith('inn');
    s.player.gradeId = 'grade.g2';
    s.player.money = 300;
    s.clock.day = back ? 4 : 3;
    s.neighbors[togetherData.neighbor] = {
      step: 1,
      heard: 2,
      day: 1,
      bond: 5,
      told: 0,
      shown: [],
    };
    s.tools.owned.push('tool.weapon.sword1');
    s.tools.equipped[data.jobs.explore.toolSlot] = 'tool.weapon.sword1';
    const pup = addPet(s, data, 'pet.puppy', { exp: xpForLevel(data, 3) });
    s.pets.with = [pup.no];
    const bag = { 'herb.bellflower': 3, 'herb.pine_nut': 2 };
    if (back || inn) {
      s.together.carried = 3;
      s.fields.bundles = [{ no: 1, field: gate.id, at: [480, 1150], day: 3, bag, haul: [] }];
    }
    if (inn) {
      s.clock.hour = togetherData.hour;
      return;
    }
    const to = { type: 'field/enter' as const, to: gate.id, foods: [], bombs: 0 };
    Object.assign(s, structuredClone(reduce(s, to, data).state));
    if (!back) Object.assign(s.fields.out!, { hp: 1, bag });
  },
});

export function TryVillage({ data, fieldId }: { data: GameData; fieldId: string | null }) {
  const preset =
    PRESETS[fieldId ?? ''] ??
    (fieldId?.startsWith('body.')
      ? bodyTry(fieldId)
      : fieldId?.startsWith('big')
        ? bigTry(fieldId, data)
        : /^(fete|birthday)/.test(fieldId ?? '')
          ? feteTry(fieldId!, data)
          : fieldId?.startsWith('court')
            ? courtTry(fieldId)
            : fieldId?.startsWith('fell')
              ? fellTry(fieldId)
              : fieldId?.startsWith('eve')
                ? eveTry(fieldId)
                : fieldId === 'night'
                  ? nightTry
                  : (fieldId?.startsWith('affair.')
                      ? affair
                      : fieldId?.startsWith('note')
                        ? noteTry
                        : today)(fieldId ?? '', data));
  const context = useMemo(() => {
    const make = () => {
      const seed = seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!);
      const s = structuredClone(createInitialState(data, { seed, now: 0 }));
      s.player.gradeId = 'grade.g3';
      s.player.money = 30_000;
      s.clock.day = 30;
      // 넉살의 부름이 다른 맛보기에 끼어들지 않게 마친 것으로 둔다(M9-111)
      if (!fieldId?.startsWith('folk.'))
        s.folk.who[folkData.stall.id] = { step: 2, day: 1, put: 0 };
      preset.prepare(s, data);
      return s;
    };
    const store = createMemoryStore();
    return {
      game: createGameStore(data, make()),
      data,
      store,
      storageOk: true,
      createNewGame: make,
    };
  }, []);
  useEffect(() => installTestHooks(context.game), []);
  useEffect(() => {
    if (preset.place) open({ kind: 'at', placeId: preset.place });
    const { visit } = preset;
    if (!visit) return;
    const id = setTimeout(() => walkWorldTo(neighborGoal(visit)), 900);
    return () => clearTimeout(id);
  }, []);
  return (
    <GameContext.Provider value={context}>
      <Village storageOk firstRun={false} />
    </GameContext.Provider>
  );
}
