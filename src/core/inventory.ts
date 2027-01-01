/** 재고 조작 도우미. reducer 안에서 immer draft에 쓴다 */
import type { GameState, Lot } from './state';

/** 같은 물건·경과 일수·품질 묶음에 합치고, 없으면 새 묶음을 만든다 */
export function addToInventory(
  inventory: Lot[],
  itemId: string,
  qty: number,
  age = 0,
  quality = 0,
): void {
  if (qty <= 0) return;
  const lot = inventory.find((l) => l.itemId === itemId && l.age === age && l.quality === quality);
  if (lot) lot.qty += qty;
  else inventory.push({ itemId, qty, age, quality });
}

/**
 * 물건을 꺼낸다. 기본은 가장 오래된 것부터(신선도 손실을 줄이는 순서).
 * 수량이 모자라면 아무것도 바꾸지 않고 false.
 * @param pick 특정 묶음만 꺼낼 때의 조건
 */
export function removeFromInventory(
  inventory: Lot[],
  itemId: string,
  qty: number,
  pick: (lot: Lot) => boolean = () => true,
): boolean {
  if (qty <= 0) return false;
  const lots = inventory
    .filter((l) => l.itemId === itemId && pick(l))
    .sort((a, b) => b.age - a.age || a.quality - b.quality);
  const available = lots.reduce((n, l) => n + l.qty, 0);
  if (available < qty) return false;
  let left = qty;
  for (const lot of lots) {
    const take = Math.min(lot.qty, left);
    lot.qty -= take;
    left -= take;
    if (left === 0) break;
  }
  compactInventory(inventory);
  return true;
}

/** 수량 0인 묶음을 지운다 */
export function compactInventory(inventory: Lot[]): void {
  for (let i = inventory.length - 1; i >= 0; i--) {
    if ((inventory[i]?.qty ?? 0) <= 0) inventory.splice(i, 1);
  }
}

/** 두고 온 보따리에 들어 있는지 */
export const inBundle = (state: GameState, itemId: string): boolean =>
  state.fields.bundles.some((b) => (b.bag[itemId] ?? 0) > 0);
