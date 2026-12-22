import { useEffect, useRef, useState } from 'preact/hooks';
import {
  act,
  canAct,
  currentMove,
  enemyOf,
  gearOf,
  hasOpening,
  maxPower,
  previewAction,
  startCombat,
  weaponOf,
  type CombatAction,
  type CombatSetup,
  type CombatState,
  type CombatTurn,
} from '../../core/combat';
import type { CombatConfig, CombatMove } from '../../data/schema';
import { text } from '../text.ko';

const t = text.arena.battle;
const log = text.arena.log;

interface Props {
  config: CombatConfig;
  setup: CombatSetup;
  onAgain(): void;
  onExit(): void;
}

interface Battle {
  state: CombatState;
  last: CombatTurn | null;
  best: number;
  bigHits: number;
}

/** 한 차례에 일어난 일을 짧은 문장들로 */
function describeTurn(c: CombatConfig, s: CombatState, turn: CombatTurn): string[] {
  const move = enemyOf(c, s).moves.find((m) => m.id === turn.moveId)!;
  const out: string[] = [];
  const { action } = turn;
  if (action.type === 'strike') {
    out.push(turn.onOpening ? log.strikeOpening(turn.dealt) : log.strike(turn.dealt));
    if (turn.guarded > 0) out.push(log.guarded(turn.guarded));
  } else if (action.type === 'gather') out.push(log.gather);
  else if (action.type === 'kit') {
    const kit = c.kit.find((k) => k.id === action.kitId)!;
    if (kit.heal) out.push(log.kitHeal(kit.name, turn.healed));
    if (kit.damage) out.push(log.kitDamage(kit.name, turn.dealt));
  }
  if (turn.broke) out.push(log.broke(move.name));
  if (action.type === 'block') {
    if (turn.blocked === 0) out.push(log.blockIdle);
    else out.push(turn.taken === 0 ? log.blockedAll : log.blocked(turn.blocked, turn.taken));
  } else if (turn.taken > 0) out.push(log.taken(turn.taken));
  if (turn.staggers) out.push(log.staggers);
  if (turn.scattered) out.push(log.scattered);
  if (turn.enemyHealed > 0) out.push(log.enemyHealed(turn.enemyHealed));
  if (turn.enraged) out.push(log.enraged);
  return out;
}

function moveFacts(move: CombatMove): string[] {
  const out: string[] = [];
  if (move.attack) out.push(t.attack(move.attack.damage, move.attack.times));
  if (move.big) out.push(t.big);
  if (move.guard) out.push(t.guard(move.guard));
  if (move.thorns) out.push(t.thorns(move.thorns));
  if (move.heal) out.push(t.healing(move.heal));
  if (move.breakAt) out.push(t.breakAt(move.breakAt - 1));
  if (out.length === 0) out.push(t.idle);
  return out;
}

function HpBar({ who, now, max, foe }: { who: string; now: number; max: number; foe?: boolean }) {
  return (
    <div class="hp">
      <progress
        class={`progress hp__bar${foe ? ' hp__bar--foe' : ''}`}
        value={now}
        max={max}
        aria-label={t.hpLabel(who)}
      />
      <span class="hp__text">{t.hp(now, max)}</span>
    </div>
  );
}

