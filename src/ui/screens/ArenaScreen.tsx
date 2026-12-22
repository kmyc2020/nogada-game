import { useState } from 'preact/hooks';
import type { CombatSetup } from '../../core/combat';
import { seedToString } from '../../core/rng';
import { getGameData } from '../../data';
import { BattleView } from '../components/BattleView';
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
  const [setup, setSetup] = useState<CombatSetup | null>(null);
  // 저장과 무관한 연습 판이라 시드는 화면에서 새로 만든다
  const start = () =>
    setSetup({
      seed: seedToString(Math.floor(Math.random() * 2 ** 32)),
      enemyId,
      weaponId,
      gearId,
    });

  return (
    <ScreenFrame route="arena">
      <section class="card">
        <h2 class="card__title">{t.howTitle}</h2>
        <ul class="arena__how">
          {t.how.map((line) => (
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
            end: t.foeHp(g.hp),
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
      {setup && (
        <BattleView
          key={setup.seed}
          config={c}
          setup={setup}
          onAgain={start}
          onExit={() => setSetup(null)}
        />
      )}
    </ScreenFrame>
  );
}
