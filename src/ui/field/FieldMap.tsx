/** 필드 지도: 숲길의 차례와, 지금 있는 곳의 작은 그림 */
import { wayHere } from '../../core/ways';
import { NoteChip } from '../windows/note';
import { palsFor, palUses } from '../../core/jobs/pal';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { doorFoeId, hasScent, scrollsLeft } from '../../core/field';
import { fieldTripFor } from '../../core/fieldPlan';
import { secretHere } from '../../core/secrets';
import type { FieldDef, GameData } from '../../data';
import { useGame, useGameContext } from '../../store/useGame';
import { drawGround } from '../../world/art';
import { Dialog } from '../components/Dialog';
import { fieldText } from '../fieldText';
import { FieldRoad } from './FieldRoad';

const t = fieldText;
/** 작은 그림의 폭(px) */
const MINI_W = 190;

/** 타고 가야 닿는 길을 처음 열어 주는 펫(M9-05 ③) */
const RIDERS = { water: 'pet.little_imugi', cliff: 'pet.tiny_spider', rock: 'pet.charcoal_pig' };

/** 숨은 곳을 여는 것의 그림: 화약, 동료, 그림 쪽지, 발자국 */
export function secretKeyEmoji(data: GameData, { open }: FieldDef['secrets'][number]): string {
  if (open.by === 'bomb') return data.itemById[data.jobs.explore.params.bombItem]!.emoji;
  if (open.by === 'clue') return '📜';
  if (open.by === 'skill') return '✨';
  if (open.by === 'ride') return data.petById[RIDERS[open.way]]!.emoji;
  return open.by === 'pet' ? data.petById[open.pet]!.emoji : '🐾';
}

export function FieldMapDialog(props: {
  field: FieldDef;
  season: string;
  /** 장면이 알려 주는 지금 모습(내 자리, 싸우는 중인지) */
  look: Readonly<Record<string, unknown>> | null;
  onScroll(): void;
  /** 지닌 쪽지를 펼쳐 본다(M9-30i) */
  onNote?: () => void;
  onClose(): void;
}) {
  const { game, data } = useGameContext();
  const { field } = props;
  const fields = useGame((s) => s.fields);
  const scrolls = useGame(scrollsLeft);
  const canvas = useRef<HTMLCanvasElement>(null);
  const me = props.look?.me as { x: number; y: number } | undefined;
  // 싸우다 말고 주문서로 빠져나갈 수는 없다
  const fighting = props.look?.phase === 'fight';
  const trip = fieldTripFor(game.getState(), data);
  const way = wayHere(game.getState(), data);
  const tracks = trip?.tracks ? trip : null;
  // 세 발 까마귀(M8-08e)는 쪽지로만 아는 곳 말고는 모두 비춰 준다
  const scouted =
    palUses({ pals: palsFor(game.getState(), data, data.jobs.explore.id) }, 'scout') > 0;
  // 흰 범 새끼(M8-06c)는 특이한 적의 자리를 냄새로 안다
  const smelled =
    trip && hasScent(game.getState(), data)
      ? trip.foes.filter((f) => data.enemyById[f.foeId]!.tint)
      : [];
  const k = MINI_W / field.width;
  useLayoutEffect(() => {
    const el = canvas.current!;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    el.width = Math.round(MINI_W * dpr);
    el.height = Math.round(field.height * k * dpr);
    const g = el.getContext('2d')!;
    g.scale(k * dpr, k * dpr);
    drawGround(g, field, props.season, { x: 0, y: 0, w: field.width, h: field.height });
    g.fillStyle = 'rgba(38,84,48,0.6)';
    for (const p of field.props) {
      if (p.kind !== 'bamboo' && p.kind !== 'pine' && p.kind !== 'tree') continue;
      g.beginPath();
      g.arc(p.x, p.y, 13, 0, 7);
      g.fill();
    }
  }, []);
  const pin = (at: readonly [number, number], emoji: string, id: string, size = '') => (
    <span
      key={id}
      class={`mini-map__pin${size && ` ${size}`}`}
      style={{
        left: `${Math.max(5, Math.min(95, (at[0] / field.width) * 100))}%`,
        top: `${Math.max(4, Math.min(96, (at[1] / field.height) * 100))}%`,
      }}
      data-pin={id}
    >
      {emoji}
    </span>
  );
  const day = fields.days[field.id];
  const item = data.itemById[data.fields.params.scroll]!;
  return (
    <Dialog label={t.map} testId="field-map-dialog" onClose={props.onClose}>
      <h2 class="dialog__title">🗺️ {t.map}</h2>
      <FieldRoad fieldId={field.id} here={field.id} />
      <div class="mini-map">
        <canvas
          ref={canvas}
          style={{ width: `${MINI_W}px`, height: `${Math.round(field.height * k)}px` }}
        />
        {field.exits.map((e) =>
          pin(e.at, data.fieldById[e.to]?.emoji ?? data.regionById[e.to]!.emoji, e.to),
        )}
        {tracks?.nodes.map((n) =>
          pin(n.at, data.itemById[n.itemId]!.emoji, `node-${n.index}`, 'is-track'),
        )}
        {(tracks?.foes ?? smelled).map((f) => {
          const { emoji, tint } = data.enemyById[f.foeId]!;
          return pin(f.at, `${tint ? '✨' : ''}${emoji}`, `foe-${f.index}`, 'is-track');
        })}
        {pin(field.fire, day?.rested ? '🪵' : '🔥', 'fire')}
        {field.doors.map((d) =>
          pin(
            d.at,
            d.id in fields.doors ? data.enemyById[doorFoeId(data, field, d)]!.emoji : '❔',
            d.id,
          ),
        )}
        {way && pin(way.look, way.emoji, way.id)}
        {field.work && pin(field.work.at, data.jobById[field.work.job]!.emoji, field.work.id)}
        {field.secrets
          .filter((s) => secretHere(game.getState(), data, s))
          .filter((s) => s.id in fields.secrets || (scouted && s.open.by !== 'clue'))
          .map((s) =>
            pin(
              s.look ?? s.at,
              (fields.secrets[s.id] ?? 0) > 0 ? '🎁' : `${secretKeyEmoji(data, s)}?`,
              s.id,
              'is-secret',
            ),
          )}
        {trip?.bundles.map((b) => pin(b.at, '🎒', `bundle-${b.no}`))}
        {me && pin([me.x, me.y], '📍', 'me', 'is-me')}
      </div>
      {props.onNote && <NoteChip onOpen={props.onNote} />}
      <div class="button-row">
        <button
          type="button"
          class="button"
          disabled={scrolls === 0 || fighting}
          onClick={props.onScroll}
          data-testid="field-scroll"
        >
          {item.emoji} {t.scroll(item.name, scrolls)}
        </button>
        <button
          type="button"
          class="button button--primary"
          onClick={props.onClose}
          data-testid="field-map-close"
          data-autofocus
        >
          {t.goOn}
        </button>
      </div>
    </Dialog>
  );
}
