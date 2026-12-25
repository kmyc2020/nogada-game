/**
 * E2E에서 쓰는 게임 데이터. Playwright(Node)는 JSON import에 속성이 필요해 src/data/raw.ts를 못 쓰므로
 * 같은 파일들을 직접 읽어 같은 검증을 거친다.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { RawGameData } from '../../src/data/schema';
import { formatIssues, validateGameData, type GameData } from '../../src/data/validate';

const read = (name: string): unknown =>
  JSON.parse(
    readFileSync(fileURLToPath(new URL(`../../src/data/${name}`, import.meta.url)), 'utf8'),
  );

function load(): GameData {
  // 형을 적어 두면 새 데이터 파일을 빠뜨렸을 때 타입 검사에서 걸린다
  const raw: RawGameData = {
    game: read('game.json'),
    items: read('items.json'),
    regions: read('regions.json'),
    grades: read('grades.json'),
    tools: read('tools.json'),
    stats: read('stats.json'),
    market: read('market.json'),
    bank: read('bank.json'),
    world: read('world.json'),
    quests: read('quests.json'),
    reputation: read('reputation.json'),
    mastery: read('mastery.json'),
    farm: read('farm.json'),
    shop: read('shop.json'),
    workers: read('workers.json'),
    works: read('works.json'),
    happenings: read('happenings.json'),
    neighbors: read('neighbors.json'),
    cooking: read('cooking.json'),
    fame: read('fame.json'),
    rarity: read('rarity.json'),
    level: read('level.json'),
    legends: read('legends.json'),
    combat: read('combat.json'),
    gear: read('gear.json'),
    pets: read('pets.json'),
    maps: read('maps.json'),
    fields: read('fields.json'),
    abyss: read('abyss.json'),
    fair: read('fair.json'),
    inn: read('inn.json'),
    wanderers: read('wanderers.json'),
    watch: read('watch.json'),
    museum: read('museum.json'),
    exams: read('exams.json'),
    cards: read('cards.json'),
    ring: read('ring.json'),
    tavern: read('tavern.json'),
    feud: read('feud.json'),
    grove: read('grove.json'),
    trade: read('trade.json'),
    affairs: read('affairs.json'),
    notes: read('notes.json'),
    night: read('night.json'),
    fete: read('fete.json'),
    cases: read('cases.json'),
    ways: read('ways.json'),
    court: read('court.json'),
    jobs: {
      fishing: read('jobs/fishing.json'),
      mining: read('jobs/mining.json'),
      carry: read('jobs/carry.json'),
      haggle: read('jobs/haggle.json'),
      farmcare: read('jobs/farmcare.json'),
      workshop: read('jobs/workshop.json'),
      explore: read('jobs/explore.json'),
      dive: read('jobs/dive.json'),
    },
  };
  const r = validateGameData(raw);
  if (!r.ok) throw new Error(formatIssues(r.issues));
  return r.data;
}

export const e2eData = load();
