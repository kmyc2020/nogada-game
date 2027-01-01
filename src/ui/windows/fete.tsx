/** 명절 넷과 이웃 생일(M9-40c, IDEAS 29): 무대 창의 명절 갈피와, 생일을 맞은 이웃의 작은 잔치 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { birthdayGoods, FREE_GIFTS, isFreeGift, nextFete } from '../../core/fete';
import { petLook, petOf } from '../../core/pets';
import type { GameState } from '../../core/state';
import type { FeteDef, GameData, NeighborDef } from '../../data';
import { isCalm } from '../../gfx/comfort';
import { drawFigure, HERO, shadow } from '../../gfx/figure';
import type { FetePlan, FeteResult } from '../../minigames/fete';
import { useGame, useGameContext } from '../../store/useGame';
import { ScenePlayer } from '../chunks';
import { closer } from '../dallaeText';
import { Dialog } from '../components/Dialog';
import { BIRTHDAYS, birthdayText as tb, FETE_LABELS, FETE_LINES, feteText as t } from '../feteText';
import { Chip, itemEmoji, Tile, Tiles, useSay, type WindowProps } from '../village/kit';

const CREW = 4;

export function fetePlan(state: GameState, data: GameData, fete: FeteDef): FetePlan {
  return {
    kind: fete.kind,
    people: data.neighbors.people.map(({ id, name, look }) => ({
      name,
      look,
      line: closer(state, FETE_LINES[id]?.[fete.kind] ?? fete.news),
    })),
    pets: state.pets.with.slice(0, CREW).flatMap((no) => {
      const p = petOf(state, data, no);
      return p ? [{ look: petLook(data, p), sound: p.def.sound }] : [];
    }),
    food: { emoji: fete.food.emoji, name: fete.food.name },
  };
}

export function FetePanel({ state, data }: Pick<WindowProps, 'state' | 'data'>) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const [plan, setPlan] = useState<FetePlan | null>(null);
  const [prize, setPrize] = useState<FeteDef['prize'] | null>(null);
  const { day } = state.clock;
  const { fete, left } = nextFete(data, day);
  const went = state.fete.went[fete.id];
  const today = left === 0;
  const finish = ({ ate, played }: FeteResult) => {
    setPlan(null);
    if (!ate && !played) return say(t.peek);
    const events = game.dispatch({ type: 'fete/enjoy', ate, played });
    if (rejected(events)) return;
    const e = events.find((x) => x.type === 'fete/enjoyed');
    if (e?.type === 'fete/enjoyed' && e.prize) setPrize(fete.prize);
    else say(played ? t.bye[day % t.bye.length]! : t.ate(fete.food.name));
  };
  return (
    <div class="stack" data-testid="fete" data-fete={today ? fete.id : ''}>
      <section class="notice stack stack--tight">
        <strong data-testid="fete-when">
          {fete.emoji} {today ? t.today(fete.name) : t.next(fete.name, left, day + left)}
        </strong>
        <span>{t.rest}</span>
        <span>
          {fete.food.emoji} {t.food(fete.food.name)}
        </span>
        {went === undefined && (
          <span>
            {fete.prize.emoji} {t.prize(fete.prize.name)}
          </span>
        )}
        {today && state.fete.ate === day && <Chip tone="good">{t.ate(fete.food.name)}</Chip>}
        {today && (
          <button
            type="button"
            class="button button--primary button--go"
            onClick={() => setPlan(fetePlan(state, data, fete))}
            data-testid="fete-go"
          >
            {fete.emoji} {went === day ? t.goAgain : t.go}
          </button>
        )}
        <small class="muted">{t.again}</small>
      </section>
      <section class="stack stack--tight">
        <h3 class="section-title">{t.yearTitle}</h3>
        <ul class="plain-list">
          {data.fete.list.map((f) => (
            <li key={f.id}>
              {f.emoji} <strong>{f.name}</strong>{' '}
              <span class="muted">
                {t.date(data.game.calendar.seasons.find((s) => s.id === f.season)!.name, f.day)}
              </span>
              {state.fete.went[f.id] !== undefined && ` ${f.prize.emoji}`}
            </li>
          ))}
        </ul>
      </section>
      {plan && (
        <ScenePlayer
          scene={(s) => s.feteMinigame}
          plan={plan}
          labels={FETE_LABELS[plan.kind]}
          title={`${fete.emoji} ${fete.name}`}
          help={window.matchMedia('(pointer: coarse)').matches ? t.playingTouch : t.playing}
          onFinish={finish}
        />
      )}
      {prize && (
        <Dialog label={t.gotTitle} testId="fete-prize" onClose={() => setPrize(null)}>
          <h2 class="dialog__title center">{t.gotTitle}</h2>
          <p class="center">
            <span class="cook-result__emoji" aria-hidden="true">
              {prize.emoji}
            </span>
            <br />
            <strong>{t.got(prize.name)}</strong>
          </p>
          <button
            type="button"
            class="button button--primary"
            onClick={() => setPrize(null)}
            data-autofocus
            data-testid="fete-prize-close"
          >
            {t.close}
          </button>
        </Dialog>
      )}
    </div>
  );
}

const W = 288;
const H = 150;
const FLAGS = ['#ff8f6b', '#ffd45e', '#8fe3c7', '#9cc4ff', '#ff9fd0'];

/** 생일상 앞의 이웃과 나. 선물을 주면 색종이가 날린다 */
function Party({ def, gift }: { def: NeighborDef; gift: string | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const g = canvas.getContext('2d')!;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    let raf = 0;
    let from = -1;
    const draw = (time: number) => {
      const now = isCalm() ? 0 : time;
      if (from < 0) from = time;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = '#f6dfb8';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#c99a63';
      g.fillRect(0, 108, W, H);
      for (let i = 0; i < 13; i++) {
        const y = 8 + Math.sin((i / 12) * Math.PI) * 14;
        g.fillStyle = FLAGS[i % FLAGS.length]!;
        g.beginPath();
        g.moveTo(i * 23 + 2, y);
        g.lineTo(i * 23 + 20, y);
        g.lineTo(i * 23 + 11, y + 15 + Math.sin(now / 400 + i) * 1.5);
        g.fill();
      }
      const hop = gift ? Math.abs(Math.sin(now / 170)) * 8 : Math.abs(Math.sin(now / 600)) * 1.5;
      for (const [x, look, up, face] of [
        [76, HERO, hop * 0.5, 0.7],
        [212, def.look, hop, -0.7],
      ] as const) {
        shadow(g, x, 112, 22);
        g.save();
        g.translate(x, 82 - up);
        g.scale(2.1, 2.1);
        drawFigure(g, look, { look: face, blink: !!gift, step: gift ? Math.sin(now / 130) : 0 });
        // 고깔
        g.fillStyle = x > 100 ? '#e8574a' : '#6fb7c9';
        g.beginPath();
        g.moveTo(-7, -20);
        g.lineTo(0, -34);
        g.lineTo(7, -20);
        g.fill();
        g.fillStyle = '#fff3c4';
        g.beginPath();
        g.arc(0, -34, 2.4, 0, 7);
        g.fill();
        g.restore();
      }
      // 떡케이크와 촛불
      g.fillStyle = '#8a5a32';
      g.fillRect(106, 104, 76, 8);
      g.fillRect(112, 112, 6, 24);
      g.fillRect(170, 112, 6, 24);
      g.fillStyle = '#fff6e6';
      g.fillRect(120, 84, 48, 20);
      g.fillStyle = '#f7b6c8';
      g.fillRect(120, 80, 48, 7);
      g.fillRect(120, 92, 48, 3);
      for (let i = 0; i < 4; i++) {
        const x = 128 + i * 11;
        g.fillStyle = FLAGS[i]!;
        g.fillRect(x - 1.5, 68, 3, 12);
        if (gift) continue;
        g.fillStyle = '#ffb53e';
        g.beginPath();
        g.ellipse(x + Math.sin(now / 120 + i) * 0.8, 64, 2.6, 4.6, 0, 0, 7);
        g.fill();
      }
      if (gift) {
        g.font = '26px system-ui, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(gift, 212, 22 - hop);
        for (let i = 0; i < 34; i++) {
          const y = ((i * 37 + (time - from) * (0.04 + (i % 4) * 0.012)) % (H + 20)) - 10;
          g.fillStyle = FLAGS[i % FLAGS.length]!;
          g.save();
          g.translate((i * 53) % W, y);
          g.rotate(now / 300 + i);
          g.fillRect(-3, -2, 6, 4);
          g.restore();
        }
      }
      if (!isCalm()) raf = requestAnimationFrame(draw);
    };
    draw(performance.now());
    return () => cancelAnimationFrame(raf);
  }, [def, gift]);
  return <canvas ref={ref} class="party" aria-hidden="true" />;
}

