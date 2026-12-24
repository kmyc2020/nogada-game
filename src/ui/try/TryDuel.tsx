/** 맛보기: 방패와 무기의 갈래(M9-20b). 주소 `?try=shield`, `?try=path`, 또는 `?try=path.bow_volley`처럼 갈래를 골라 연다 */
import { useState } from 'preact/hooks';
import type { DuelPlan, DuelResult } from '../../core/duel';
import { NO_TALENTS } from '../../core/duel';
import { shieldOf } from '../../core/fighter';
import { pathsOf, withPath } from '../../core/paths';
import { seedToString } from '../../core/rng';
import type { GameData } from '../../data';
import { combatOf } from '../../data/foes';
import { duelMinigame } from '../../minigames/duel';
import { MinigamePlayer } from '../components/MinigamePlayer';
import { lateText } from '../lateText';
import { Tile, Tiles } from '../village/kit';

const t = lateText.tryDuel;
const HP = 160;
const TIER = 2;

export function TryDuel({ data, fieldId }: { data: GameData; fieldId?: string | null }) {
  const [base] = useState(() => combatOf(data.combat));
  const shields = data.tools.filter((x) => x.slot === 'slot.shield');
  const { list } = data.gear.paths;
  const first = list.find((x) => x.id === fieldId);
  const [pathId, setPath] = useState(first?.id ?? (fieldId === 'path' ? list[0]!.id : null));
  const [weaponId, setWeapon] = useState(first?.style ?? base.weapons[0]!.id);
  const [shieldId, setShield] = useState(fieldId === 'shield' ? shields[0]!.id : null);
  const [enemyId, setEnemy] = useState('foe.boar');
  const [plan, setPlan] = useState<DuelPlan | null>(null);
  const [last, setLast] = useState<DuelResult | null>(null);
  const weapon = base.weapons.find((w) => w.id === weaponId)!;
  const paths = pathsOf(data, weaponId);
  const path = paths.find((x) => x.id === pathId);
  const shield = weapon.bow ? undefined : shields.find((x) => x.id === shieldId);

  const start = () =>
    setPlan({
      config: withPath(base, path ? { def: path, tier: TIER } : null),
      seed: seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!),
      enemyId,
      weaponId,
      gearId: '',
      shield: shield?.id ?? null,
      kit: {
        hp: HP,
        maxHp: HP,
        attackMul: 1,
        foods: [],
        bombs: 0,
        talents: { ...NO_TALENTS, shield: shield ? shieldOf(shield) : null },
      },
    });

  if (plan)
    return (
      <MinigamePlayer
        key={plan.seed}
        module={duelMinigame}
        plan={plan}
        title={base.enemies.find((e) => e.id === enemyId)!.name}
        help={lateText.arena.help}
        labels={lateText.arena.labels}
        onFinish={(r) => {
          setLast(r);
          setPlan(null);
        }}
      />
    );
  return (
    <main class="try-pal">
      <h1>{t.title}</h1>
      <p class="muted small">{t.note}</p>
      {last && (
        <p class="notice" role="status">
          {lateText.arena.result[last.outcome]}
        </p>
      )}
      <Tiles label={t.weapon}>
        {base.weapons.map((w) => (
          <Tile
            key={w.id}
            emoji={w.emoji}
            name={w.name}
            selected={w.id === weaponId}
            onPick={() => setWeapon(w.id)}
            testId={`try-${w.id}`}
          />
        ))}
      </Tiles>
      <Tiles label={t.path}>
        {paths.map((x) => (
          <Tile
            key={x.id}
            emoji={x.emoji}
            name={x.name}
            selected={x === path}
            onPick={() => setPath(x === path ? null : x.id)}
            testId={`try-${x.id}`}
          />
        ))}
      </Tiles>
      {path && <p class="muted small center">{path.desc}</p>}
      {!weapon.bow && (
        <Tiles label={t.shield}>
          {shields.map((x) => (
            <Tile
              key={x.id}
              emoji={x.emoji}
              name={x.name}
              selected={x === shield}
              onPick={() => setShield(x === shield ? null : x.id)}
              testId={`try-${x.id}`}
            />
          ))}
        </Tiles>
      )}
      {shield && <p class="muted small center">{shield.desc}</p>}
      <Tiles label={t.foe}>
        {base.enemies.map((e) => (
          <Tile
            key={e.id}
            emoji={e.emoji}
            name={e.name}
            selected={e.id === enemyId}
            onPick={() => setEnemy(e.id)}
            testId={`try-${e.id}`}
          />
        ))}
      </Tiles>
      <button type="button" class="button button--primary" onClick={start} data-testid="try-fight">
        ⚔️ {lateText.arena.start}
      </button>
    </main>
  );
}
