/** 그림일기(M9-50a): 처음 해낸 일 서른 장을 한 장씩 넘겨 본다. 장부의 '일기' 갈래에서 열 때 받는다 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { seasonOf } from '../../core/calendar';
import { DIARY_IDS, firstOf } from '../../core/diary';
import type { DiaryPage } from '../../core/diaryState';
import { outfitOf } from '../../core/outfit';
import { PET_RANKS, petGrade } from '../../core/pets';
import type { GameState } from '../../core/state';
import type { GameData } from '../../data';
import { DIARY, type DiaryDef } from '../../data/diary';
import type { Look } from '../../data/schema';
import { DIARY_H, DIARY_W, drawBlank, drawDiary, type DiaryScene } from '../../world/diaryArt';
import { diaryText as t } from '../diaryText';
import { Help } from '../village/kit';

type Thing = { emoji?: string; name: string; look?: Look | undefined; lord?: DiaryScene['lord'] };

/** 그때의 그것이 무엇이었는지. 이제 없는 것이면 그 장의 제목으로 부른다 */
function thingOf(data: GameData, id: string, what: string): Thing | undefined {
  const item = data.itemById[what];
  if (item) return item;
  switch (id) {
    case 'pet':
    case 'grown':
      return data.petById[what];
    case 'boss': {
      const site = data.trailById[what];
      return site && data.enemyById[site.boss.foe];
    }
    case 'path':
      return data.fieldById[what];
    case 'grade':
      return data.gradeById[what];
    case 'travel':
      return data.regionById[what];
    case 'shop':
      return data.shop.spots.find((x) => x.id === what);
    case 'worker':
      return data.workers.people.find((x) => x.id === what);
    case 'friend':
    case 'birthday':
      return data.neighborById[what];
    case 'fete':
      return data.fete.list.find((x) => x.id === what);
    case 'inn':
      return data.inn.rivals.find((x) => x.id === what);
    case 'fair':
      return (
        data.fair.contests.find((x) => x.id === what) ??
        data.fair.masters.find((x) => x.id === what)
      );
    case 'lord': {
      const lord = data.jobs.fishing.lords.find((x) => x.zone === what);
      return lord && { emoji: '🐋', name: lord.name, lord };
    }
  }
  return undefined;
}

export interface DiaryLeaf {
  def: DiaryDef;
  /** 해냈으면 처음 것의 ID(없으면 빈 글), 아직이면 null */
  what: string | null;
  /** 그날의 모습. 일기를 쓰기 전의 일이면 없다 */
  page: DiaryPage | undefined;
}

/** 날짜 있는 장부터 차례로, 그다음 빛바랜 장, 끝에 빈 장 */
export function leaves(state: GameState, data: GameData): DiaryLeaf[] {
  const list = DIARY.filter((d) => DIARY_IDS.includes(d.id)).map((def) => {
    const page = state.diary.pages[def.id];
    return { def, page, what: page ? (page.what ?? '') : firstOf(state, data, def.id) };
  });
  const rank = (l: DiaryLeaf) => (l.page ? l.page.day : l.what !== null ? 1e8 : 1e9);
  return list.sort((a, b) => rank(a) - rank(b));
}

/** 빛바랜 장의 모습: 옷은 처음 것, 철은 장마다 다르게, 날은 늘 맑게 */
function sceneOf(data: GameData, { def, what, page }: DiaryLeaf): DiaryScene {
  const thing = what ? thingOf(data, def.id, what) : undefined;
  const { seasons } = data.game.calendar;
  const [hat, top, feet] = page?.wear ?? [];
  const body = outfitOf(data, top ?? undefined)?.look;
  return {
    id: def.id,
    seasonId: page
      ? seasonOf(data, page.day).id
      : seasons[DIARY_IDS.indexOf(def.id) % (seasons.length - 1)]!.id,
    weatherId: page?.weather ?? 'weather.clear',
    hour: page?.hour ?? 10,
    wear: {
      robe: page?.robe,
      hat: outfitOf(data, hat ?? undefined)?.look.hat,
      shirt: body?.shirt,
      trim: body?.trim,
      shoes: outfitOf(data, feet ?? undefined)?.look.shoes,
    },
    pets: (page?.pets ?? []).flatMap((p) => {
      const pet = data.petById[p.kind];
      return pet
        ? [
            {
              emoji: pet.emoji,
              form: p.form,
              rank: PET_RANKS.indexOf(petGrade(pet)),
              coat: data.pets.coats.find((c) => c.id === p.coat)?.color ?? null,
            },
          ]
        : [];
    }),
    thing: thing?.emoji ?? def.emoji,
    person: thing?.look,
    lord: thing?.lord,
    fete: data.fete.list.find((f) => f.id === what)?.kind,
    faded: !page,
  };
}

