/** 펫 일터(M8-08f): 데리고 다니지 않는 펫을 일터에 보내고, 할 것을 정해 준다. 한 번에 채울 수도 있다 */
import { useState } from 'preact/hooks';
import { petLevel, petName, petsOf, type Pet } from '../../core/pets';
import {
  hasSeat,
  hasWork,
  isPostOpen,
  orderChoices,
  orderOf,
  petPower,
  postAt,
  postCrew,
  postOf,
  postPower,
  postRoom,
} from '../../core/posts';
import type { GameState } from '../../core/state';
import type { GameData, PetPost } from '../../data';
import { useGameContext } from '../../store/useGame';
import { windowText } from '../windowText';
import { Chip, Detail, Tile, Tiles, gradeLook, itemEmoji, useSay } from '../village/kit';

const ty = windowText.yard;
const tp = ty.posts;

type P = { state: GameState; data: GameData };

/** 일꾼 몇 명 몫인지. 작은 힘도 0으로 보이지 않게 한다 */
const powerText = (n: number) => tp.power(n < 0.1 ? n.toFixed(2) : n.toFixed(1));

export function Posts({ state, data }: P) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const [picked, setPicked] = useState<string | null>(null);
  const open = data.pets.posts.filter((p) => isPostOpen(state, data, p));
  const post = open.find((p) => p.id === picked);
  const { sites, each } = postRoom(state, data);
  const arrange = () => {
    const events = game.dispatch({ type: 'pet/arrange' });
    if (rejected(events)) return;
    const done = events.find((e) => e.type === 'pet/arranged');
    say(tp.arranged(done?.type === 'pet/arranged' ? done.pets : 0));
  };
  return (
    <section class="stack stack--tight" data-testid="pet-posts">
      <h4 class="section-title">🛠️ {tp.title}</h4>
      <div class="chips">
        <Chip testId="post-room">{tp.room(sites, each)}</Chip>
      </div>
      <Tiles label={tp.title}>
        {open.map((p) => {
          const crew = postCrew(state, data, p.id);
          const idle = crew.length > 0 && !hasWork(state, data, p);
          return (
            <Tile
              key={p.id}
              emoji={p.emoji}
              name={p.name}
              sub={crew.length > 0 ? crew.map((x) => x.def.emoji).join('') : '·'}
              badge={idle ? '💤' : undefined}
              selected={p.id === picked}
              onPick={() => setPicked(p.id === picked ? null : p.id)}
              testId={p.id}
            />
          );
        })}
      </Tiles>
      {post && <Post key={post.id} post={post} state={state} data={data} />}
      <button
        type="button"
        class="button"
        disabled={!!state.jobs.active}
        onClick={arrange}
        data-testid="post-arrange"
      >
        ✨ {tp.arrange}
      </button>
    </section>
  );
}

/** 고른 일터 하나 */
function Post({ post, state, data }: P & { post: PetPost }) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const crew = postCrew(state, data, post.id);
  const field = data.pets.fields.find((f) => f.id === post.field)!;
  const region = data.regionById[post.region]!;
  const spare = petsOf(state, data)
    .filter((p) => !state.pets.with.includes(p.own.no) && !crew.some((c) => c.own.no === p.own.no))
    .sort(
      (a, b) =>
        Number(postAt(state, a.own.no) !== null) - Number(postAt(state, b.own.no) !== null) ||
        petPower(data, b, post) - petPower(data, a, post),
    );
  const room = spare.some((p) => hasSeat(state, data, post.id, p.own.no));
  const move = (pet: Pet, to: string | null) => {
    if (rejected(game.dispatch({ type: 'pet/post', pet: pet.own.no, post: to }))) return;
    say(to ? tp.sent(petName(pet), post.name) : tp.home(petName(pet)));
  };
  const shut =
    !hasWork(state, data, post) && post.kind in tp.shut
      ? tp.shut[post.kind as keyof typeof tp.shut]
      : null;
  return (
    <Detail emoji={post.emoji} title={post.name} testId="post-detail">
      <p class="muted small">{post.desc}</p>
      <div class="chips">
        <Chip>📍 {region.name}</Chip>
        <Chip>
          {field.emoji} {field.name}
        </Chip>
        {crew.length > 0 && (
          <Chip tone="good" testId="post-power">
            {powerText(postPower(state, data, post))}
          </Chip>
        )}
      </div>
      {shut && <p class="notice notice--warn small">{shut}</p>}
      {post.kind === 'craft' || post.kind === 'kitchen' || post.kind === 'cart' ? (
        <Order post={post} kind={post.kind} state={state} data={data} />
      ) : null}
      {crew.length > 0 && (
        <Tiles label={post.name} testId="post-crew">
          {crew.map((p) => (
            <Worker
              key={p.own.no}
              pet={p}
              post={post}
              data={data}
              onPick={() => move(p, null)}
              on
            />
          ))}
        </Tiles>
      )}
      {crew.length > 0 && !room && <p class="center muted small">{tp.full}</p>}
      {crew.length === 0 && (
        <p class="center muted small">{spare.length > 0 ? tp.nobody : tp.noPets}</p>
      )}
      {room && (
        <>
          <h4 class="section-title">{tp.send}</h4>
          <Tiles label={tp.send} testId="post-spare">
            {spare.map((p) => (
              <Worker
                key={p.own.no}
                pet={p}
                post={post}
                data={data}
                badge={postOf(data, postAt(state, p.own.no) ?? '')?.emoji}
                onPick={() => move(p, post.id)}
              />
            ))}
          </Tiles>
        </>
      )}
    </Detail>
  );
}

