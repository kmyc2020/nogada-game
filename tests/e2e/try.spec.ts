import { expect, test } from '@playwright/test';
import { gameState, openPanel, setup, openGame } from './helpers';

test('맛보기 대숲: 메뉴에서 열고, 숲에서 나오면 결과가 뜨고, 하던 저장은 그대로다', async ({
  page,
}) => {
  await openPanel(page, 'lab');
  await setup(page, { money: 12_345 });
  await page.evaluate(() => window.__nogadaTest!.flush());
  const saved = await page.evaluate(() => JSON.stringify({ ...localStorage }));

  await page.getByTestId('lab-try-field').click();
  await expect(page.getByTestId('minigame-stage').locator('canvas')).toBeVisible();
  // 아래로 걸어 나가면 끝난다
  await page.keyboard.down('ArrowDown');
  await expect(page.getByTestId('try-result')).toBeVisible();
  await page.keyboard.up('ArrowDown');
  // 창이 판 밑에 깔리지 않고 눌린다
  await page.getByTestId('try-again').click();
  await expect(page.getByTestId('try-result')).toBeHidden();
  await expect(page.getByTestId('minigame-stage').locator('canvas')).toBeVisible();
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage }))).toBe(saved);

  await page.keyboard.down('ArrowDown');
  await page.getByTestId('try-back').click();
  await openGame(page);
  await page.waitForFunction(() => !!window.__nogadaTest);
  expect((await gameState(page)).player.money).toBe(12_345);
});

test('맛보기: 펫을 고르면 그 펫이 거드는 판이 열린다(M8-08e)', async ({ page }) => {
  for (const id of ['pet.pony', 'pet.otter', 'pet.mole', 'pet.goat', 'pet.cat']) {
    await page.goto('?try=pal');
    await page.getByTestId(id).click();
    await expect(page.locator('canvas')).toBeVisible();
  }
});

test('맛보기: 전리품으로 작업 도구와 준비물을 만들어 막장에서 쓴다(M8-09a)', async ({ page }) => {
  await page.goto('?try=work');
  await page.getByRole('tab', { name: '작업 도구' }).click();
  await page.getByTestId('tool-tool.pickaxe.claw').click();
  await expect(page.getByTestId('tool-needs')).toContainText('달빛 발톱');
  await page.getByTestId('tool-buy').click();
  await expect(page.getByTestId('tool-equipped')).toBeVisible();
  // 물옷은 먼물섬 대장간에서 만든다
  await page.getByTestId('tool-tool.dive.skin').click();
  await expect(page.getByTestId('tool-made-at')).toBeVisible();

  await page.getByRole('tab', { name: '준비물' }).click();
  await page.getByTestId('supply-supply.prop').click();
  await page.getByTestId('supply-buy').click();
  await expect(page.getByTestId('supply-have')).toContainText('2');

  await page.evaluate(() => (location.hash = '#/at/place.sol_pit'));
  await expect(page.getByTestId('mining-gear')).toContainText('받침대 2개');
  await page.getByTestId('mining-start').click();
  await page.getByTestId('guide-start').click();
  await expect(page.getByTestId('minigame-stage').locator('canvas')).toBeVisible();
});

test('맛보기: 무기에 보석 둘을 박아 짝을 찾고, 뺐다가 다시 박는다(M8-09b)', async ({ page }) => {
  await page.goto('?try=gems');
  await page.getByRole('tab', { name: '보석' }).click();
  await page.getByTestId('gem-tool-tool.weapon.sword4').click();
  await page.getByTestId('gem-gem.ruby').click();
  await page.getByTestId('gem-gem.ember_ruby').click();
  await expect(page.getByTestId('gem-pair')).toContainText('잉걸불');
  await expect(page.getByTestId('gem-effects')).toContainText('공격 +');
  await expect(page.getByTestId('gem-book')).toContainText('1/15');
  await page.getByTestId('socket-0').click();
  await page.getByTestId('gem-out').click();
  await expect(page.getByTestId('gem-pair')).toHaveCount(0);
  await expect(page.getByTestId('socket-0')).toHaveAttribute('aria-label', /홍옥/);
});

test('맛보기: 이름난 장인이 칼에 별쇠를 입힌다(M8-09b)', async ({ page }) => {
  await page.goto('?try=alloy');
  await page.getByTestId('gear-tool.weapon.sword4').click();
  await page.getByTestId('alloy-alloy.star').click();
  await expect(page.getByTestId('alloy-needs')).toContainText('밤하늘 원석');
  await page.getByTestId('alloy-go').click();
  await expect(page.getByTestId('gear-alloy')).toContainText('별쇠');
  await expect(page.getByTestId('alloy-go')).toBeDisabled();
});

