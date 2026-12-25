/** 뒤뜰(M9-30e): 그림 속 나무·짐승·벌통을 눌러 돌보고, 한 번에 거둔다 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { seasonOf } from '../../core/calendar';
import {
  animalDef,
  blooms,
  branchesOf,
  flowerDef,
  FULL_HEARTS,
  fruitOn,
  giftOf,
  grownTrees,
  groveGoods,
  heartsOf,
  honeyIn,
  isGrown,
  likes,
  quirkOf,
  scionsFor,
  treeDef,
  type Animal,
  type Goods,
  type Hive,
  type Tree,
} from '../../core/grove';
import { NAME_MAX } from '../../core/petNest';
import { hoursLeft, itemCount } from '../../core/selectors';
import type { GameState } from '../../core/state';
import type { GameData } from '../../data';
import { isCalm } from '../../gfx/comfort';
import { useGameContext } from '../../store/useGame';
import { formatMoney } from '../format';
import { ANIMAL_NAMES, groveText as t, QUIRKS } from '../groveText';
import { useJobs } from '../village/jobs';
import {
  Detail,
  Help,
  itemEmoji,
  lotGrade,
  lotName,
  Meter,
  Tile,
  Tiles,
  useSay,
} from '../village/kit';
import { drawGrove, H, hiveBox, penBox, treeBox, W, type Box } from './groveArt';

type Pick = { at: 'tree' | 'pen' | 'hive'; i: number };
interface PartProps {
  state: GameState;
  data: GameData;
}

const seasonName = (data: GameData, id: string | undefined) =>
  data.game.calendar.seasons.find((s) => s.id === id)?.name ?? t.hive.always;
const place = (b: Box) => ({
  left: `${((b.x - b.w / 2) / W) * 100}%`,
  top: `${((b.y - b.h / 2) / H) * 100}%`,
  width: `${(b.w / W) * 100}%`,
  height: `${(b.h / H) * 100}%`,
});
const count = (goods: Goods[]) => goods.reduce((n, g) => n + g.qty, 0);

/** 되돌릴 수 없는 일은 두 번 눌러야 한다 */
function Sure(p: { label: string; sure: string; onDo: () => void; testId: string }) {
  const [asked, setAsked] = useState(false);
  return (
    <button
      type="button"
      class={`button${asked ? ' button--danger' : ''}`}
      onClick={() => (asked ? p.onDo() : setAsked(true))}
      data-testid={p.testId}
    >
      {asked ? p.sure : p.label}
    </button>
  );
}

