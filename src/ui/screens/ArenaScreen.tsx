import { useState } from 'preact/hooks';
import { duelEnemy, duelGear, type DuelPlan, type DuelResult } from '../../core/duel';
import { seedToString } from '../../core/rng';
import { getGameData } from '../../data';
import { duelMinigame } from '../../minigames/duel';
import { Dialog } from '../components/Dialog';
import { MinigamePlayer } from '../components/MinigamePlayer';
import { text } from '../text.ko';
import { ScreenFrame } from './Screens';

const t = text.arena;

interface Option {
  id: string;
  title: string;
  detail: string;
  end?: string;
}

function Choice(props: {
  name: string;
  legend: string;
  options: readonly Option[];
  value: string;
  onChange(id: string): void;
}) {
  return (
    <fieldset class="choice">
      <legend class="field__label">{props.legend}</legend>
      {props.options.map((o) => (
        <label key={o.id} class="choice__item">
          <input
            type="radio"
            name={props.name}
            checked={props.value === o.id}
            onChange={() => props.onChange(o.id)}
            data-testid={`${props.name}-${o.id}`}
          />
          <span class="choice__text">
            <span>{o.title}</span>
            <span class="choice__detail">{o.detail}</span>
          </span>
          {o.end && <span class="muted arena__end">{o.end}</span>}
        </label>
      ))}
    </fieldset>
  );
}

/** 전투 시험장(M5-01): 저장·시간·돈을 건드리지 않고 전투 한 판을 해 본다 */
export function ArenaScreen() {
  const c = getGameData().combat;
  const [enemyId, setEnemy] = useState(c.enemies[0]!.id);
  const [weaponId, setWeapon] = useState(c.weapons[0]!.id);
  const [gearId, setGear] = useState(c.gears[0]!.id);
  const [plan, setPlan] = useState<DuelPlan | null>(null);
  const [result, setResult] = useState<DuelResult | null>(null);
  // 저장과 무관한 연습 판이라 시드는 화면에서 새로 만든다
  const start = () => {
    setResult(null);
    setPlan({
      config: c,
      seed: seedToString(Math.floor(Math.random() * 2 ** 32)),
      enemyId,
      weaponId,
      gearId,
    });
  };

  return (
    <ScreenFrame route="arena">
      <section class="card">
        <h2 class="card__title">{t.howTitle}</h2>
        <ul class="arena__how">
          {t.how.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <h3 class="card__title arena__sub">{t.controlsTitle}</h3>
        <ul class="arena__how">
          {t.controls.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </section>
      <section class="card stack">
        <Choice
          name="arena-foe"
          legend={t.foe}
          value={enemyId}
          onChange={setEnemy}
          options={c.enemies.map((e) => ({
            id: e.id,
            title: `${e.emoji} ${e.name}`,
            detail: e.desc,
            end: e.level,
          }))}
        />
        <Choice
          name="arena-weapon"
          legend={t.weapon}
          value={weaponId}
          onChange={setWeapon}
          options={c.weapons.map((w) => ({
            id: w.id,
            title: `${w.emoji} ${w.name}`,
            detail: w.desc,
          }))}
        />
        <Choice
          name="arena-gear"
          legend={t.gear}
          value={gearId}
          onChange={setGear}
          options={c.gears.map((g) => ({
            id: g.id,
            title: g.name,
            detail: g.desc,
            end: t.gearHp(g.hp),
          }))}
        />
        <div class="button-row">
          <button
            type="button"
            class="button button--primary"
            onClick={start}
            data-testid="arena-start"
          >
            {t.start}
          </button>
        </div>
      </section>
      {plan && !result && (
        <MinigamePlayer
          key={plan.seed}
          module={duelMinigame}
          plan={plan}
          title={duelEnemy(plan).name}
          help={t.help}
          labels={t.labels}
          onFinish={setResult}
        />
      )}
      {plan && result && (
        <DuelResultDialog
          plan={plan}
          result={result}
          onAgain={start}
          onClose={() => {
            setResult(null);
            setPlan(null);
          }}
        />
      )}
    </ScreenFrame>
  );
}

function DuelResultDialog(props: {
  plan: DuelPlan;
  result: DuelResult;
  onAgain(): void;
  onClose(): void;
}) {
  const { plan, result } = props;
  const r = t.result;
  const enemy = duelEnemy(plan);
  const gear = duelGear(plan);
  const won = result.outcome === 'won';
  const better = plan.config.gears.some((g) => g.attackMul > gear.attackMul);
  const tip =
    result.outcome !== 'lost' ? null : better && result.hitsTaken <= 5 ? r.tipGear : r.tipDodge;
  return (
    <Dialog label={r[result.outcome]} testId="arena-result" onClose={props.onClose}>
      <h2 class="dialog__title" data-testid="arena-outcome" data-outcome={result.outcome}>
        {won ? '🎉' : '😵'} {r[result.outcome]}
      </h2>
      {result.outcome !== 'quit' && <p class="muted">{won ? enemy.winText : enemy.loseText}</p>}
      <dl class="kv">
        <dt>{r.time}</dt>
        <dd>{r.timeValue(Math.round(result.ms / 1000))}</dd>
        <dt>{won ? r.hp : r.foeHp}</dt>
        <dd>{won ? r.of(result.hp, gear.hp) : r.of(result.foeHp, enemy.hp)}</dd>
        <dt>{r.hits}</dt>
        <dd>{r.hitsValue(result.hitsTaken)}</dd>
      </dl>
      {tip && <p class="notice">{tip}</p>}
      <div class="button-row">
        <button
          type="button"
          class="button button--primary"
          onClick={props.onAgain}
          data-testid="arena-again"
        >
          {r.again}
        </button>
        <button type="button" class="button" onClick={props.onClose} data-testid="arena-back">
          {r.back}
        </button>
      </div>
    </Dialog>
  );
}