test('맛보기: 천하제일 장인의 화덕에서 이름 새기기를 알려 준다(M8-09b)', async ({ page }) => {
  await page.goto('?try=name');
  await expect(page.getByTestId('workshop-naming')).toBeVisible();
  await expect(page.getByTestId('workshop-start')).toBeEnabled();
});

test('맛보기: 비법 책에서 재료를 채워 비법 음식 두 그릇을 끓여 먹는다(M8-10a)', async ({
  page,
}) => {
  await page.goto('?try=cook');
  await page.getByRole('tab', { name: '비법', exact: true }).click();
  // 재료 둘만 아는 비법은 솥에 바로 넣을 수 없다
  await page.getByTestId('secret-meal.bass_stew').click();
  await expect(page.getByTestId('secret-panel')).toContainText('❔');
  await expect(page.getByTestId('secret-fill')).toHaveCount(0);
  for (const [id, name] of [
    ['gold_grill', '금빛 볼락구이'],
    ['rainbow_skewer', '무지개 꼬치'],
  ] as const) {
    await page.getByTestId(`secret-meal.${id}`).click();
    await page.getByTestId('secret-fill').click();
    await page.getByTestId('cook-auto').click();
    await expect(page.getByTestId('cook-dish')).toContainText(name);
    await page.getByTestId('cook-eat').click();
    await page.getByRole('tab', { name: '비법' }).click();
  }
  await expect(page.getByTestId('secret-book')).toContainText('2/30');
  await page.getByRole('tab', { name: '요리', exact: true }).click();
  await expect(page.getByTestId('todays-meal')).toHaveCount(2);
});

test('맛보기: 끝까지 자란 강아지를 레어로 승급시키고, 짝패와 조합 사전을 본다(M8-10b)', async ({
  page,
}) => {
  await page.goto('?try=promote');
  await expect(page.getByTestId('pet-duo')).toContainText('개울가 단짝');
  await expect(page.getByTestId('pet-panel')).toContainText('강아지');
  await page.getByTestId('promote-fish.gold_rockfish').click();
  await page.getByTestId('promote-go').click();
  await expect(page.getByTestId('pet-panel')).toContainText('레어');
  await expect(page.getByTestId('promote-later')).toContainText('Lv.40');
  // 조합 사전에서 짝패를 찾아 바로 부른다
  await page.getByTestId('place-close').click();
  await openPanel(page, 'book', 'try=promote');
  await page.getByRole('tab', { name: /조합/ }).click();
  await page.getByTestId('combo-kind-duo').click();
  await expect(page.getByTestId('combo-list').getByRole('button')).toHaveCount(15);
  await page.getByTestId('combo-search').fill('낮잠');
  await page.getByTestId('combo-duo.pet.goat+pet.cat').click();
  await page.getByTestId('combo-go').click();
  await expect(page.getByTestId('combo-need')).toContainText('함께 다니고');
});

test('맛보기: 펫을 주는 문을 두드리면 공격 안내가 뜨고, 들어가면 싸운다(M8-10c)', async ({
  page,
}) => {
  // 에픽 넷은 주는 조건이 따로 있어, 안내 창이 그 조건을 읽다 멈춘 적이 있다
  for (const id of ['ember_fox', 'gold_toad', 'seal_pup', 'crow', 'mole', 'bee']) {
    await page.goto(`/?try=pet.${id}`);
    await expect(async () => {
      await page.keyboard.press('KeyE');
      await expect(page.getByTestId('peek-pet')).toBeVisible({ timeout: 300 });
    }).toPass({ timeout: 10_000 });
    await expect(page.getByTestId('peek-pet')).toContainText('100%');
    await page.getByTestId('peek-go').click();
    await expect(page.getByTestId('field-peek')).toHaveCount(0);
  }
});

