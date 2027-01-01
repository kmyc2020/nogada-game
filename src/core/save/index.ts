/**
 * 저장 파일 봉투·내보내기 코드·불러오기 검증 (PLAN §7.7). 순수 함수.
 *
 *   SaveFile  { format: 'nogada-save', saveVersion, appVersion, savedAt, state }
 *   코드      NG1.<base64url(deflate(JSON))>.<CRC32(압축 바이트) 16진수 8자리>
 *   불러오기  형식 판별 → (코드) 체크섬 → 압축 해제 → JSON → 봉투 검증 → 마이그레이션 → 상태 검증 → 데이터 참조 검사
 */
import { petForms } from '../pets';
import { BOX } from '../together';
import { dayEndOf } from '../time';
import { deflateSync, inflateSync, strFromU8, strToU8 } from 'fflate';
import * as z from 'zod/mini';
import type { GameData } from '../../data';
import { jobSite } from '../jobs';
import { SAVE_VERSION, type GameState } from '../state';
import { affairDef } from '../affairs';
import { pictureOf, riddleOf } from '../notes';
import { merchantOf } from '../trade';
import { crc32Hex, fromBase64Url, toBase64Url } from './bytes';
import { MigrationError, migrateState, type Migration } from './migrations';
import { gameStateSchema } from './stateSchema';

export const SAVE_FORMAT = 'nogada-save';
export const CODE_PREFIX = 'NG1';

export interface SaveFile {
  format: typeof SAVE_FORMAT;
  saveVersion: number;
  appVersion: string;
  /** 저장한 실제 시각(ms). 참고용이며 게임 규칙에는 쓰지 않는다 */
  savedAt: number;
  state: GameState;
}

export function makeSaveFile(state: GameState, appVersion: string, savedAt: number): SaveFile {
  return { format: SAVE_FORMAT, saveVersion: SAVE_VERSION, appVersion, savedAt, state };
}

/** 사람이 읽을 수 있는 JSON(파일 내보내기용) */
export function saveFileToJson(file: SaveFile, pretty = true): string {
  return JSON.stringify(file, null, pretty ? 1 : undefined);
}

/** 짧은 문자열 코드(메신저·메모로 옮기기용) */
export function encodeSaveCode(file: SaveFile): string {
  const packed = deflateSync(strToU8(JSON.stringify(file)), { level: 9 });
  return `${CODE_PREFIX}.${toBase64Url(packed)}.${crc32Hex(packed)}`;
}

export type LoadErrorCode =
  | 'empty'
  | 'unknown-format'
  | 'checksum'
  | 'corrupt'
  | 'not-a-save'
  | 'newer-version'
  | 'invalid-state';

export type LoadResult =
  | { ok: true; file: SaveFile; migratedFrom: number }
  | { ok: false; code: LoadErrorCode; detail?: string };

const envelopeSchema = z.object({
  format: z.literal(SAVE_FORMAT),
  saveVersion: z.int().check(z.positive()),
  appVersion: z.string(),
  savedAt: z.number(),
  state: z.unknown(),
});

const fail = (code: LoadErrorCode, detail?: string): LoadResult =>
  detail === undefined ? { ok: false, code } : { ok: false, code, detail };

function decodeCode(text: string): { json: string } | LoadResult {
  const parts = text.split('.');
  if (parts.length !== 3 || parts[0] !== CODE_PREFIX) return fail('unknown-format');
  const [, payload, checksum] = parts as [string, string, string];
  const bytes = fromBase64Url(payload);
  if (!bytes) return fail('corrupt', 'base64');
  if (crc32Hex(bytes) !== checksum.toLowerCase()) return fail('checksum');
  try {
    return { json: strFromU8(inflateSync(bytes)) };
  } catch {
    return fail('corrupt', 'inflate');
  }
}