/** 전투 한 판: 화면 전체를 덮는 턴제 판. 시간 제한이 없고, 버튼에 결과가 미리 보인다 */
export function BattleView({ config: c, setup, onAgain, onExit }: Props) {
  const [battle, setBattle] = useState<Battle>(() => ({
    state: startCombat(c, setup),
    last: null,
    best: 0,
    bigHits: 0,
  }));
  const { state: s, last } = battle;
  const enemy = enemyOf(c, s);
  const weapon = weaponOf(c, s);
  const gear = gearOf(c, s);
  const over = s.outcome !== 'playing';
  // 끝난 뒤에는 마지막 행동을 그대로 보여 준다
  const move = over ? enemy.moves.find((m) => m.id === last!.moveId)! : currentMove(c, s);
  const opening = !over && hasOpening(move, s);
  const actions: CombatAction[] = [
    { type: 'strike' },
    { type: 'gather' },
    { type: 'block' },
    ...c.kit.map((k): CombatAction => ({ type: 'kit', kitId: k.id })),
  ];

  const choose = (action: CombatAction) =>
    setBattle((b) => {
      const next = act(c, b.state, action);
      if (!next) return b;
      const used = enemy.moves.find((m) => m.id === next.turn.moveId)!;
      const bigHit = used.big && action.type !== 'block' && next.state.outcome !== 'won';
      return {
        state: next.state,
        last: next.turn,
        best: Math.max(b.best, next.turn.dealt),
        bigHits: b.bigHits + (bigHit ? 1 : 0),
      };
    });
  const chooseRef = useRef(choose);
  chooseRef.current = choose;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const action = actions[Number(e.key) - 1];
      if (action) chooseRef.current(action);
    };
    window.addEventListener('keydown', onKey);
    document.documentElement.classList.add('is-playing');
    return () => {
      window.removeEventListener('keydown', onKey);
      document.documentElement.classList.remove('is-playing');
    };
  }, []);

  const button = (action: CombatAction, index: number) => {
    const kit = action.type === 'kit' ? c.kit.find((k) => k.id === action.kitId)! : null;
    const enabled = canAct(c, s, action);
    const p = enabled ? previewAction(c, s, action) : null;
    const label = kit
      ? `${kit.emoji} ${t.kitCount(kit.name, s.kit[kit.id] ?? 0)}`
      : t[action.type as 'strike' | 'gather' | 'block'];
    const wins = p !== null && p.dealt >= s.enemyHp;
    const tag = !p ? '' : wins ? t.finish : p.broke ? t.breaks : p.staggers ? t.staggers : '';
    return (
      <button
        key={kit?.id ?? action.type}
        type="button"
        class={`button act act--${action.type}${tag ? ' act--hot' : ''}`}
        disabled={!enabled}
        onClick={() => choose(action)}
        data-testid={`act-${kit?.id ?? action.type}`}
      >
        <span class="act__name">
          <span class="act__key" aria-hidden="true">
            {index + 1}
          </span>
          {label}
        </span>
        <span class="act__facts">
          {p ? (
            <>
              {(p.dealt > 0 || action.type === 'strike') && (
                <span aria-label={t.dealSpoken(p.dealt)}>{t.deal(p.dealt)}</span>
              )}
              {p.healed > 0 && <span aria-label={t.healSpoken(p.healed)}>{t.heal(p.healed)}</span>}
              {!wins && <span aria-label={t.takeSpoken(p.taken)}>{t.take(p.taken)}</span>}
            </>
          ) : (
            <span>
              {!over && (action.type === 'gather' || (kit?.heal && s.kit[kit.id])) ? t.full : '—'}
            </span>
          )}
        </span>
        {tag && <span class="act__tag">{tag}</span>}
      </button>
    );
  };

  const lines = last ? describeTurn(c, s, last) : [log.start(enemy.name)];
  const comboNow = weapon.combo ? Math.min(weapon.combo.max, s.combo * weapon.combo.add) : 0;

  return (
    <div
      class="play battle"
      role="dialog"
      aria-modal="true"
      aria-label={t.title(enemy.name)}
      data-testid="battle"
    >
      <header class="play__bar">
        <h2 class="play__title">
          {enemy.name} <span class="muted battle__turn">{t.turn(s.turn)}</span>
        </h2>
        <button type="button" class="button" onClick={onExit} data-testid="battle-quit">
          {t.quit}
        </button>
      </header>

      <div class="battle__field">
        <div
          class={`intent${move.big ? ' intent--big' : ''}${opening ? ' intent--open' : ''}`}
          data-testid="battle-intent"
          data-move={move.id}
        >
          <span class="visually-hidden">{t.intent}</span>
          <p class="intent__name">
            <span aria-hidden="true">{move.emoji}</span> {move.name}
            {opening && <span class="intent__open">{t.opening}</span>}
          </p>
          <p class="intent__facts">{moveFacts(move).join(' · ')}</p>
          <p class="intent__hint">{move.hint}</p>
        </div>
        <div class="foe">
          <span
            key={`foe-${s.turn}-${over}`}
            class={`foe__face${last && last.dealt > 0 ? ' is-hit' : ''}${s.outcome === 'won' ? ' is-gone' : ''}`}
            aria-hidden="true"
          >
            {enemy.emoji}
          </span>
          {last && last.dealt > 0 && (
            <span key={`pop-${s.turn}-${over}`} class="foe__pop" aria-hidden="true">
              −{last.dealt}
            </span>
          )}
          {s.enraged && <span class="foe__mood">{t.enraged}</span>}
        </div>
        <HpBar who={enemy.name} now={s.enemyHp} max={enemy.hp} foe />
        <p class="battle__log" role="status" data-testid="battle-log">
          {lines.join(' ')}
        </p>
      </div>

      <div class="battle__me">
        <div class="row">
          <span
            key={`me-${s.turn}`}
            class={last && last.taken > 0 ? 'battle__who is-hit' : 'battle__who'}
          >
            {weapon.emoji} {t.me}
          </span>
          <HpBar who={t.me} now={s.hp} max={gear.hp} />
        </div>
        <div class="row battle__power">
          <span role="img" aria-label={t.powerValue(s.power, maxPower(weapon))}>
            {t.power}{' '}
            {Array.from({ length: maxPower(weapon) }, (_, i) => (
              <span key={i} class={`pip${i < s.power ? ' is-on' : ''}`} />
            ))}
          </span>
          {comboNow > 0 && <span class="battle__combo">{t.combo(comboNow)}</span>}
        </div>
        <div class="battle__acts">{actions.slice(0, 3).map(button)}</div>
        <div class="battle__acts battle__acts--kit">
          {actions.slice(3).map((a, i) => button(a, i + 3))}
        </div>
      </div>

      {over && <BattleResult battle={battle} config={c} onAgain={onAgain} onExit={onExit} />}
    </div>
  );
}

