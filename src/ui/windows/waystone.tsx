/** 이정표 돌(M8-08d): 한 번 가 본 돌문 앞으로 바로 간다 */
import { useState } from 'preact/hooks';
import { trailRecord } from '../../core/explore';
import { doorOpensOn } from '../../core/field';
import { waystones } from '../../core/road';
import { minutesLeftOf } from '../../core/time';
import { readSettings } from '../../store/settings';
import { useGameContext } from '../../store/useGame';
import { formatMoney } from '../format';
import { text } from '../text.ko';
import { fitPack, useJobs } from '../village/jobs';
import { Help, useSay, type WindowProps } from '../village/kit';
import { PackPicker } from './trail';

const t = text.field;
const tw = t.waystone;

export function WaystoneWindow({ state, data }: WindowProps) {
  const { store } = useGameContext();
  const jobs = useJobs();
  const { rejected } = useSay();
  const doors = waystones(state, data);
  const site = doors[0]?.field.site ?? '';
  const [pack, setPack] = useState(() =>
    fitPack(state, data, readSettings(store).explorePack ?? null, site),
  );
  if (doors.length === 0)
    return (
      <p class="empty" data-testid="waystone-none">
        {tw.none}
      </p>
    );
  const now = fitPack(state, data, pack, site);
  const { crossMin, doorMin } = data.fields.params;
  const weapon = state.tools.equipped[data.jobs.explore.toolSlot];
  const noTime = minutesLeftOf(state, data) < crossMin + doorMin;
  const block = !weapon ? text.village.trail.noWeapon : noTime ? text.work.noTime : null;
  return (
    <div class="stack" data-testid="waystone">
      {block && <p class="notice notice--warn">{block}</p>}
      {doors.map(({ field, door }) => {
        const boss = data.combat.enemies.find(
          (e) => e.id === data.trailById[field.site]!.boss.foe,
        )!;
        const day = doorOpensOn(state, door);
        const { wins } = trailRecord(state, field.site);
        return (
          <button
            key={door.id}
            type="button"
            class="button warp"
            disabled={jobs.busy || !!block || day !== null || state.player.money < door.fee}
            onClick={() => rejected(jobs.warp(door.id, now))}
            data-testid={`warp-${door.id}`}
          >
            <span class="warp__face" aria-hidden="true">
              {boss.emoji}
            </span>
            <span class="warp__body">
              <strong>{tw.go(boss.name)}</strong>
              <small>
                {field.emoji} {field.name} ·{' '}
                {day !== null ? t.doorOn(day) : wins > 0 ? tw.beaten(wins) : tw.never}
              </small>
            </span>
            <span>{formatMoney(door.fee)}</span>
          </button>
        );
      })}
      <PackPicker state={state} data={data} pack={now} onChange={setPack} />
      <Help>
        {tw.help.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </Help>
    </div>
  );
}
