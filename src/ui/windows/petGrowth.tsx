/** 펫의 움직이는 모습과, 전설부터 자랄 때마다 얻는 힘(M9-04) */
import { useEffect, useRef } from 'preact/hooks';
import { petBurst, petGrowth, petLevel, type Pet, type PetLook } from '../../core/pets';
import type { GameData } from '../../data';
import { drawPet, isGrand } from '../../gfx/pet';
import { windowText } from '../windowText';

const ty = windowText.yard;
/** 빛과 꼬리까지 담는 칸 */
const BOX = 132;

export function Portrait({ look }: { look: PetLook }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { emoji, ribbon, glow, form, rank, coat, pup } = look;
  // 다 자란 강아지는 칸을 넘칠 만큼 크다
  const grand = isGrand(emoji, form);
  const size = grand
    ? emoji === '🐲'
      ? 26
      : 30
    : !pup || pup === 'pup'
      ? 58
      : pup === 'friend'
        ? 50
        : 42;
  useEffect(() => {
    const canvas = ref.current!;
    const g = canvas.getContext('2d')!;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = canvas.height = BOX * dpr;
    let frame = 0;
    const draw = (now: number) => {
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, BOX, BOX);
      drawPet(g, emoji, BOX / 2, BOX * (grand ? 0.74 : 0.55), now, {
        size,
        whole: true,
        ribbon,
        glow,
        form,
        rank,
        coat,
        ...(pup && { pup }),
      });
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [grand, emoji, ribbon, glow, form, rank, coat, pup, size]);
  return <canvas ref={ref} style={{ width: `${BOX}px`, height: `${BOX}px` }} />;
}

export function Growth({ pet, data }: { pet: Pet; data: GameData }) {
  const steps = petGrowth(data, pet);
  const level = petLevel(data, pet);
  const burst = petBurst(data, pet);
  if (!steps.length) return null;
  return (
    <>
      {burst && (
        <>
          <h4 class="section-title">💥 {ty.grow.burst}</h4>
          <p class="notice" data-testid="pet-burst">
            <strong>{burst.name}</strong>
            <br />
            {burst.desc}
            <br />
            <span class="muted small">{ty.grow.burstHow}</span>
          </p>
        </>
      )}
      <h4 class="section-title">🌱 {ty.grow.title}</h4>
      <ul class="pet-growth" data-testid="pet-growth">
        {steps.map(({ level: at, gift }) => (
          <li key={at} class={at <= level ? 'is-on' : ''}>
            <span class="pet-growth__at">{at <= level ? '✨' : ty.level(at)}</span>
            <span>
              <strong>{gift.name}</strong>
              <br />
              <span class="small">{ty.grow.gift[gift.kind](gift.value)}</span>
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