export function GroveView({ state, data }: PartProps) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const jobs = useJobs();
  const canvas = useRef<HTMLCanvasElement>(null);
  const shown = useRef(state);
  shown.current = state;
  const love = useRef<{ id: number; at: number } | null>(null);
  const { grove, clock } = state;
  const [pick, setPick] = useState<Pick>({ at: 'tree', i: 0 });
  const peek = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (!first.current) peek.current?.scrollIntoView({ block: 'nearest' });
    first.current = false;
  }, [pick]);

  useEffect(() => {
    const c = canvas.current;
    const g = c?.getContext('2d');
    if (!c || !g) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = W * dpr;
    c.height = H * dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const calm = isCalm();
    let raf = 0;
    let last = -1e9;
    const paint = (now: number) => {
      raf = requestAnimationFrame(paint);
      if (now - last < (calm ? 200 : 40)) return;
      last = now;
      const k = love.current ? (now - love.current.at) / 1100 : 1;
      drawGrove(
        g,
        data,
        shown.current,
        calm ? 0 : now,
        love.current && k < 1 ? { id: love.current.id, k: Math.max(0, k) } : null,
      );
    };
    raf = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(raf);
  }, []);

  const goods = groveGoods(state, data);
  const gather = () => {
    const events = game.dispatch({ type: 'grove/gather' });
    if (rejected(events)) return;
    const done = events.find((e) => e.type === 'grove/gathered');
    if (done?.type !== 'grove/gathered') return;
    const gold = done.items.some((i) => data.grove.animals.some((a) => a.treasure === i.itemId));
    say({
      message:
        t.gathered(
          done.items
            .slice(0, 1)
            .map((i) => `${itemEmoji(data, i.itemId)}${lotName(data, i)} ${i.qty}개`)
            .join(', '),
          done.items.length - 1,
        ) + (gold ? ` ${t.gold}` : ''),
      ...(gold && { celebrate: true }),
    });
  };

  const spots: { key: string; pick: Pick; box: Box; label: string; ready: number }[] = [
    ...Array.from({ length: data.grove.spots }, (_, i) => {
      const tree = grove.trees[i];
      return {
        key: `tree-${i}`,
        pick: { at: 'tree' as const, i },
        box: treeBox(i),
        label: tree ? treeDef(data, tree.kind)!.name : t.emptySpot,
        ready: tree ? count(branchesOf(tree).flatMap((b) => fruitOn(state, data, b).goods)) : 0,
      };
    }),
    ...Array.from({ length: Math.min(data.grove.hives, grove.hives.length + 1) }, (_, i) => {
      const hive = grove.hives[i];
      return {
        key: `hive-${i}`,
        pick: { at: 'hive' as const, i },
        box: hiveBox(i),
        label: hive ? flowerDef(data, hive.flower)!.name : t.emptyHive,
        ready: hive ? count(honeyIn(state, data, hive).goods) : 0,
      };
    }),
    ...Array.from({ length: Math.min(data.grove.pens, grove.animals.length + 1) }, (_, i) => {
      const a = grove.animals[i];
      return {
        key: `pen-${i}`,
        pick: { at: 'pen' as const, i },
        box: penBox(i),
        label: a?.name ?? t.emptyPen,
        ready: a ? count(giftOf(state, data, a).goods) : 0,
      };
    }),
  ];
  const tree = pick.at === 'tree' ? grove.trees[pick.i] : null;
  const animal = pick.at === 'pen' ? grove.animals[pick.i] : null;
  const hive = pick.at === 'hive' ? grove.hives[pick.i] : null;
  const props = { state, data };

  return (
    <div class="stack" data-testid="grove">
      <div class="grove">
        <canvas ref={canvas} class="grove__canvas" aria-hidden="true" />
        {spots.map((s) => (
          <button
            key={s.key}
            type="button"
            class={`grove__spot${s.pick.at === pick.at && s.pick.i === pick.i ? ' is-on' : ''}`}
            style={place(s.box)}
            aria-label={s.ready ? `${s.label}, ${t.ready(s.ready)}` : s.label}
            aria-pressed={s.pick.at === pick.at && s.pick.i === pick.i}
            onClick={() => setPick(s.pick)}
            data-testid={s.key}
          >
            {s.ready > 0 && <span class="grove__ready">{s.ready}</span>}
            {s.pick.at === 'pen' && grove.animals[s.pick.i] && (
              <span class="grove__name">{s.label}</span>
            )}
          </button>
        ))}
      </div>
      {goods.length > 0 ? (
        <button
          type="button"
          class="button button--primary button--go"
          disabled={jobs.busy || hoursLeft(state, data) < data.grove.hours}
          onClick={gather}
          data-testid="grove-gather"
        >
          🧺 {t.gather(data.grove.hours)}
        </button>
      ) : (
        (grownTrees(state).length > 0 || grove.animals.length > 0 || grove.hives.length > 0) && (
          <p class="muted small center">{t.nothing}</p>
        )
      )}
      <div ref={peek} class="grove__peek" aria-hidden="true" />
      {pick.at === 'tree' &&
        (tree ? (
          <TreePart key={`t${pick.i}-${tree.grown}`} {...props} tree={tree} spot={pick.i} />
        ) : (
          <PlantPart key={`p${pick.i}`} {...props} spot={pick.i} />
        ))}
      {pick.at === 'pen' &&
        (animal ? (
          <AnimalPart
            key={`a${animal.id}`}
            {...props}
            animal={animal}
            onLove={() => (love.current = { id: animal.id, at: performance.now() })}
          />
        ) : (
          <BuyPart key={`b${grove.animals.length}`} {...props} />
        ))}
      {pick.at === 'hive' && (
        <HivePart
          key={`h${pick.i}-${hive?.flower}-${clock.day}`}
          {...props}
          hive={hive ?? null}
          i={pick.i}
        />
      )}
      <Help>
        {t.help.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </Help>
    </div>
  );
}