function Picture({ data, leaf }: { data: GameData; leaf: DiaryLeaf }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext('2d');
    if (!canvas || !g) return;
    const scene = leaf.what === null ? null : sceneOf(data, leaf);
    const draw = () => {
      const dpr = Math.min(3, window.devicePixelRatio || 1);
      const k = Math.max(1, (canvas.clientWidth * dpr) / DIARY_W);
      canvas.width = Math.round(DIARY_W * k);
      canvas.height = Math.round(DIARY_H * k);
      g.setTransform(k, 0, 0, k, 0, 0);
      if (scene) drawDiary(g, scene);
      else drawBlank(g);
    };
    draw();
    // 직접 그린 펫 그림은 조금 늦게 온다
    const again = scene && setTimeout(draw, 400);
    window.addEventListener('resize', draw);
    return () => {
      if (again) clearTimeout(again);
      window.removeEventListener('resize', draw);
    };
  }, [leaf.def.id, leaf.what, leaf.page]);
  return (
    <canvas
      ref={ref}
      class="diary__picture"
      style={{ aspectRatio: `${DIARY_W} / ${DIARY_H}` }}
      role="img"
      aria-label={leaf.what === null ? t.blank : leaf.def.title}
    />
  );
}

export function DiaryView({ state, data }: { state: GameState; data: GameData }) {
  const list = leaves(state, data);
  const done = list.filter((l) => l.what !== null).length;
  const dated = list.filter((l) => l.page).length;
  // 가장 새로운 장을 펴 둔다
  const [i, setI] = useState(Math.max(0, dated - 1));
  const leaf = list[i]!;
  const { def, what, page } = leaf;
  const go = (to: number) => setI(Math.max(0, Math.min(list.length - 1, to)));
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const step = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
      if (step) setI((n) => Math.max(0, Math.min(list.length - 1, n + step)));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [list.length]);
  const season = page && seasonOf(data, page.day);
  const weather = page && data.world.weather.kinds.find((w) => w.id === page.weather);
  const name = (what && thingOf(data, def.id, what)?.name) || def.title;
  return (
    <div class="stack" data-testid="diary">
      <h3 class="section-title">📔 {t.title(done, list.length)}</h3>
      <article class={`diary${what === null ? ' is-blank' : ''}`} data-testid="diary-page">
        <p class="diary__head">
          {page && season && weather ? (
            <>
              <span>{t.when(page.day, `${season.emoji} ${season.name}`)}</span>
              <span>{t.weather(weather.emoji, weather.name)}</span>
            </>
          ) : (
            <span>{what === null ? t.blank : t.faded}</span>
          )}
        </p>
        <Picture data={data} leaf={leaf} />
        <h4 class="diary__title">{what === null ? '???' : `${def.emoji} ${def.title}`}</h4>
        <p class="diary__text" data-testid="diary-text">
          {what === null ? def.hint : def.text.replace('{x}', name)}
        </p>
      </article>
      <div class="diary__turn">
        <button
          type="button"
          class="button"
          disabled={i === 0}
          onClick={() => go(i - 1)}
          data-testid="diary-prev"
        >
          ◀ {t.prev}
        </button>
        <span aria-live="polite">{t.page(i + 1, list.length)}</span>
        <button
          type="button"
          class="button"
          disabled={i === list.length - 1}
          onClick={() => go(i + 1)}
          data-testid="diary-next"
        >
          {t.next} ▶
        </button>
      </div>
      <div class="diary__all" role="group" aria-label={t.all}>
        {list.map((l, n) => (
          <button
            key={l.def.id}
            type="button"
            class={`diary__dot${n === i ? ' is-on' : ''}`}
            aria-pressed={n === i}
            aria-label={l.what === null ? `${n + 1}. ${t.blank}` : l.def.title}
            onClick={() => go(n)}
            data-testid={`diary-${l.def.id}`}
          >
            {l.what === null ? '·' : l.def.emoji}
          </button>
        ))}
      </div>
      <Help>
        {t.help.map((x) => (
          <p key={x}>{x}</p>
        ))}
      </Help>
    </div>
  );
}
