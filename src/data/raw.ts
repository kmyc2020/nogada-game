/** 콘텐츠 JSON 원본 묶음. 빌드에 포함되므로 런타임 로드 실패가 없다. */
import bank from './bank.json';
import game from './game.json';
import grades from './grades.json';
import items from './items.json';
import fishing from './jobs/fishing.json';
import mining from './jobs/mining.json';
import carry from './jobs/carry.json';
import haggle from './jobs/haggle.json';
import farmcare from './jobs/farmcare.json';
import workshop from './jobs/workshop.json';
import dive from './jobs/dive.json';
import explore from './jobs/explore.json';
import gear from './gear.json';
import pets from './pets.json';
import market from './market.json';
import regions from './regions.json';
import stats from './stats.json';
import tools from './tools.json';
import world from './world.json';
import quests from './quests.json';
import reputation from './reputation.json';
import mastery from './mastery.json';
import farm from './farm.json';
import shop from './shop.json';
import workers from './workers.json';
import combat from './combat.json';
import works from './works.json';
import happenings from './happenings.json';
import neighbors from './neighbors.json';
import cooking from './cooking.json';
import rarity from './rarity.json';
import level from './level.json';
import fame from './fame.json';
import legends from './legends.json';
import maps from './maps.json';
import fields from './fields.json';
import abyss from './abyss.json';
import fair from './fair.json';
import inn from './inn.json';
import wanderers from './wanderers.json';
import watch from './watch.json';
import museum from './museum.json';
import exams from './exams.json';
import cards from './cards.json';
import tavern from './tavern.json';
import feud from './feud.json';
import grove from './grove.json';
import trade from './trade.json';
import affairs from './affairs.json';
import notes from './notes.json';
import night from './night.json';
import fete from './fete.json';
import cases from './cases.json';
import ways from './ways.json';
import court from './court.json';
import ring from './ring.json';
import type { RawGameData } from './schema';

export const rawGameData: RawGameData = {
  game,
  items,
  regions,
  grades,
  tools,
  stats,
  market,
  bank,
  world,
  quests,
  reputation,
  mastery,
  farm,
  shop,
  workers,
  combat,
  gear,
  pets,
  works,
  happenings,
  neighbors,
  cooking,
  rarity,
  level,
  fame,
  abyss,
  fair,
  inn,
  wanderers,
  watch,
  museum,
  exams,
  cards,
  tavern,
  feud,
  grove,
  trade,
  affairs,
  notes,
  night,
  fete,
  cases,
  ways,
  court,
  ring,
  legends,
  maps,
  fields,
  jobs: { fishing, mining, carry, haggle, farmcare, workshop, explore, dive },
};