function PlantPart({ state, data, spot }: PartProps & { spot: number }) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const now = seasonOf(data, state.clock.day + data.grove.growDays).id;
  const [kind, setKind] = useState(
    (data.grove.trees.find((x) => x.season === now) ?? data.grove.trees[0]!).id,
  );
  const def = treeDef(data, kind)!;
  const plant = () => {
    if (rejected(game.dispatch({ type: 'grove/plant', spot, kind }))) return;
    say(t.tree.planted(def.name, data.grove.growDays));
  };
  return (
    <Detail emoji="🌱" title={t.tree.choose} still>
      <Tiles label={t.tree.choose}>
        {data.grove.trees.map((x) => (
          <Tile
            key={x.id}
            emoji={itemEmoji(data, x.item)}
            name={x.name}
            sub={`${seasonName(data, x.season)} · ${formatMoney(x.price)}`}
            selected={x.id === kind}
            onPick={() => setKind(x.id)}
            testId={`sapling-${x.id}`}
          />
        ))}
      </Tiles>
      <p>
        {t.tree.bears(seasonName(data, def.season), data.itemById[def.item]!.name, def.qty)} ·{' '}
        {t.tree.growing(data.grove.growDays)}
      </p>
      <button
        type="button"
        class="button button--primary button--go"
        disabled={state.player.money < def.price}
        onClick={plant}
        data-testid="grove-plant"
      >
        🌱 {t.tree.plant(def.name)} · {formatMoney(def.price)}
      </button>
    </Detail>
  );
}

function TreePart({ state, data, tree, spot }: PartProps & { tree: Tree; spot: number }) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const def = treeDef(data, tree.kind)!;
  const { day } = state.clock;
  const grown = isGrown(tree, day);
  const scions = scionsFor(state, data, spot);
  const graft = (kind: string) => {
    if (rejected(game.dispatch({ type: 'grove/graft', spot, kind }))) return;
    say({ message: t.tree.grafted(treeDef(data, kind)!.name), celebrate: true });
  };
  const fell = () => {
    if (!rejected(game.dispatch({ type: 'grove/fell', spot }))) say(t.tree.felled);
  };
  return (
    <Detail
      emoji={itemEmoji(data, def.item)}
      title={tree.graft ? `${def.name} + ${treeDef(data, tree.graft.kind)!.name}` : def.name}
      testId="grove-tree"
      still
    >
      {grown ? (
        branchesOf(tree).map((b) => {
          const d = treeDef(data, b.kind)!;
          const item = data.itemById[d.item]!;
          const n = count(fruitOn(state, data, b).goods);
          return (
            <p key={b.kind}>
              {itemEmoji(data, d.item)}{' '}
              {n
                ? t.tree.onTree(item.name, n)
                : seasonOf(data, day).id === d.season
                  ? t.tree.none
                  : t.tree.asleep(seasonName(data, d.season))}{' '}
              <span class="muted small">
                ({t.tree.bears(seasonName(data, d.season), item.name, d.qty)})
              </span>
            </p>
          );
        })
      ) : (
        <>
          <Meter
            value={data.grove.growDays - (tree.grown - day)}
            max={data.grove.growDays}
            label={def.name}
            tone="good"
          />
          <p class="muted">{t.tree.growing(tree.grown - day)}</p>
        </>
      )}
      {grown && !tree.graft && (
        <>
          <h4 class="section-title">{t.tree.graft}</h4>
          <p class="muted small">{scions.length ? t.tree.graftHelp : t.tree.graftWait}</p>
          {scions.length > 0 && (
            <Tiles label={t.tree.graft}>
              {scions.map((x) => (
                <Tile
                  key={x.id}
                  emoji={itemEmoji(data, x.item)}
                  name={x.name}
                  sub={formatMoney(data.grove.graftPrice)}
                  disabled={state.player.money < data.grove.graftPrice}
                  onPick={() => graft(x.id)}
                  testId={`graft-${x.id}`}
                />
              ))}
            </Tiles>
          )}
        </>
      )}
      <Sure label={`🪓 ${t.tree.fell}`} sure={t.tree.fellSure} onDo={fell} testId="grove-fell" />
    </Detail>
  );
}