/** 상태가 데이터의 ID를 올바르게 참조하는지. ID는 지우지 않으므로 모르는 ID는 손상이나 더 새로운 버전이다 */
export function findStateProblems(state: GameState, data: GameData): string[] {
  const problems: string[] = [];
  const { calendar } = data.game;
  if (!data.gradeById[state.player.gradeId]) problems.push(`등급 ${state.player.gradeId}`);
  if (!data.regionById[state.player.regionId]) problems.push(`지역 ${state.player.regionId}`);
  if (state.clock.hour < calendar.dayStartHour || state.clock.hour > dayEndOf(state, data)) {
    problems.push(`시각 ${state.clock.hour}`);
  }
  for (const id of state.tools.owned) if (!data.toolById[id]) problems.push(`도구 ${id}`);
  for (const [slot, id] of Object.entries(state.tools.equipped)) {
    const tool = data.toolById[id];
    if (!data.slotById[slot] || !tool || tool.slot !== slot || !state.tools.owned.includes(id)) {
      problems.push(`장착 ${slot}=${id}`);
    }
  }
  for (const lot of state.inventory)
    if (!data.itemById[lot.itemId]) problems.push(`물건 ${lot.itemId}`);
  for (const [regionId, lots] of Object.entries(state.depots)) {
    if (!data.regionById[regionId]) problems.push(`창고 지역 ${regionId}`);
    if (regionId === state.player.regionId) problems.push(`지금 지역 창고 중복 ${regionId}`);
    for (const lot of lots) if (!data.itemById[lot.itemId]) problems.push(`물건 ${lot.itemId}`);
  }
  const { out, days } = state.fields;
  if (out) {
    if (!data.fieldById[out.at]) problems.push(`필드 ${out.at}`);
    for (const id of [
      ...Object.keys(out.bag),
      ...out.belt.filter((id) => id !== BOX),
      ...Object.keys(out.used),
      ...out.load.map((l) => l.itemId),
      ...out.haul.map((l) => l.itemId),
    ])
      if (!data.itemById[id]) problems.push(`배낭 ${id}`);
  }
  for (const b of state.fields.bundles) {
    if (!data.fieldById[b.field]) problems.push(`보따리 ${b.field}`);
    for (const id of [...Object.keys(b.bag), ...b.haul.map((l) => l.itemId)])
      if (!data.itemById[id]) problems.push(`보따리 ${id}`);
  }
  if (state.jobs.active?.field && !out) problems.push('숲 밖의 노가다 자리');
  const secrets = new Set(data.fields.fields.flatMap((f) => f.secrets.map((x) => x.id)));
  for (const id of Object.keys(state.fields.secrets))
    if (!secrets.has(id)) problems.push(`숨은 곳 ${id}`);
  for (const id of state.fields.bridges) if (!data.fieldById[id]?.road) problems.push(`다리 ${id}`);
  for (const [id, today] of Object.entries(days)) {
    const field = data.fieldById[id];
    const rooms = field && data.trailById[field.site]?.rooms;
    if (!rooms) problems.push(`필드 ${id}`);
    else if (
      today.foes.some((f) => !field.foes.spots[f.at] || !rooms.some((r) => r.id === f.room)) ||
      today.nodes.some((n) => !field.nodes.spots[n.at] || !data.itemById[n.itemId]) ||
      (today.road && !field.road)
    )
      problems.push(`필드의 하루 ${id}`);
  }
  for (const regionId of Object.keys(state.visits)) {
    if (!data.regionById[regionId]) problems.push(`방문 지역 ${regionId}`);
  }
  for (const [regionId, cells] of Object.entries(state.market)) {
    if (!data.regionById[regionId]) problems.push(`시세 지역 ${regionId}`);
    for (const itemId of Object.keys(cells)) {
      if (!data.itemById[itemId]) problems.push(`시세 물건 ${itemId}`);
    }
  }
  for (const term of state.bank.terms) {
    if (!data.termProductById[term.productId]) problems.push(`정기예금 ${term.productId}`);
  }
  for (const p of state.farm.plantings) {
    if (!data.cropById[p.cropId]) problems.push(`작물 ${p.cropId}`);
    if (p.find && !data.itemById[p.find]) problems.push(`반짝이는 싹 ${p.find}`);
  }
  if (state.bank.credit >= data.bank.loan.credit.tiers.length) {
    problems.push(`신용 단계 ${state.bank.credit}`);
  }
  if (state.shop.spotId !== null && !data.spotById[state.shop.spotId]) {
    problems.push(`가게 자리 ${state.shop.spotId}`);
  }
  for (const slot of state.shop.slots) {
    if (slot && !data.itemById[slot.itemId]) problems.push(`진열 물건 ${slot.itemId}`);
  }
  for (const w of state.workers.crew) {
    if (!data.workSiteById[w.siteId]) problems.push(`일터 ${w.siteId}`);
    if (!data.workers.people.some((p) => p.id === w.who)) problems.push(`일꾼 ${w.who}`);
  }
  for (const id of state.trade.stalls)
    if (id && !merchantOf(data, id)) problems.push(`큰장 장사꾼 ${id}`);
  if (state.affair.id && !affairDef(data, state.affair.id)?.steps[state.affair.step])
    problems.push(`이어지는 사건 ${state.affair.id}/${state.affair.step}`);
  for (const id of [...state.note.found, ...(state.note.id ? [state.note.id] : [])])
    if (!riddleOf(data, id) && !pictureOf(data, id)) problems.push(`쪽지 ${id}`);
  for (const id of Object.keys(state.ways.went))
    if (!data.ways.list.some((w) => w.id === id)) problems.push(`철에만 열리는 길 ${id}`);
  for (const id of Object.keys(state.cases.done))
    if (!data.cases.list.some((c) => c.id === id)) problems.push(`수상한 사건 ${id}`);
  for (const [siteId, recipeId] of Object.entries(state.workers.recipes)) {
    if (!data.workSiteById[siteId] || !data.recipeById[recipeId])
      problems.push(`공방 일손 ${siteId}=${recipeId}`);
  }
  for (const siteId of Object.keys(state.resources)) {
    if (!data.workSiteById[siteId]) problems.push(`자원량 ${siteId}`);
  }
  for (const quest of state.quests.active) {
    if (!data.itemById[quest.itemId]) problems.push(`의뢰 물건 ${quest.itemId}`);
  }
  for (const id of Object.keys(state.kitchen.known))
    if (!data.dishByItem[id]) problems.push(`음식 ${id}`);
  if (state.kitchen.own.length > data.cooking.own.items.length) problems.push('내 요리 수');
  for (const id of state.kitchen.own.flatMap((d) => d?.items ?? []))
    if (!data.itemById[id]) problems.push(`내 요리 재료 ${id}`);
  for (const meal of [state.kitchen.meal, state.kitchen.second])
    if (meal && !(data.dishByItem[meal.itemId] && data.cooking.tiers[meal.tier]))
      problems.push(`먹은 음식 ${meal.itemId}`);
  const { called } = state.meta;
  if (
    called &&
    ![...data.world.weather.kinds, ...data.world.sky.kinds].some((k) => k.id === called.id)
  )
    problems.push(`부른 하늘 ${called.id}`);
  const { owned } = state.pets;
  for (const { no, kind, way, up } of owned) {
    if (!petForms(data, kind)[up]) problems.push(`펫 ${kind}+${up}`);
    if (way && (!data.pets.ways.kinds.some((k) => k.id === way.id) || way.rank > 2))
      problems.push(`펫 방향 ${kind}=${way.id}`);
    if (no >= state.pets.nextNo || owned.filter((p) => p.no === no).length > 1)
      problems.push(`펫 번호 ${no}`);
  }
  for (const grade of Object.keys(state.pets.essence))
    if (!(grade in data.pets.grades)) problems.push(`정수 ${grade}`);
  for (const no of state.pets.with)
    if (!owned.some((p) => p.no === no)) problems.push(`따라오는 펫 ${no}`);
  const active = state.jobs.active;
  if (active && (!data.jobById[active.jobId] || !jobSite(data, active.jobId, active.zoneId))) {
    problems.push(`진행 중인 판 ${active.jobId}/${active.zoneId}`);
  }
  return problems;
}

