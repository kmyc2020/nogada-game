/** 이정표 돌(M8-08d): 한 번 가 본 돌문 앞으로 바로 간다 */
import { useState } from 'preact/hooks';
import { doorBeaten, doorFoeId, doorOpensOn } from '../../core/field';
import { isSealed } from '../../core/hunts';
import { soarOf } from '../../core/pets';
import { crossMinOf, warpFee, waystones } from '../../core/road';
import { minutesLeftOf } from '../../core/time';
import { readSettings } from '../../store/settings';
import { useGameContext } from '../../store/useGame';
import { formatMoney } from '../format';
import { fieldText } from '../fieldText';
import { text } from '../text.ko';
import { fitPack, useJobs } from '../village/jobs';
import { Help, useSay, type WindowProps } from '../village/kit';
import { PackPicker, WornNotice } from './trail';

const t = fieldText;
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
  const { doorMin } = data.fields.params;
  const weapon = state.tools.equipped[data.jobs.explore.toolSlot];
  const noTime = minutesLeftOf(state, data) < crossMinOf(state, data, null, false) + doorMin;
  const block = !weapon ? text.village.trail.noWeapon : noTime ? text.work.noTime : null;
  return (
    <div class="stack" data-testid="waystone">
      {block && <p class="notice notice--warn">{block}</p>}
      <WornNotice state={state} data={data} />
      {doors.map(({ field, door }) => {
        const boss = data.enemyById[doorFoeId(data, field, door)]!;
        const day = doorOpensOn(state, data, door);
        const sealed = isSealed(state, data, door);
        return (
          <button
            key={door.id}
            type="button"
            class="button warp"
            disabled={
              jobs.busy ||
              !!block ||
              sealed ||
              day !== null ||
              state.player.money < warpFee(state, data, door)
            }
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
                {sealed
                  ? t.doorSealed
                  : day !== null
                    ? t.doorOn(day)
                    : doorBeaten(state, field, door)
                      ? tw.beaten
                      : tw.never}
              </small>
            </span>
            <span>{soarOf(state, data) ? tw.sky : formatMoney(door.fee)}</span>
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