function BuyPart({ state, data }: PartProps) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const [kind, setKind] = useState(data.grove.animals[0]!.id);
  const def = animalDef(data, kind)!;
  const used = state.grove.animals.map((a) => a.name);
  const from = state.grove.nextId % ANIMAL_NAMES.length;
  const name =
    [...ANIMAL_NAMES.slice(from), ...ANIMAL_NAMES.slice(0, from)].find((n) => !used.includes(n)) ??
    def.name;
  const buy = () => {
    if (rejected(game.dispatch({ type: 'grove/buy', kind, name }))) return;
    say(t.animal.bought(name));
  };
  return (
    <Detail emoji="🐾" title={t.animal.choose} still>
      <Tiles label={t.animal.choose}>
        {data.grove.animals.map((x) => (
          <Tile
            key={x.id}
            emoji={x.emoji}
            name={x.name}
            sub={formatMoney(x.price)}
            selected={x.id === kind}
            onPick={() => setKind(x.id)}
            testId={`buy-${x.id}`}
          />
        ))}
      </Tiles>
      <p>{t.animal.gives(def.every, data.itemById[def.item]!.name, def.qty)}</p>
      <button
        type="button"
        class="button button--primary button--go"
        disabled={state.player.money < def.price}
        onClick={buy}
        data-testid="grove-buy"
      >
        {def.emoji} {t.animal.buy(def.name)} · {formatMoney(def.price)}
      </button>
    </Detail>
  );
}

function AnimalPart({
  state,
  data,
  animal: a,
  onLove,
}: PartProps & { animal: Animal; onLove: () => void }) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const [name, setName] = useState(a.name);
  const def = animalDef(data, a.kind)!;
  const hearts = heartsOf(data, a);
  const { day } = state.clock;
  const { goods } = giftOf(state, data, a);
  const liked = likes(state, data, a);
  const feeds = data.farm.crops.filter((c) => itemCount(state, c.item) > 0);
  const { perHeart } = data.grove.love;
  const act = (
    action:
      { type: 'grove/stroke'; id: number } | { type: 'grove/feed'; id: number; itemId: string },
  ) => {
    const events = game.dispatch(action);
    if (rejected(events)) return;
    const e = events.find((x) => x.type === 'grove/closer');
    if (e?.type !== 'grove/closer') return;
    onLove();
    const line =
      action.type === 'grove/stroke'
        ? t.animal.happy(a.name)
        : e.liked
          ? t.animal.loved(a.name, data.itemById[action.itemId]!.name)
          : t.animal.ate(a.name);
    say({ message: line + (e.up ? t.animal.up(e.hearts) : ''), ...(e.up && { celebrate: true }) });
  };
  const rename = () => {
    if (rejected(game.dispatch({ type: 'grove/name', id: a.id, name }))) return;
    const now = game.getState().grove.animals.find((x) => x.id === a.id)!.name;
    setName(now);
    say(t.animal.renamed(now));
  };
  const part = () => {
    if (!rejected(game.dispatch({ type: 'grove/part', id: a.id }))) say(t.animal.parted(a.name));
  };
  return (
    <Detail emoji={def.emoji} title={a.name} testId="grove-animal" still>
      <p role="img" aria-label={t.animal.hearts(hearts)} data-testid="grove-hearts">
        {'❤️'.repeat(hearts)}
        {'🤍'.repeat(FULL_HEARTS - hearts)}
      </p>
      {hearts < FULL_HEARTS && (
        <Meter value={a.love % perHeart} max={perHeart} label={t.animal.hearts(hearts + 1)} />
      )}
      <p>{QUIRKS[quirkOf(state, a, QUIRKS.length)]}</p>
      <p>
        {goods.length
          ? goods
              .map((g) =>
                t.animal.waiting(`${itemEmoji(data, g.itemId)} ${lotName(data, g)}`, g.qty),
              )
              .join(' ')
          : t.animal.next}{' '}
        <span class="muted small">
          ({t.animal.gives(def.every, data.itemById[def.item]!.name, def.qty)})
        </span>
      </p>
      <button
        type="button"
        class="button button--primary button--go"
        disabled={a.stroked === day}
        onClick={() => act({ type: 'grove/stroke', id: a.id })}
        data-testid="grove-stroke"
      >
        🤲 {a.stroked === day ? t.animal.stroked : t.animal.stroke}
      </button>
      <h4 class="section-title">🥬 {a.fed === day ? t.animal.fed : t.animal.feed}</h4>
      <p class="muted small" data-testid="grove-likes">
        {a.known ? t.animal.likes(data.itemById[liked]!.name) : t.animal.unknown}
      </p>
      {a.fed !== day &&
        (feeds.length === 0 ? (
          <p class="muted small">{t.animal.noFeed}</p>
        ) : (
          <Tiles label={t.animal.feed}>
            {feeds.map(({ item }) => (
              <Tile
                key={item}
                emoji={itemEmoji(data, item)}
                name={data.itemById[item]!.name}
                count={itemCount(state, item)}
                grade={lotGrade(data, { itemId: item })}
                badge={a.known && item === liked ? '💗' : undefined}
                onPick={() => act({ type: 'grove/feed', id: a.id, itemId: item })}
                testId={`feed-${item}`}
              />
            ))}
          </Tiles>
        ))}
      <form
        class="pet-name"
        onSubmit={(e) => {
          e.preventDefault();
          rename();
        }}
      >
        <input
          type="text"
          maxLength={NAME_MAX}
          value={name}
          aria-label={t.animal.name}
          onInput={(e) => setName(e.currentTarget.value)}
          data-testid="grove-name"
        />
        <button type="submit" class="button" data-testid="grove-rename">
          {t.animal.rename}
        </button>
      </form>
      <Sure
        label={t.animal.part(formatMoney(Math.floor(def.price / 2)))}
        sure={t.animal.partSure}
        onDo={part}
        testId="grove-part"
      />
    </Detail>
  );
}