for (const [hunt, name, tip] of [
  ['ember_fox', '잿불 여우', '그림자가 있는 하나가 진짜'],
  ['mist_moth', '안개 나방', '스쳐 갈 때 치면'],
  ['thunder_eel', '번개 장어', '제 번개에 주저앉아요'],
  ['shadow_crows', '그림자 까마귀 떼', '푸르게 빈 틈으로'],
  ['charcoal', '숯덩이', '껍질을 깨요'],
  ['mist_spider', '안개 거미', '줄 사이 빈칸에'],
  ['thunder_imugi', '번개 이무기', '여의주부터 쳐서'],
  ['white_tiger', '흰 그늘 범', '달빛을 따라 걸으며'],
  ['water_dragon', '물빛 용', '기둥 뒤로 숨어요'],
  ['raging_dragon', '성난 물빛 용', '바깥으로 계속 걸어요'],
  ['raging_charcoal', '성난 숯덩이', '1부터 차례로 터져요'],
  ['raging_mist_spider', '성난 안개 거미', '푸르게 트인 쪽으로'],
  ['raging_thunder_imugi', '성난 번개 이무기', '기둥 뒤로 숨어요'],
  ['raging_white_tiger', '성난 흰 그늘 범', '진짜만 발밑에'],
] as const)
  test(`맛보기: 큰 사냥의 ${name} 앞에 서면 공격 안내가 뜨고, 들어가면 싸운다(M8-06a)`, async ({
    page,
  }) => {
    await page.goto(`/?try=hunt.${hunt}`);
    await expect(async () => {
      await page.keyboard.press('KeyE');
      await expect(page.getByTestId('field-peek')).toBeVisible({ timeout: 300 });
    }).toPass({ timeout: 10_000 });
    await expect(page.getByTestId('field-peek')).toContainText(tip);
    // 준비 넷이 나란히 보이고, 갖춘 것만 켜진다(M8-06a)
    // 물빛 용은 네 성질에 하나씩 맞춘다(M8-06b)
    const whole = hunt.endsWith('_dragon');
    for (const ready of whole ? ['fire', 'mist', 'thunder', 'shadow'] : ['pet', 'food', 'gem'])
      await expect(page.getByTestId(`prep-${ready}`)).toHaveAttribute('data-ok', 'true');
    // 최종 보스의 맛보기는 넷을 다 갖추고 선다(M8-06b)
    const all = String(
      ['charcoal', 'mist_spider', 'thunder_imugi', 'white_tiger'].includes(
        hunt.replace('raging_', ''),
      ),
    );
    if (!whole) await expect(page.getByTestId('prep-alloy')).toHaveAttribute('data-ok', all);
    await page.getByTestId('peek-go').click();
    await expect(page.getByTestId('field-peek')).toHaveCount(0);
  });

test('맛보기: 도적 두목의 문은 휘파람에 달려올 부하 수를 알려 준다(M9-20c)', async ({ page }) => {
  await page.goto('/?try=door.bandit_chief');
  await expect(async () => {
    await page.keyboard.press('KeyE');
    await expect(page.getByTestId('field-peek')).toBeVisible({ timeout: 300 });
  }).toPass({ timeout: 10_000 });
  await expect(page.getByTestId('peek-band')).toContainText(/부하 [56]명/);
  await page.getByTestId('peek-go').click();
  await expect(page.getByTestId('field-peek')).toHaveCount(0);
});

test('흔적이 모자란 큰 사냥의 문은 성질과 흔적만 보여 주고 들여보내지 않는다(M8-06a)', async ({
  page,
}) => {
  await page.goto('/?try=door.ember_fox');
  await expect(async () => {
    await page.keyboard.press('KeyE');
    await expect(page.getByTestId('hunt-trace')).toBeVisible({ timeout: 300 });
  }).toPass({ timeout: 10_000 });
  await expect(page.getByTestId('hunt-trace')).toContainText('0/2');
  await expect(page.getByTestId('boss-tips')).toHaveCount(0);
  await expect(page.getByTestId('peek-go')).toBeDisabled();
  await page.getByTestId('peek-back').click();
  await expect(page.getByTestId('field-peek')).toHaveCount(0);
});

test('숯덩이를 이긴 뒤에는 전설 방망이를 벼릴 수 있고, 집에 기념물이 놓인다(M8-06b)', async ({
  page,
}) => {
  await page.goto('/?try=legend');
  await page.getByTestId('gear-tool.weapon.club7').click();
  await page
    .getByTestId('gear-panel')
    .getByRole('button', { name: /벼리기/ })
    .click();
  await expect(page.getByTestId('gear-durability')).toContainText('100');
  await page.goto('/?try=bonfire');
  await expect(page.getByTestId('trophies')).toContainText('식은 숯덩이');
});