function BattleResult(props: {
  battle: Battle;
  config: CombatConfig;
  onAgain(): void;
  onExit(): void;
}) {
  const { state: s, best, bigHits } = props.battle;
  const r = text.arena.result;
  const c = props.config;
  const enemy = enemyOf(c, s);
  const won = s.outcome === 'won';
  const gear = gearOf(c, s);
  const better = c.gears.some((g) => g.attackMul > gear.attackMul);
  const tip = won ? null : bigHits >= 2 ? r.tipBlock : better ? r.tipGear : r.tipPower;
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <div class="play__paused" role="alertdialog" aria-labelledby="battle-result-title">
      <div class="card stack" data-testid="battle-result" data-outcome={s.outcome}>
        <h3 id="battle-result-title" class="card__title">
          {won ? '🎉' : '😵'} {won ? r.won : r.lost}
        </h3>
        <p class="muted">{won ? enemy.winText : enemy.loseText}</p>
        <dl class="kv">
          <dt>{r.turns}</dt>
          <dd>{r.turnsValue(s.turn)}</dd>
          <dt>{won ? r.hp : r.foeHp}</dt>
          <dd>{won ? t.hp(s.hp, gear.hp) : t.hp(s.enemyHp, enemy.hp)}</dd>
          <dt>{r.best}</dt>
          <dd>{best}</dd>
          <dt>{r.bigHits}</dt>
          <dd>{r.bigHitsValue(bigHits)}</dd>
        </dl>
        {tip && <p class="notice">{tip}</p>}
        <div class="button-row">
          <button
            type="button"
            class="button button--primary"
            onClick={props.onAgain}
            ref={ref}
            data-testid="battle-again"
          >
            {r.again}
          </button>
          <button type="button" class="button" onClick={props.onExit} data-testid="battle-back">
            {r.back}
          </button>
        </div>
      </div>
    </div>
  );
}
