/**
 * 전투 자동 대결: 실력별 봇이 적·무기·장비 조합마다 몇 번 이기는지 본다.
 * 실행: `npm run sim:combat` (약 10초)
 */
import { getGameData } from '../src/data';
import { COMBAT_BOTS, fight } from './combatBot';

const c = getGameData().combat;
const FIGHTS = Number(process.argv[2] ?? 200);
for (const enemy of c.enemies) {
  console.log(`\n${enemy.name} (체력 ${enemy.hp})`);
  for (const gear of c.gears)
    for (const weapon of c.weapons) {
      const cells = Object.entries(COMBAT_BOTS).map(([name, bot]) => {
        const n = name === 'expert' ? Math.min(FIGHTS, 40) : FIGHTS;
        let wins = 0;
        let turns = 0;
        let hp = 0;
        for (let i = 0; i < n; i++) {
          const end = fight(c, bot, {
            seed: `sim${i}`,
            enemyId: enemy.id,
            weaponId: weapon.id,
            gearId: gear.id,
          });
          turns += end.turn;
          if (end.outcome === 'won') {
            wins += 1;
            hp += end.hp;
          }
        }
        const pct = String(Math.round((wins / n) * 100)).padStart(3);
        return `${name} ${pct}% ${(turns / n).toFixed(0).padStart(2)}턴 체력${(hp / Math.max(1, wins)).toFixed(0).padStart(2)}`;
      });
      console.log(`  ${gear.name} ${weapon.name}\t${cells.join(' | ')}`);
    }
}
