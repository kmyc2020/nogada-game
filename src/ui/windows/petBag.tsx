/** 펫 가방(M8-08f): 마리가 많아져도 이름·초성으로 찾고, 골라서 한꺼번에 정수로 바꾸거나 판다 */
import { useState } from 'preact/hooks';
import {
  essenceOf,
  fuseBlock,
  fusesTo,
  petGrades,
  raiseBlock,
  sendBlock,
  sendGain,
} from '../../core/essence';
import { postAt, postOf } from '../../core/posts';
import { expLeft, petGrade, petLevel, petsOf, type Pet, type PetGrade } from '../../core/pets';
import type { GameState } from '../../core/state';
import type { GameData } from '../../data';
import { useGameContext } from '../../store/useGame';
import { formatMoney } from '../format';
import { matchesText } from '../hangul';
import { text } from '../text.ko';
import { Chip, Tile, Tiles, attrLook, gradeLook, useSay } from '../village/kit';

const ty = text.village.yard;
const tb = ty.bag;

/** 이만큼 모이면 찾기와 거르기가 나온다 */
const MANY = 7;
const SORTS = ['grade', 'level', 'new'] as const;
type Sort = (typeof SORTS)[number];
/** 있는 곳: 어디든 · 함께 다님 · 일터 · 마당에서 쉼 */
const WHERES = ['any', 'with', 'work', 'rest'] as const;
type Where = (typeof WHERES)[number];

/** 일반은 등급표에 없는 등급이라 흰 점으로 보인다 */
export const gradeName = (data: GameData, grade: PetGrade): string =>
  grade === 'common' ? tb.common : gradeLook(data, grade).name;
const DOTS: Record<PetGrade, string> = { common: '⚪', rare: '🔵', epic: '🟣', legend: '🟡' };
export const essenceText = (grade: PetGrade, n: number) => `${DOTS[grade]} ${n}`;

interface Props {
  state: GameState;
  data: GameData;
  picked: number | string;
  onPick(no: number): void;
}

