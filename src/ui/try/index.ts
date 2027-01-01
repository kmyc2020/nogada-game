/** `?try=<이름>`이 여는 맛보기. 새것은 여기에 한 줄 더한다. 첫 화면에는 들지 않는다(main.tsx가 있을 때만 받는다) */
import type { ComponentType } from 'preact';
import type { GameData } from '../../data';

type Try = ComponentType<{ data: GameData; fieldId: string | null }>;

/** 이름이 그대로이거나 `이름.무엇`인 것 */
const TRIES: Record<string, () => Promise<unknown>> = {
  case: () => import('./TryCase').then((m) => m.TryCase),
  diary: () => import('./TryDiary').then((m) => m.TryDiary),
  chore: () => import('./TryChore').then((m) => m.TryChore),
  pal: () => import('./TryPal').then((m) => m.TryPal),
  fair: () => import('./TryFair').then((m) => m.TryFair),
  inn: () => import('./TryInn').then((m) => m.TryInn),
  exam: () => import('./TryExam').then((m) => m.TryExam),
  feud: () => import('./TryFeud').then((m) => m.TryFeud),
  auction: () => import('./TryFeud').then((m) => m.TryFeud),
  tavern: () => import('./TryTavern').then((m) => m.TryTavern),
  shop: () => import('./TryShop').then((m) => m.TryShop),
  cards: () => import('./TryCards').then((m) => m.TryCards),
  watch: () => import('./TryWatch').then((m) => m.TryWatch),
  blade: () => import('./TryBlade').then((m) => m.TryBlade),
  lord: () => import('./TryLord').then((m) => m.TryLord),
  shield: () => import('./TryDuel').then((m) => m.TryDuel),
  path: () => import('./TryDuel').then((m) => m.TryDuel),
  ring: () => import('./TryRing').then((m) => m.TryRing),
  breath: () => import('./TryBreath').then((m) => m.TryBreath),
  ult: () => import('./TryUlt').then((m) => m.TryUlt),
  pack: () => import('./TryPack').then((m) => m.TryPack),
  first: () => import('./TryFirst').then((m) => m.TryFirst),
  grow2: () => import('./TryGrow').then((m) => m.TryGrow),
  cart: () => import('./TryCart').then((m) => m.TryCart),
  wall: () => import('./TryWall').then((m) => m.TryWall),
  wild: () => import('./TryWild').then((m) => m.TryWild),
  horde: () => import('./TryHorde').then((m) => m.TryHorde),
  ice: () => import('./TryIce').then((m) => m.TryIce),
  flick: () => import('./TryFlick').then((m) => m.TryFlick),
  eat: () => import('./TryEat').then((m) => m.TryEat),
  mask: () => import('./TryMask').then((m) => m.TryMask),
  saw: () => import('./TrySaw').then((m) => m.TrySaw),
  brag: () => import('./TryBrag').then((m) => m.TryBrag),
  rod: () => import('./TryRod').then((m) => m.TryRod),
  self: () => import('./TrySelf').then((m) => m.TrySelf),
  sled: () => import('./TrySled').then((m) => m.TrySled),
  lantern: () => import('./TryLantern').then((m) => m.TryLantern),
  fire: () => import('./TryFire').then((m) => m.TryFire),
  chair: () => import('./TryChair').then((m) => m.TryChair),
  salt: () => import('./TrySalt').then((m) => m.TrySalt),
  laundry: () => import('./TryLaundry').then((m) => m.TryLaundry),
  gone: () => import('./TryGone').then((m) => m.TryGone),
  rime: () => import('./TryRime').then((m) => m.TryRime),
  tusk: () => import('./TryTusk').then((m) => m.TryTusk),
  together: () => import('./TryTogether').then((m) => m.TryTogether),
  ridge: () => import('./TryRidge').then((m) => m.TryRidge),
  mishap: () => import('./TryMishap').then((m) => m.TryMishap),
  price: () => import('./TryPrice').then((m) => m.TryPrice),
  soul: () => import('./TrySoul').then((m) => m.TrySoul),
  way: () => import('./TryWay').then((m) => m.TryWay),
  sail: () => import('./TrySail').then((m) => m.TrySail),
  museum: () => import('./TryMuseum').then((m) => m.TryMuseum),
};
const FIELD =
  /^(field|road|secret|door|hunt|odd|pet|ride|mates|grow(?!2)|burst|abyss|trial|boar|silver|souled|ate(\.|$))/;

/** 준비된 마을에 세우는 것(TryVillage). 여기에도 없는 이름이면 맛보기가 아니라 게임을 연다 */
const VILLAGE =
  /^((today|affair|note)\..+|(birthday|fete|big|court)(\..+)?|note|names|neighbors|feast|night|palace(\.full)?|sand(\.full)?|frost(\.full)?|own|body(\.(fire|dough|puff|ice|honey|toot))?|grove|crew|grand|house|backed|forge|arms|wear|bag|posts|repair|work|gems|alloy|name|cook|promote|nursery|care|pot|favor|fly|spa|river(\.(bear|belly))?|icecave|peak(\.after)?|hill(\.after)?|kid(\.after)?|team|legend|bonfire|egg|mythic|awaken|searoad|dragon(\.egg)?|sky(\.full)?|fairday|folk(\.(stall|page|silly))?|(rival|drag)(\.[234])?|fell(\.(back|inn))?|eve(\.(fire|salt|chair|brawl|tusk|laundry|sign|leak|after))?|room|robe|mirror(\.(leak|after))?|smithy|sun|haul(\.(pet|back))?|ledger(\.full)?)$/;

export function loadTry(name: string): Promise<Try | null> {
  if (FIELD.test(name)) return import('./TryField').then((m) => m.TryField);
  if (/^ice\.cave(\.|$)/.test(name)) return import('./TryCave').then((m) => m.TryCave);
  if (/^ice\.boss(\.|$)/.test(name)) return import('./TrySmelt').then((m) => m.TrySmelt);
  if (/^ice\.belly(\.|$)/.test(name)) return import('./TryBelly').then((m) => m.TryBelly);
  const load = TRIES[name.split('.')[0]!];
  if (load) return load() as Promise<Try>;
  return VILLAGE.test(name)
    ? import('./TryVillage').then((m) => m.TryVillage)
    : Promise.resolve(null);
}