test('맛보기: 알에 음식을 먹여 전설 펫을 깨우고, 범을 타고 숲을 걷는다(M8-06c)', async ({
  page,
}) => {
  await page.goto('?try=egg');
  const pig = page.getByTestId('loot.egg_charcoal_pig');
  await expect(pig).toHaveAttribute('data-bowls', '2');
  await expect(page.getByTestId('loot.egg_white_cub')).toHaveAttribute('data-bowls', '0');
  await page.getByTestId('meal-meal.herb_soup').click();
  await page.getByTestId('give-loot.egg_white_cub').click();
  await expect(page.getByTestId('loot.egg_white_cub')).toHaveAttribute('data-bowls', '1');
  // 마지막 그릇이 속성을 정한다
  await expect(page.getByTestId('give-loot.egg_charcoal_pig')).toContainText('바람');
  await page.getByTestId('give-loot.egg_charcoal_pig').click();
  await expect(page.getByTestId('egg-hatched')).toContainText('숯돼지');
  await page.getByTestId('egg-close').click();
  await expect(pig).toHaveCount(0);
  await page.goto('?try=ride');
  await expect(page.getByTestId('minigame-stage')).toBeVisible();
});

test('맛보기: 초전설 펫 넷이 마당에 있고, 천마를 타고 숲을 걷는다(M8-06d)', async ({ page }) => {
  await page.goto('?try=mythic');
  await expect(page.getByTestId('pet-panel')).toContainText('불새');
  await expect(page.getByTestId('pet-attr')).toContainText('모든 속성');
  await expect(page.getByTestId('pet-boon')).toContainText('되살립니다');
  await page.goto('?try=ride.sky');
  await expect(page.getByTestId('minigame-stage')).toBeVisible();
});

test('맛보기: 하늘이 달라진 날에만 있는 별똥을 캐고, 그것으로 전설 칼을 깨운다(M8-06d)', async ({
  page,
}) => {
  await page.goto('/?try=secret.flatrock_meteor');
  await expect(async () => {
    await page.keyboard.press('e');
    await expect(page.getByTestId('field-toast')).toContainText('별똥 쇠', { timeout: 500 });
  }).toPass({ timeout: 15_000 });
  await page.goto('/?try=awaken');
  await page.getByTestId('gear-tool.weapon.sword7').click();
  await expect(page.getByTestId('awaken')).toContainText('보름달 이빨 칼');
  await page.getByTestId('awaken-gem.meteor_iron').click();
  await expect(page.getByTestId('gear-awake')).toBeVisible();
  await expect(page.getByTestId('gear-panel')).toContainText('보름달 이빨 칼');
  await expect(page.getByTestId('awaken')).toHaveCount(0);
});

test('맛보기: 바닷길이 열린 날 모랫길 끝에서 물질을 시작한다(M8-06d)', async ({ page }) => {
  await page.goto('/?try=searoad');
  await expect(page.getByTestId('place-dive')).toContainText('모랫길 끝');
});

test('맛보기: 재료 다섯을 바쳐 용의 알을 깨우고, 용 울음으로 내일의 하늘을 부른다(M8-06e)', async ({
  page,
}) => {
  await page.goto('/?try=dragon.egg');
  await expect(page.getByTestId('loot.egg_dragon')).toContainText('다 모았어요');
  // 천하일미가 아니면 먹지 않는다
  await page.getByTestId('meal-meal.sea_stew').click();
  await expect(page.getByTestId('give-loot.egg_dragon')).toBeDisabled();
  await page.getByTestId('meal-meal.herb_soup').click();
  await page.getByTestId('give-loot.egg_dragon').click();
  await expect(page.getByTestId('egg-hatched')).toContainText('새끼 용');
  await page.goto('/?try=dragon');
  await page.getByTestId('pet-pet.baby_dragon').click();
  await expect(page.getByTestId('pet-part')).toHaveCount(0);
  await page.getByTestId('cry-sky.lunar').click();
  await page.getByTestId('dragon-cry').click();
  await expect(page.getByTestId('cry-coming')).toContainText('월식');
  await expect(page.getByTestId('cry-rest')).toBeVisible();
  await page.goto('/?try=ride.dragon');
  await expect(page.getByTestId('minigame-stage')).toBeVisible();
});

test('맛보기: 전설 장부에서 남은 것을 보고, 다 채우면 황금 장부가 된다(M8-06e)', async ({
  page,
}) => {
  await page.goto('/?try=ledger');
  await page.getByTestId('tab-ledger').click();
  await page.getByTestId('ledger-door').click();
  await expect(page.getByTestId('ledger-left')).toBeVisible();
  await page.goto('/?try=ledger.full');
  await page.getByTestId('tab-ledger').click();
  await expect(page.getByTestId('ledger')).toContainText('황금 장부');
  await expect(page.getByTestId('ledger-combo')).toBeDisabled();
});

