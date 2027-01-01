/** 달래가 숯으로 그려 준 벽 지도(M9-76d): 그 숲의 길과 나무, 쓰러진 자리의 보따리 */
import { useLayoutEffect, useRef } from 'preact/hooks';
import type { Bundle } from '../../core/field';
import type { GameState } from '../../core/state';
import type { FieldDef, GameData } from '../../data';
import { fillFieldProps } from '../../data/fieldProps';
import { noise } from '../../world/art';
import { bundleText as t } from '../togetherText';

const W = 300;
const H = 250;
const COAL = '#3b3330';
const spot = (data: GameData, id: string) => data.fieldById[id] ?? data.regionById[id];

function draw(
  g: CanvasRenderingContext2D,
  data: GameData,
  field: FieldDef,
  bundles: readonly Bundle[],
) {
  g.fillStyle = '#eadcb8';
  g.fillRect(0, 0, W, H);
  const k = Math.min((W - 24) / field.width, (H - 44) / field.height);
  const [ox, oy] = [(W - field.width * k) / 2, (H - field.height * k) / 2];
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = COAL;
  const line = (pts: readonly (readonly [number, number])[], width: number, ink = 1) => {
    g.globalAlpha = ink;
    g.lineWidth = width;
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
    g.globalAlpha = 1;
  };
  for (const a of field.areas) {
    const [x, y, w, h] = [ox + a.x * k, oy + a.y * k, a.w * k, a.h * k];
    if (a.kind === 'road') {
      g.fillStyle = 'rgba(122,92,46,0.16)';
      g.fillRect(x, y, w, h);
    } else if (a.kind === 'hill')
      for (let i = 0; i + 14 <= w; i += 17)
        line(
          [
            [x + i, y + h],
            [x + i + 8, y + Math.max(2, h - 15)],
            [x + i + 16, y + h],
          ],
          2,
          0.75,
        );
    else if (a.kind === 'sea')
      for (let j = 5; j < h; j += 9)
        line(
          Array.from({ length: Math.floor(w / 6) }, (_, i) => [
            x + i * 6 + 3,
            y + j + (i % 2 ? 2 : -1),
          ]),
          1.4,
          0.5,
        );
  }
  field.props.forEach((p, i) => {
    if (!['bamboo', 'pine', 'tree', 'silver', 'pagoda'].includes(p.kind) || noise(i, 3) > 0.34)
      return;
    const [x, y] = [ox + p.x * k, oy + p.y * k];
    line(
      [
        [x, y + 4],
        [x + noise(i, 4) * 2 - 1, y - 5],
      ],
      1.6,
      0.6,
    );
    line(
      [
        [x - 3, y - 1],
        [x, y - 6],
        [x + 3, y - 1],
      ],
      1.6,
      0.6,
    );
  });
  const word = (s: string, x: number, y: number, size: number, color: string = COAL) => {
    g.font = `800 ${size}px system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const half = g.measureText(s).width / 2 + 3;
    const at = Math.max(half, Math.min(W - half, x));
    g.strokeStyle = '#eadcb8';
    g.lineWidth = 4;
    g.strokeText(s, at, y);
    g.strokeStyle = COAL;
    g.fillStyle = color;
    g.fillText(s, at, y);
  };
  for (const e of field.exits) {
    const y = Math.max(11, Math.min(H - 11, oy + e.at[1] * k));
    word(spot(data, e.to)?.name ?? '', ox + e.at[0] * k, y, 12);
  }
  for (const b of bundles) {
    const [x, y] = [ox + b.at[0] * k, oy + b.at[1] * k];
    g.strokeStyle = '#c92a2a';
    g.lineWidth = 3.5;
    g.beginPath();
    g.ellipse(x, y, 15, 13, 0.2, 0.3, 6.9);
    g.stroke();
    g.font = '17px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('🎒', x, y + 1);
    word(t.here, x, y > H - 50 ? y - 23 : y + 23, 13, '#c92a2a');
  }
}

export function CharcoalMap(p: { data: GameData; field: FieldDef; bundles: readonly Bundle[] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const key = p.bundles.map((b) => b.no).join();
  useLayoutEffect(() => {
    fillFieldProps(p.data);
    const c = ref.current!;
    const dpr = Math.min(3, (window.devicePixelRatio || 1) * 1.5);
    c.width = W * dpr;
    c.height = H * dpr;
    const g = c.getContext('2d')!;
    g.scale(dpr, dpr);
    draw(g, p.data, p.field, p.bundles);
  }, [p.field.id, key]);
  return <canvas ref={ref} class="coal-map" role="img" aria-label={t.map(p.field.name)} />;
}

/** 두고 온 보따리들: 숲마다 지도 한 장과 든 것 */
export function BundleMaps({ state, data }: { state: GameState; data: GameData }) {
  const { bundles } = state.fields;
  const fields = [...new Set(bundles.map((b) => b.field))];
  return (
    <div class="stack stack--tight" data-testid="bundle-maps">
      {fields.map((id) => {
        const field = data.fieldById[id]!;
        const here = bundles.filter((b) => b.field === id);
        return (
          <figure key={id} class="coal" data-field={id}>
            <figcaption>
              <strong>
                {field.emoji} {field.name}
              </strong>
            </figcaption>
            <CharcoalMap data={data} field={field} bundles={here} />
            {here.map((b) => (
              <p key={b.no} class="small center">
                🎒 <BundleItems data={data} bundle={b} />
              </p>
            ))}
          </figure>
        );
      })}
    </div>
  );
}

function BundleItems({ data, bundle }: { data: GameData; bundle: Bundle }) {
  const all: Record<string, number> = { ...bundle.bag };
  for (const l of bundle.haul) all[l.itemId] = (all[l.itemId] ?? 0) + l.qty;
  return (
    <>
      {Object.entries(all)
        .map(([id, qty]) => `${data.itemById[id]?.emoji ?? ''} ${data.itemById[id]?.name} ${qty}`)
        .join(' · ')}
    </>
  );
}