export function PetBag({ state, data, picked, onPick }: Props) {
  const [query, setQuery] = useState('');
  const [grade, setGrade] = useState<PetGrade | null>(null);
  const [attr, setAttr] = useState<string | null>(null);
  const [where, setWhere] = useState<Where>('any');
  const [only, setOnly] = useState<'capped' | 'raise' | null>(null);
  const [sort, setSort] = useState<Sort>('grade');
  const [picks, setChosen] = useState<number[] | null>(null);
  const mine = petsOf(state, data);
  const many = mine.length >= MANY;
  const chosen = many ? picks : null;
  const grades = petGrades(data);
  const words = ({ def }: Pet) =>
    [
      def.name,
      def.trick.name,
      ...def.play.map((x) => Object.values(data.jobs).find((j) => j.id === x.job)?.name ?? ''),
    ].join('/');
  const whereIs = ({ own }: Pet): Where =>
    state.pets.with.includes(own.no) ? 'with' : postAt(state, own.no) ? 'work' : 'rest';
  const front = (p: Pet) => {
    const i = state.pets.with.indexOf(p.own.no);
    return i < 0 ? 99 : i;
  };
  const by: Record<Sort, (a: Pet, b: Pet) => number> = {
    grade: (a, b) => grades.indexOf(petGrade(b.def)) - grades.indexOf(petGrade(a.def)),
    level: () => 0,
    new: (a, b) => b.own.no - a.own.no,
  };
  const shown = mine
    .filter(
      (p) =>
        !many ||
        (matchesText(words(p), query) &&
          (!grade || petGrade(p.def) === grade) &&
          (!attr || p.own.attr === attr) &&
          (where === 'any' || whereIs(p) === where) &&
          (only !== 'capped' || expLeft(data, p) <= 0) &&
          (only !== 'raise' || raiseBlock(state, data, p.own.no) === null)),
    )
    .sort(
      (a, b) =>
        front(a) - front(b) ||
        by[sort](a, b) ||
        petLevel(data, b) - petLevel(data, a) ||
        a.own.no - b.own.no,
    );
  // 지금 보이고 보낼 수 있는 것만 보낸다(가려진 펫이 딸려 가지 않게)
  const send =
    chosen?.filter((no) => shown.some((p) => p.own.no === no) && sendBlock(state, no) === null) ??
    [];
  const toggle = (no: number) =>
    setChosen(send.includes(no) ? send.filter((x) => x !== no) : [...send, no]);
  const plain = shown.filter(
    (p) =>
      ['common', 'rare'].includes(petGrade(p.def)) &&
      whereIs(p) !== 'work' &&
      sendBlock(state, p.own.no) === null,
  );
  const chip = (id: string, on: boolean, label: string, flip: () => void) => (
    <button
      key={id}
      type="button"
      class="filter"
      aria-pressed={on}
      onClick={flip}
      data-testid={`bag-${id}`}
    >
      {label}
    </button>
  );

  return (
    <section class="stack stack--tight" data-testid="pet-bag">
      {many && (
        <>
          <input
            type="search"
            class="combo-search"
            value={query}
            placeholder={tb.search}
            aria-label={tb.search}
            onInput={(e) => setQuery(e.currentTarget.value)}
            data-testid="bag-search"
          />
          <div class="filters" role="group" aria-label={tb.filter}>
            {chip('sort', false, `↕ ${tb.sort[sort]}`, () =>
              setSort(SORTS[(SORTS.indexOf(sort) + 1) % SORTS.length]!),
            )}
            {chip('where', where !== 'any', `📍 ${tb.where[where]}`, () =>
              setWhere(WHERES[(WHERES.indexOf(where) + 1) % WHERES.length]!),
            )}
            {(['raise', 'capped'] as const).map((id) =>
              chip(id, only === id, tb.only[id], () => setOnly(only === id ? null : id)),
            )}
            {grades.map((g) =>
              chip(g, grade === g, `${DOTS[g]} ${gradeName(data, g)}`, () =>
                setGrade(grade === g ? null : g),
              ),
            )}
            {data.pets.attrs.map((a) =>
              chip(a.id, attr === a.id, `${a.emoji} ${a.name}`, () =>
                setAttr(attr === a.id ? null : a.id),
              ),
            )}
          </div>
        </>
      )}
      {shown.length === 0 && mine.length > 0 && (
        <p class="empty" data-testid="bag-none">
          {tb.none}
        </p>
      )}
      <Tiles label={ty.yard}>
        {shown.map(({ own, def }) => {
          const block = sendBlock(state, own.no);
          const at = state.pets.with.indexOf(own.no);
          const on = send.includes(own.no);
          const post = postOf(data, postAt(state, own.no) ?? '');
          return (
            <Tile
              key={own.no}
              emoji={def.emoji}
              grade={def.rarity && gradeLook(data, def.rarity)}
              name={def.name}
              sub={`${attrLook(data, own.attr).emoji} ${ty.level(petLevel(data, { own, def }))}`}
              tone="up"
              badge={
                on
                  ? '✔'
                  : at === 0
                    ? ty.first
                    : at > 0
                      ? ty.with
                      : post
                        ? post.emoji
                        : own.locked && many
                          ? '🔒'
                          : undefined
              }
              selected={chosen ? on : own.no === picked}
              disabled={!!chosen && block !== null}
              onPick={() => (chosen ? toggle(own.no) : onPick(own.no))}
              testId={`pet-${def.id}`}
            />
          );
        })}
      </Tiles>
      {many &&
        (chosen ? (
          <div class="button-row">
            {plain.length > 0 && (
              <button
                type="button"
                class="button"
                onClick={() => setChosen(plain.map((p) => p.own.no))}
                data-testid="bag-plain"
              >
                {tb.plain(plain.length)}
              </button>
            )}
            <button
              type="button"
              class="button"
              onClick={() => setChosen(null)}
              data-testid="bag-stop"
            >
              {tb.stop}
            </button>
          </div>
        ) : (
          <button
            type="button"
            class="button"
            onClick={() => setChosen([])}
            data-testid="bag-choose"
          >
            ☑️ {tb.choose}
          </button>
        ))}
      {chosen && send.length > 0 && (
        <SendOff nos={send} state={state} data={data} onSent={() => setChosen(null)} />
      )}
      {chosen && send.length === 0 && <p class="center muted small">{tb.chooseHint}</p>}
    </section>
  );
}

