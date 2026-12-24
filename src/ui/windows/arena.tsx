/** 산길 앞의 연습 탭: 전투를 미리 해 보는 곳(M5-01). 저장·시간·돈을 건드리지 않는다 */
import { useState } from 'preact/hooks';
import { duelEnemy, duelGear, type DuelPlan, type DuelResult } from '../../core/duel';
import { seedToString } from '../../core/rng';
import type { GameData } from '../../data';
import { combatOf } from '../../data/foes';
import { duelMinigame } from '../../minigames/duel';
import { Dialog } from '../components/Dialog';
import { MinigamePlayer } from '../components/MinigamePlayer';
import { lateText } from '../lateText';
import { Help, Tile, Tiles } from '../village/kit';

const t = lateText.arena;

export function PracticeTab({ data }: { data: GameData }) {
  const c = combatOf(data.combat);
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
  const enemy = c.enemies.find((e) => e.id === enemyId)!;
  const weapon = c.weapons.find((w) => w.id === weaponId)!;
  const gear = c.gears.find((g) => g.id === gearId)!;
  return (
    <div class="stack" data-testid="arena">
      <h3 class="section-title">{t.foe}</h3>
      <Tiles label={t.foe}>
        {c.enemies.map((e) => (
          <Tile
            key={e.id}
            emoji={e.emoji}
            name={e.name}
            sub={e.level}
            tone="muted"
            selected={enemyId === e.id}
            onPick={() => setEnemy(e.id)}
            testId={`arena-foe-${e.id}`}
          />
        ))}
      </Tiles>
      <p class="muted small center">{enemy.desc}</p>
      <h3 class="section-title">{t.weapon}</h3>
      <Tiles label={t.weapon}>
        {c.weapons.map((w) => (
          <Tile
            key={w.id}
            emoji={w.emoji}
            name={w.name}
            selected={weaponId === w.id}
            onPick={() => setWeapon(w.id)}
            testId={`arena-weapon-${w.id}`}
          />
        ))}
      </Tiles>
      <p class="muted small center">{weapon.desc}</p>
      <h3 class="section-title">{t.gear}</h3>
      <Tiles label={t.gear}>
        {c.gears.map((g, i) => (
          <Tile
            key={g.id}
            emoji={['👕', '🦺', '🛡️'][Math.min(i, 2)]!}
            name={g.name}
            sub={t.gearHp(g.hp)}
            tone="muted"
            selected={gearId === g.id}
            onPick={() => setGear(g.id)}
            testId={`arena-gear-${g.id}`}
          />
        ))}
      </Tiles>
      <p class="muted small center">{gear.desc}</p>
      <button
        type="button"
        class="button button--primary button--go"
        onClick={start}
        data-testid="arena-start"
      >
        ⚔️ {t.start}
      </button>
      <Help>
        <ul class="plain-list">
          {[...t.how, ...t.controls].map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </Help>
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
    </div>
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