function HivePart({ state, data, hive, i }: PartProps & { hive: Hive | null; i: number }) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const { day } = state.clock;
  const { flowers, hivePrice } = data.grove;
  const open = flowers.find((f) => blooms(state, data, f, day));
  const [picked, setPicked] = useState((hive ? hive.flower : open?.id) ?? flowers[0]!.id);
  const flower = flowerDef(data, picked)!;
  const same = hive?.flower === picked;
  const here = hive && flowerDef(data, hive.flower)!;
  const honey = hive ? honeyIn(state, data, hive).goods : [];
  const go = () => {
    const events = hive
      ? game.dispatch({ type: 'grove/move', hive: i, flower: picked })
      : game.dispatch({ type: 'grove/hive', flower: picked });
    if (!rejected(events)) say(t.hive.done(flower.name));
  };
  return (
    <Detail emoji="🐝" title={here ? here.name : t.hive.choose} testId="grove-hive" still>
      {here && (
        <p>
          {honey[0]
            ? t.hive.honey(
                `${itemEmoji(data, honey[0].itemId)} ${data.itemById[honey[0].itemId]!.name}`,
                honey[0].qty,
              )
            : blooms(state, data, here, day)
              ? t.hive.open
              : t.hive.shut}
        </p>
      )}
      <Tiles label={t.hive.choose}>
        {flowers.map((f) => (
          <Tile
            key={f.id}
            emoji={f.emoji}
            name={f.name}
            sub={f.season ? seasonName(data, f.season) : t.hive.always}
            tone={blooms(state, data, f, day) ? 'up' : 'muted'}
            badge={hive?.flower === f.id ? '🐝' : undefined}
            selected={picked === f.id}
            onPick={() => setPicked(f.id)}
            testId={`flower-${f.id}`}
          />
        ))}
      </Tiles>
      <p>
        {itemEmoji(data, flower.item)}{' '}
        {t.animal.gives(
          data.grove.honeyEvery,
          data.itemById[flower.item]!.name,
          data.grove.honeyQty,
        )}
      </p>
      {!flower.season && <p class="muted small">{t.hive.orchard}</p>}
      {!same && (
        <>
          <button
            type="button"
            class="button button--primary button--go"
            disabled={!hive && state.player.money < hivePrice}
            onClick={go}
            data-testid="grove-hive-go"
          >
            🐝 {hive ? t.hive.move : `${t.hive.set} · ${formatMoney(hivePrice)}`}
          </button>
          {honey.length > 0 && <p class="muted small center">{t.hive.moveHelp}</p>}
        </>
      )}
    </Detail>
  );
}