function Worker(p: {
  pet: Pet;
  post: PetPost;
  data: GameData;
  badge?: string | undefined;
  on?: boolean;
  onPick(): void;
}) {
  const { own, def } = p.pet;
  const fits = def.field === p.post.field;
  return (
    <Tile
      emoji={def.emoji}
      grade={def.rarity && gradeLook(p.data, def.rarity)}
      name={`${petName(p.pet)} ${ty.level(petLevel(p.data, p.pet))}`}
      sub={fits ? tp.fits : tp.half}
      tone={fits ? 'up' : 'muted'}
      badge={p.badge}
      selected={!!p.on}
      onPick={p.onPick}
      testId={`worker-${own.no}`}
    />
  );
}

/** 만들 물건 · 만들 음식 · 팔 물건 */
function Order(p: P & { post: PetPost; kind: 'craft' | 'kitchen' | 'cart' }) {
  const { post, kind, state, data } = p;
  const { game } = useGameContext();
  const { rejected } = useSay();
  const choices = orderChoices(state, data, post);
  const now = orderOf(state, data, post);
  if (choices.length === 0) return <p class="notice notice--warn small">{tp.noOrder[kind]}</p>;
  return (
    <>
      <h4 class="section-title">{tp.order[kind]}</h4>
      {!now && <p class="center muted small">{tp.choose}</p>}
      <Tiles label={tp.order[kind]} testId="post-orders">
        {choices.map((id) => {
          const recipe = kind === 'craft' ? data.recipeById[id] : undefined;
          const itemId = recipe?.output.item ?? id;
          return (
            <Tile
              key={id}
              emoji={itemEmoji(data, itemId)}
              name={recipe?.name ?? data.itemById[itemId]?.name ?? id}
              sub={recipe?.inputs.map((i) => `${itemEmoji(data, i.item)}${i.qty}`).join(' ')}
              selected={now === id}
              onPick={() =>
                rejected(
                  game.dispatch({
                    type: 'pet/order',
                    post: post.id,
                    order: now === id ? null : id,
                  }),
                )
              }
              testId={`order-${id}`}
            />
          );
        })}
      </Tiles>
    </>
  );
}

/** 펫 자세히에서: 어디서 일하는지, 일터로 보내기 */
export function SendToWork({ pet, state, data }: P & { pet: Pet }) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const [picking, setPicking] = useState(false);
  const { own, def } = pet;
  const at = postOf(data, postAt(state, own.no) ?? '');
  const busy = !!state.jobs.active;
  const move = (post: PetPost | null) => {
    if (rejected(game.dispatch({ type: 'pet/post', pet: own.no, post: post?.id ?? null }))) return;
    setPicking(false);
    say(post ? tp.sent(petName(pet), post.name) : tp.home(petName(pet)));
  };
  if (at)
    return (
      <div class="button-row" data-testid="pet-at">
        <Chip tone="good">
          {at.emoji} {tp.at(at.name)}
        </Chip>
        <button
          type="button"
          class="button"
          disabled={busy}
          onClick={() => move(null)}
          data-testid="pet-call"
        >
          {tp.call}
        </button>
      </div>
    );
  const free = data.pets.posts
    .filter((p) => isPostOpen(state, data, p) && hasSeat(state, data, p.id, own.no))
    .sort((a, b) => petPower(data, pet, b) - petPower(data, pet, a));
  if (free.length === 0) return null;
  return (
    <>
      <button
        type="button"
        class="button"
        aria-expanded={picking}
        disabled={busy}
        onClick={() => setPicking(!picking)}
        data-testid="pet-work"
      >
        🛠️ {tp.go}
      </button>
      {picking && (
        <Tiles label={tp.go} testId="pet-work-posts">
          {free.map((p) => (
            <Tile
              key={p.id}
              emoji={p.emoji}
              name={p.name}
              sub={p.field === def.field ? tp.fits : tp.half}
              tone={p.field === def.field ? 'up' : 'muted'}
              onPick={() => move(p)}
              testId={`send-${p.id}`}
            />
          ))}
        </Tiles>
      )}
    </>
  );
}