/** 보내기 전에 무엇이 남는지 보여 주고, 경험치를 물려받을 펫을 고른다 */
export function SendOff(p: {
  nos: readonly number[];
  state: GameState;
  data: GameData;
  onSent(): void;
}) {
  const { nos, state, data } = p;
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const heirs = petsOf(state, data)
    .filter((x) => !nos.includes(x.own.no) && expLeft(data, x) > 0)
    .sort(
      (a, b) =>
        Number(state.pets.with.includes(b.own.no)) - Number(state.pets.with.includes(a.own.no)) ||
        petLevel(data, b) - petLevel(data, a),
    );
  const [wish, setWish] = useState<number | null>(null);
  const heir = heirs.find((x) => x.own.no === wish) ?? heirs[0] ?? null;
  const { exp, essence } = sendGain(state, data, nos, 'essence');
  const { money } = sendGain(state, data, nos, 'sell');
  const go = (to: 'essence' | 'sell') => {
    const events = game.dispatch({
      type: 'pet/send',
      pets: [...nos],
      to,
      heir: exp > 0 ? (heir?.own.no ?? null) : null,
    });
    if (rejected(events)) return;
    const sent = events.find((e) => e.type === 'pet/sent');
    const up = sent?.type === 'pet/sent' ? sent.level : null;
    say({
      message:
        (to === 'sell' ? tb.sold(formatMoney(money)) : tb.sent(nos.length)) +
        (up !== null && heir ? ` ${ty.leveled(heir.def.name, up)}` : ''),
      celebrate: true,
    });
    p.onSent();
  };
  return (
    <div class="pet-send" data-testid="pet-send">
      <strong>{tb.sending(nos.length)}</strong>
      {exp > 0 && heir && (
        <label class="pet-send__heir">
          {tb.heir(exp)}
          <select
            value={heir.own.no}
            onChange={(e) => setWish(Number(e.currentTarget.value))}
            data-testid="send-heir"
          >
            {heirs.map((x) => (
              <option key={x.own.no} value={x.own.no}>
                {`${x.def.emoji} ${x.def.name} ${ty.level(petLevel(data, x))}`}
              </option>
            ))}
          </select>
          {exp > expLeft(data, heir) && (
            <small class="muted" data-testid="send-over">
              {tb.over(expLeft(data, heir))}
            </small>
          )}
        </label>
      )}
      {exp > 0 && !heir && (
        <p class="small" data-testid="send-lost">
          ⚠️ {tb.lost(exp)}
        </p>
      )}
      <div class="button-row">
        <button
          type="button"
          class="button button--primary"
          disabled={!!state.jobs.active}
          onClick={() => go('essence')}
          data-testid="send-essence"
        >
          {tb.toEssence(
            petGrades(data)
              .filter((g) => essence[g])
              .map((g) => essenceText(g, essence[g]!))
              .join(' '),
          )}
        </button>
        <button
          type="button"
          class="button"
          disabled={!!state.jobs.active}
          onClick={() => go('sell')}
          data-testid="send-sell"
        >
          {tb.sell(formatMoney(money))}
        </button>
      </div>
    </div>
  );
}

/** 가진 정수와 합치기 */
export function Essences({ state, data }: { state: GameState; data: GameData }) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const have = petGrades(data).filter((g) => essenceOf(state, g) > 0);
  if (have.length === 0) return null;
  const fuse = (grade: PetGrade) => {
    if (rejected(game.dispatch({ type: 'pet/fuse', grade }))) return;
    say({ message: tb.fused(gradeName(data, fusesTo(data, grade)!)), celebrate: true });
  };
  return (
    <section class="stack stack--tight" data-testid="essences">
      <h4 class="section-title">✨ {tb.essence}</h4>
      <div class="chips">
        {have.map((g) => (
          <Chip key={g} testId={`essence-${g}`}>
            {DOTS[g]} {gradeName(data, g)} {essenceOf(state, g)}
          </Chip>
        ))}
      </div>
      {have
        .filter((g) => fuseBlock(state, data, g) === null)
        .map((g) => {
          const up = fusesTo(data, g)!;
          return (
            <button
              key={g}
              type="button"
              class="button"
              onClick={() => fuse(g)}
              data-testid={`fuse-${g}`}
            >
              {DOTS[g]} {data.pets.fuse} → {DOTS[up]} 1 {tb.fuse}
            </button>
          );
        })}
    </section>
  );
}
