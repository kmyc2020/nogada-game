/** 마을 문(M8-08a): 준비물을 챙겨 숲으로 걸어 나간다. 문 쪽으로 계속 걸으면 이 창 없이 바로 나선다 */
import { crossMinOf } from '../../core/road';
import { useState } from 'preact/hooks';
import { bossTired } from '../../core/explore';
import { blizzardAt, fieldSky, roadOf } from '../../core/field';
import { minutesLeftOf } from '../../core/time';
import { isUnlocked } from '../../core/progression';
import type { GameState } from '../../core/state';
import type { FieldDef, GameData } from '../../data';
import { readSettings } from '../../store/settings';
import { useGameContext } from '../../store/useGame';
import { FieldRoad } from '../field/FieldRoad';
import { bladeText } from '../fairText';
import { fieldText } from '../fieldText';
import { text } from '../text.ko';
import { fitPack, useJobs } from '../village/jobs';
import { FindOdds, Help, useSay, type WindowProps } from '../village/kit';
import { Closed, Friends, GearChips, PackPicker, TrailTabs, WornNotice } from './trail';

const tr = text.village.trail;
const t = fieldText;

export function FieldWindow({ state, data, place }: WindowProps) {
  const field = data.fieldById[place.window.site!]!;
  const open = isUnlocked(state, data, field.unlock);
  return (
    <TrailTabs data={data} label={t.tab}>
      {open ? (
        <Prepare state={state} data={data} field={field} />
      ) : (
        <Closed state={state} data={data} unlock={field.unlock} />
      )}
    </TrailTabs>
  );
}

/** 떠돌이 고수에게 배운 한 수(M9-20c) */
function Arts({ state, data }: { state: GameState; data: GameData }) {
  const known = data.wanderers.people.filter((w) => state.wanderers.wins[w.id]);
  if (known.length === 0) return null;
  return (
    <details data-testid="arts">
      <summary>
        🗡️ {bladeText.arts} {known.length}/{data.wanderers.people.length}
      </summary>
      {known.map(({ id, art }) => (
        <p key={id} class="small">
          {art.emoji} <strong>{art.name}</strong> · {art.desc}
        </p>
      ))}
    </details>
  );
}

function Prepare({ state, data, field }: { state: GameState; data: GameData; field: FieldDef }) {
  const { store } = useGameContext();
  const jobs = useJobs();
  const { rejected } = useSay();
  const site = data.trailById[field.site]!;
  const [pack, setPack] = useState(() =>
    fitPack(state, data, readSettings(store).explorePack ?? null, site.id),
  );
  const now = fitPack(state, data, pack, site.id);
  const weapon = state.tools.equipped[data.jobs.explore.toolSlot];
  const noTime = minutesLeftOf(state, data) < crossMinOf(state, data, null, false);
  const boss = data.combat.enemies.find((e) => e.id === site.boss.foe)!;
  const tired = bossTired(state, data, site.id);
  // 길의 양 끝이 마을이면 옆 마을까지 걸어갈 수 있다
  const toTown = roadOf(data, field.id).filter((r) => data.regionById[r.id]).length > 1;
  const sky = fieldSky(state, data, field);
  const block = !weapon ? tr.noWeapon : noTime ? text.work.noTime : null;
  return (
    <div class="stack" data-testid="field-gate">
      <FieldRoad fieldId={field.id} />
      <Arts state={state} data={data} />
      {sky && (
        <p class="notice" data-testid="field-sky">
          {sky.emoji} {t.sky(field.name, sky.name)}
          {blizzardAt(state, data, field) && ` · ${t.blizzard}`}
        </p>
      )}
      {tired > 0 && (
        <p class="trail-tired" data-testid="trail-tired">
          {tr.tired(boss.name, tired)}
        </p>
      )}
      <WornNotice state={state} data={data} />
      <GearChips state={state} data={data} site={site} />
      <Friends state={state} data={data} site={site} />
      <PackPicker state={state} data={data} pack={now} onChange={setPack} />
      {block && (
        <p class="notice notice--warn" data-testid="trail-block">
          {block}
        </p>
      )}
      <FindOdds state={state} data={data} jobId={data.jobs.explore.id} />
      <div class="start-bar">
        <button
          type="button"
          class="button button--primary button--go"
          disabled={jobs.busy || !!block}
          onClick={() => rejected(jobs.walkOut(field.id, now))}
          data-testid="field-go"
        >
          🚪 {t.go}
        </button>
        <button
          type="button"
          class="button button--round"
          onClick={() => jobs.openGuide(data.jobs.explore.id)}
          aria-label={text.work.howTo}
          data-testid={`guide-${data.jobs.explore.id}`}
        >
          ?
        </button>
      </div>
      <Help>
        {[...(toTown ? t.roadHelp : []), ...t.gateHelp].map((line) => (
          <p key={line}>{line}</p>
        ))}
      </Help>
    </div>
  );
}
