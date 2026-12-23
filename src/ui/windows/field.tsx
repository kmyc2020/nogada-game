/** 마을 문(M8-08a): 준비물을 챙겨 숲으로 걸어 나간다. 문 쪽으로 계속 걸으면 이 창 없이 바로 나선다 */
import { useState } from 'preact/hooks';
import { doorOpensOn } from '../../core/field';
import { minutesLeftOf } from '../../core/time';
import { isUnlocked } from '../../core/progression';
import type { GameState } from '../../core/state';
import type { FieldDef, GameData } from '../../data';
import { readSettings } from '../../store/settings';
import { useGameContext } from '../../store/useGame';
import { text } from '../text.ko';
import { fitPack, useJobs } from '../village/jobs';
import { FindOdds, Help, useSay, type WindowProps } from '../village/kit';
import { Closed, Friends, GearChips, PackPicker, TrailTabs } from './trail';

const tr = text.village.trail;
const t = text.field;

export function FieldWindow({ state, data, place }: WindowProps) {
  const field = data.fieldById[place.window.site!]!;
  const site = data.trailById[field.site]!;
  const open = isUnlocked(state, data, site.unlock);
  return (
    <TrailTabs data={data} label={t.tab}>
      {open ? (
        <Prepare state={state} data={data} field={field} />
      ) : (
        <Closed state={state} data={data} site={site} />
      )}
    </TrailTabs>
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
  const noTime = minutesLeftOf(state, data) < data.fields.params.crossMin;
  const block = !weapon ? tr.noWeapon : noTime ? text.work.noTime : null;
  return (
    <div class="stack" data-testid="field-gate">
      <ol class="field-road">
        {data.fieldsBySite[site.id]!.map((f) => {
          const known = !!state.fields.days[f.id];
          const boss = data.combat.enemies.find((e) => e.id === site.boss.foe)!;
          return (
            <li key={f.id}>
              <span aria-hidden="true">{known ? f.emoji : '❔'}</span>
              {known ? f.name : t.unknown}
              {f.doors
                .filter((d) => d.id in state.fields.doors)
                .map((d) => {
                  const day = doorOpensOn(state, d);
                  return (
                    <small key={d.id} data-testid={`door-${d.id}`}>
                      {boss.emoji} {day === null ? t.doorOpen : t.doorOn(day)}
                    </small>
                  );
                })}
            </li>
          );
        })}
      </ol>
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
      </div>
      <Help>
        {t.gateHelp.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </Help>
    </div>
  );
}
