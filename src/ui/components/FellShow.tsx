/** 쓰러진 날(M9-76d): 처음이면 등불을 들고 업혀 내려오고, 저녁 주막에서 국을 먹으며 벽 지도를 본다 */
import { useState } from 'preact/hooks';
import type { GameEvent } from '../../core/events';
import { isClose } from '../../core/together';
import type { GameState } from '../../core/state';
import type { GameData } from '../../data';
import { ScenePlayer } from '../chunks';
import { withOnce } from '../howText';
import { bundleText as t, lanternText, lanternWords } from '../togetherText';
import { CharcoalMap } from './CharcoalMap';
import { Dialog } from './Dialog';

export type Fell = Extract<GameEvent, { type: 'field/fell' }>;

export function FellShow(p: { state: GameState; data: GameData; fell: Fell; onClose(): void }) {
  const { state, data, fell } = p;
  const [lit, setLit] = useState(fell.first);
  const close = isClose(state);
  if (lit)
    return (
      <ScenePlayer
        scene={(s) => s.lanternMinigame}
        plan={{ empty: !fell.left }}
        labels={withOnce(lanternWords(close), 'lantern')}
        title={lanternText.title}
        help={lanternText.help}
        fluid
        onFinish={() => setLit(false)}
      />
    );
  const field = data.fieldById[fell.fieldId]!;
  const last = state.fields.bundles.at(-1);
  const says = t.says[close ? 'close' : 'polite'];
  const town = data.regionById[state.player.regionId]!.name;
  const title = fell.fetched ? t.woke : fell.up ? t.rose : t.wokeAlone(town);
  return (
    <Dialog label={title} testId="fell" onClose={p.onClose}>
      <h2 class="dialog__title center">
        {fell.fetched ? '🍲' : fell.up ? '🌿' : '🌆'} {title}
      </h2>
      {fell.fetched && (
        <p class="talk__say" data-testid="fell-say">
          {fell.left ? says.left : says.empty}
        </p>
      )}
      {fell.left && last && (
        <figure class="coal">
          <CharcoalMap data={data} field={field} bundles={[last]} />
          <figcaption class="small center">{t.stay(field.name)}</figcaption>
        </figure>
      )}
      {fell.fetched && <p class="small center">{t.soup(fell.healed)}</p>}
      <button
        type="button"
        class="button button--primary button--go"
        onClick={p.onClose}
        data-testid="fell-close"
        data-autofocus
      >
        {fell.fetched ? t.up : t.go}
      </button>
    </Dialog>
  );
}