/**
 * 붙여넣은 코드나 파일 내용을 읽는다. 실패해도 예외를 던지지 않고 이유 코드를 돌려준다.
 * 성공하면 최신 저장 버전으로 올라온 SaveFile을 돌려준다(현재 저장은 건드리지 않는다).
 */
export function readSaveText(
  text: string,
  data: GameData,
  migrations?: Readonly<Record<number, Migration>>,
): LoadResult {
  const trimmed = text.trim();
  if (trimmed === '') return fail('empty');

  let json: string;
  if (trimmed.startsWith('{')) json = trimmed;
  else if (trimmed.startsWith(`${CODE_PREFIX}.`)) {
    const decoded = decodeCode(trimmed.replace(/\s+/g, ''));
    if (!('json' in decoded)) return decoded;
    json = decoded.json;
  } else return fail('unknown-format');

  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return fail('corrupt', 'json');
  }

  const envelope = envelopeSchema.safeParse(raw);
  if (!envelope.success) return fail('not-a-save');

  let migrated: unknown;
  try {
    migrated = migrateState(envelope.data.state, envelope.data.saveVersion, migrations);
  } catch (error) {
    if (error instanceof MigrationError && error.code === 'newer-version') {
      return fail('newer-version');
    }
    return fail('invalid-state', error instanceof Error ? error.message : String(error));
  }

  const parsed = gameStateSchema.safeParse(migrated);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return fail('invalid-state', first ? `${first.path.join('.')}: ${first.message}` : undefined);
  }
  const state = parsed.data;
  state.meta.saveVersion = SAVE_VERSION;
  const problems = findStateProblems(state, data);
  if (problems.length > 0) return fail('invalid-state', problems.join(', '));

  return {
    ok: true,
    migratedFrom: envelope.data.saveVersion,
    file: {
      format: SAVE_FORMAT,
      saveVersion: SAVE_VERSION,
      appVersion: envelope.data.appVersion,
      savedAt: envelope.data.savedAt,
      state,
    },
  };
}

/** 불러오기 전에 보여 줄 요약 */
export interface SavePreview {
  day: number;
  money: number;
  deposit: number;
  gradeId: string;
  savedAt: number;
  appVersion: string;
}

export function previewOf(file: SaveFile): SavePreview {
  const { state } = file;
  return {
    day: state.clock.day,
    money: state.player.money,
    deposit: state.bank.deposit,
    gradeId: state.player.gradeId,
    savedAt: file.savedAt,
    appVersion: file.appVersion,
  };
}

/** 내보내기 파일 이름: nogada-save-day<일차>-<YYYYMMDD>.json (날짜는 호출하는 쪽이 넘긴다) */
export function exportFileName(
  file: SaveFile,
  localDate: { y: number; m: number; d: number },
): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  // 브라우저에 따라 한글 파일 이름을 버리고 "download"로 바꾸므로 ASCII만 쓴다
  return `nogada-save-day${file.state.clock.day}-${localDate.y}${pad(localDate.m)}${pad(localDate.d)}.json`;
}
