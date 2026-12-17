/**
 * `npm run validate:data` — src/data/*.json 형식·교차참조 검사.
 * 문제가 있으면 목록을 출력하고 종료 코드 1로 끝난다.
 */
import { rawGameData } from '../src/data/raw.ts';
import { formatIssues, validateGameData } from '../src/data/validate.ts';

const result = validateGameData(rawGameData);
if (!result.ok) {
  console.error(`데이터 검증 실패: ${result.issues.length}건\n${formatIssues(result.issues)}`);
  process.exit(1);
}
const d = result.data;
console.log(
  `데이터 검증 통과: 물건 ${d.items.length} · 지역 ${d.regions.length} · 등급 ${d.grades.length} · ` +
    `도구 ${d.tools.length} · 능력치 ${d.stats.length} · 낚시 구역 ${d.jobs.fishing.zones.length} · 광맥 층 ${d.jobs.mining.layers.length} · 짐 일감 ${d.jobs.carry.errands.length} · 좌판 ${d.jobs.haggle.stalls.length} · 손님 유형 ${d.jobs.haggle.customers.length} · 작물 ${d.farm.crops.length} · 날씨 ${d.world.weather.kinds.length} · 사건 ${d.world.events.kinds.length} · 의뢰 틀 ${d.quests.templates.length}`,
);