test('맛보기: 끝없는 굴 10층에서 힘을 고르고 섞인 보스의 문 앞에 선다', async ({ page }) => {
  await page.goto('/?try=abyss.10');
  await page.getByTestId('abyss-pick').locator('.dusk__pick').first().click();
  await page.getByTestId('field-map').click();
  await expect(page.getByTestId('abyss-bag').locator('li')).toHaveCount(1);
});

test('맛보기: 100층의 해 먹는 어둠에게 도전하고, 해 조각으로 다 두드린 칼을 더 두드린다', async ({
  page,
}) => {
  await page.goto('/?try=abyss.100');
  await page.getByTestId('abyss-auto').click();
  await expect(async () => {
    // 힘을 고른 뒤 장면이 새로 열리는 사이에 누른 키는 사라지므로, 실제 키보드처럼 되풀이해 누른다
    await page.keyboard.down('KeyW');
    await page.keyboard.press('KeyE');
    await expect(page.getByTestId('field-peek')).toContainText('해 먹는 어둠', { timeout: 300 });
  }).toPass();
  await page.keyboard.up('KeyW');
  await page.goto('/?try=sun');
  const plus = page.getByTestId('gear-plus');
  await page.getByText('보름달 이빨 칼').or(page.getByText('달 이빨 칼')).first().click();
  await expect(plus).toHaveText('5/5');
  await page.getByTestId('gear-upgrade').click();
  await expect(plus).toContainText('+6');
});

test('맛보기: 첫 다리 값을 내면 공사가 시작되고, 다 지은 구름섬 장터에서 판다(M8-11b)', async ({
  page,
}) => {
  await page.goto('/?try=sky');
  await expect(page.getByTestId('project-panel')).toContainText('하늘다리');
  await page.getByTestId('fund-all').click();
  await page.getByTestId('fund').click();
  await expect(page.getByTestId('project-building')).toBeVisible();
  await page.goto('/?try=sky.full');
  await expect(page.getByTestId('place-market')).toContainText('하늘 장터');
});

test('맛보기: 다섯 문 이어 달리기에 들어서면 첫 문의 보스가 기다린다(M8-11b)', async ({ page }) => {
  await page.goto('/?try=trial');
  await expect(page.getByTestId('minigame-stage').locator('canvas')).toBeVisible();
  await expect(async () => {
    await page.keyboard.press('KeyE');
    await expect(page.getByTestId('trial-go')).toBeVisible({ timeout: 500 });
  }).toPass();
  await page.getByTestId('trial-go').click();
  await expect(page.getByTestId('field-map')).toContainText('기록');
  await page.getByTestId('field-map').click();
  await expect(page.getByTestId('trial-next')).toContainText('1번째');
  await page.getByTestId('trial-quit').click();
  await expect(page.getByTestId('field-map')).toContainText('지도');
});

test('맛보기: 겨루기 판과 장날의 무대, 상을 놓은 방이 열린다(M8-04)', async ({ page }) => {
  await page.goto('/?try=fair');
  await page.getByRole('button').first().click();
  const canvas = page.getByTestId('minigame-stage').locator('canvas');
  await expect(canvas).toBeVisible();
  await page.goto('/?try=fairday');
  await expect(page.getByTestId('fair-masters').getByRole('button')).toHaveCount(4);
  await page.goto('/?try=room');
  await page.getByTestId('room-enter').click();
  await page.getByTestId('room-decor').click();
  await page.getByTestId('prize.scale').click();
  await page.getByTestId('room-clear').click();
  await expect(page.getByTestId('prize.scale')).not.toContainText('놓임');
});

// 바탕(body)은 스크롤을 막아 두므로 고르는 화면이 스스로 굴러가야 한다. scrollIntoView는 막혀 있어도 움직여서 바퀴로 확인한다
for (const kind of [
  'fair',
  'pal',
  'ring',
  'blade',
  'watch',
  'exam',
  'cards',
  'shop',
  'tavern',
  'feud',
  'auction',
  'museum',
])
  test(`맛보기: ${kind} 고르는 화면은 끝까지 내려가 맨 아래 단추가 보인다`, async ({ page }) => {
    await page.goto(`/?try=${kind}`);
    const list = page.locator('main');
    const last = list.getByRole('button').last();
    await expect(last).toBeVisible();
    await list.hover({ position: { x: 100, y: 100 } });
    await page.mouse.wheel(0, 3000);
    await expect(last).toBeInViewport({ ratio: 1 });
  });
