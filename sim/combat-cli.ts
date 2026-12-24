/**
 * 전투 자동 대결: 실력별 봇이 적·무기·장비 조합마다 몇 번 이기고 얼마나 걸리는지 본다.
 * 실행: `npm run sim:combat [판 수]`
 */
import { getGameData } from '../src/data';
import { combatOf } from '../src/data/foes';
import { DUEL_SKILLS, runDuel } from './duelBot';

const config = combatOf(getGameData().combat);
const FIGHTS = Number(process.argv[2] ?? 100);
for (const enemy of config.enemies) {
  console.log(`\n${enemy.name} (체력 ${enemy.hp})`);
  for (const gear of config.gears)
    for (const weapon of config.weapons) {
      const cells = Object.entries(DUEL_SKILLS).map(([name, skill]) => {
        let wins = 0;
        let ms = 0;
        let hp = 0;
        for (let i = 0; i < FIGHTS; i++) {
          const r = runDuel(
            { config, seed: `sim${i}`, enemyId: enemy.id, weaponId: weapon.id, gearId: gear.id },
            skill,
          );
          ms += r.ms;
          if (r.outcome === 'won') {
            wins += 1;
            hp += r.hp;
          }
        }
        const pct = String(Math.round((wins / FIGHTS) * 100)).padStart(3);
        const secs = (ms / FIGHTS / 1000).toFixed(0).padStart(3);
        return `${name} ${pct}% ${secs}초 체력${(hp / Math.max(1, wins)).toFixed(0).padStart(2)}`;
      });
      console.log(`  ${gear.name} ${weapon.name}\t${cells.join(' | ')}`);
    }
}