/** 생일을 맞은 이웃을 만났을 때. 축하하고 나면 하던 이야기로 이어 갈 수 있다 */
export function BirthdayDialog(p: { def: NeighborDef; onTalk(): void; onClose(): void }) {
  const { def } = p;
  const { game, data } = useGameContext();
  const state = useGame((s) => s);
  const [gave, setGave] = useState<{ emoji: string; line: string; hearts: number } | null>(null);
  const words = BIRTHDAYS[def.id]!;
  const goods = birthdayGoods(state, data, def).slice(0, 4);
  const give = (gift: string) => {
    const e = game
      .dispatch({ type: 'neighbor/greet', id: def.id, gift })
      .find((x) => x.type === 'neighbor/greeted');
    if (e?.type !== 'neighbor/greeted') return;
    const free = isFreeGift(gift);
    setGave({
      emoji: free ? tb.free[gift].emoji : itemEmoji(data, gift),
      line: words[free ? gift : 'goods'],
      hearts: e.hearts,
    });
  };
  return (
    <Dialog label={tb.title(def.name)} testId="birthday" onClose={p.onClose}>
      <h2 class="dialog__title center">{tb.title(def.name)}</h2>
      <Party def={def} gift={gave?.emoji ?? null} />
      <p class="talk__say" role="status" data-testid="birthday-say">
        {closer(state, gave ? gave.line : words.hello)}
      </p>
      {gave ? (
        <p class="center">
          <Chip tone="good">💗 {tb.happy(gave.hearts)}</Chip>
        </p>
      ) : (
        <section class="stack stack--tight">
          <h3 class="section-title">🎁 {tb.pick}</h3>
          <Tiles label={tb.pick}>
            {FREE_GIFTS.map((id) => (
              <Tile
                key={id}
                emoji={tb.free[id].emoji}
                name={tb.free[id].name}
                onPick={() => give(id)}
                testId={`gift-${id}`}
              />
            ))}
            {goods.map((id) => (
              <Tile
                key={id}
                emoji={itemEmoji(data, id)}
                name={data.itemById[id]!.name}
                sub="💗💗"
                tone="up"
                onPick={() => give(id)}
                testId={`gift-${id}`}
              />
            ))}
          </Tiles>
        </section>
      )}
      <div class="button-row">
        {gave && (
          <button
            type="button"
            class="button button--primary"
            onClick={p.onTalk}
            data-testid="birthday-talk"
          >
            💬 {tb.more}
          </button>
        )}
        <button
          type="button"
          class="button"
          onClick={p.onClose}
          data-autofocus
          data-testid="birthday-close"
        >
          {gave ? tb.bye : tb.later}
        </button>
      </div>
    </Dialog>
  );
}
