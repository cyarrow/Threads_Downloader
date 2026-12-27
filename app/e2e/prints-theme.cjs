// 相片 theme (the default) and the 3D tag objects: the empty shelf, prints on the
// desk with 精選's ribbon, tag covers and the tag page's object, picking another
// object for a tag, the deck, and the tied stack once 未分類 is sorted.
const { run } = require('./lib/harness.cjs');
const U = (code, author) => `https://www.threads.com/@${author}/post/${code}`;

run(__filename, async ({ base, newPage, check, step, scheme, out }) => {
  const page = await newPage({ media: true });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('response', (r) => r.status() >= 400 && !r.url().includes('api.github.com') && errs.push('HTTP ' + r.status() + ' ' + r.url()));
  page.setDefaultTimeout(6000);
  const wait = (ms) => page.waitForTimeout(ms);
  let n = 0;
  const shot = async (name) => { await wait(400); await page.screenshot({ path: `${out}/${scheme}-${String(++n).padStart(2, '0')}-${name}.png` }); };
  // Visible pictures whose file name contains `part`.
  const art = (part) => page.locator('img').evaluateAll((els, p) => els.filter((e) => e.src.includes(p) && e.checkVisibility() && e.getBoundingClientRect().width > 0 && e.naturalWidth > 0).length, part);
  const addLink = async (url, tag) => {
    await page.getByRole('button', { name: '收藏連結', exact: true }).last().click(); await wait(300);
    await page.getByLabel('貼文連結').fill(url);
    await page.getByText('收藏', { exact: true }).last().click(); await wait(1300);
    if (tag) { await page.getByRole('checkbox', { name: tag }).last().click(); await page.getByText('完成', { exact: true }).click(); }
    else await page.getByRole('button', { name: '關閉' }).last().click();
    await wait(600);
  };

  await page.goto(base); await wait(2500);

  await step('empty shelf', async () => {
    check('empty wall shows the four objects on the desk', (await art('obj-')) === 4 && (await art('desk-' + scheme)) >= 1);
    await shot('empty');
  });
  await step('prints', async () => {
    await addLink(U('IMG1', 'jp.travel'), '旅遊');
    await addLink(U('CAR1', 'tainan.eats'), '美食');
    await addLink(U('TXT1', 'quiet.notes'), '生活');
    await addLink(U('VID1', 'starlight.daily'), '追星');
    await addLink(U('SEA1', 'aurora.band'), '追星');
    await addLink(U('IDOL1', 'fan.board'), '追星');
    check('no ribbon before 精選', (await art('ribbon')) === 0);
    const box = await page.getByRole('button', { name: /@fan\.board/ }).first().boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + 20); await page.mouse.down(); await wait(700); await page.mouse.up(); await wait(400);
    await page.getByText('設為精選（放大成整排）').click(); await wait(700);
    check('精選 has a ribbon', (await art('ribbon')) === 1);
    await wait(3500); // the toast goes away
    await shot('wall');
    await page.mouse.move(195, 600); await page.mouse.wheel(0, 500); await wait(400);
    await shot('wall-scrolled');
    await page.mouse.wheel(0, -3000); await wait(400);
  });
  await step('tag covers and page', async () => {
    await page.getByRole('button', { name: '所有標籤' }).click(); await wait(700);
    check('each cover has its object', (await art('obj-star')) === 1 && (await art('obj-food')) === 1 && (await art('obj-trip')) === 1);
    await shot('tags');
    await page.getByRole('button', { name: /^追星，/ }).click(); await wait(700);
    check('tag page shows its object', (await art('obj-star')) === 1 && (await page.getByText('3 篇', { exact: true }).count()) > 0);
    await shot('tag-page');
    await page.getByRole('button', { name: '返回所有標籤' }).click(); await wait(500);
  });
  await step('pick another object', async () => {
    await page.getByRole('button', { name: '編輯標籤' }).click(); await wait(700);
    await shot('tag-manager');
    await page.getByRole('button', { name: /^追星/ }).last().click(); await wait(600);
    check('starts on the object its name suggests', (await page.getByRole('radio', { name: '小物 手燈', checked: true }).count()) === 1);
    await page.getByRole('radio', { name: '小物 貓咪' }).click(); await wait(300);
    check('picked object is checked', (await page.getByRole('radio', { name: '小物 貓咪', checked: true }).count()) === 1);
    await shot('object-picker');
    await page.getByRole('button', { name: '儲存' }).click(); await wait(500);
    await page.getByRole('button', { name: '返回', exact: true }).last().click(); await wait(600);
    check('the cover shows it', (await art('obj-pet')) === 1 && (await art('obj-star')) === 0);
    await page.getByRole('button', { name: '返回收藏' }).click(); await wait(400);
  });
  await step('no match', async () => {
    await page.getByRole('button', { name: '搜尋', exact: true }).first().click(); await wait(300);
    await page.getByLabel('搜尋作者或內文').fill('zzzz'); await wait(500);
    check('an empty search shows the open box', (await art('obj-box')) === 1);
    await shot('no-match');
    await page.getByText('清除篩選').last().click(); await wait(400);
  });
  await step('detail', async () => {
    await page.getByRole('button', { name: /@jp\.travel/ }).first().click(); await wait(900);
    await shot('detail');
    await page.getByRole('button', { name: '返回' }).first().click(); await wait(500);
  });
  await step('deck', async () => {
    await page.getByRole('tab', { name: '翻翻' }).click(); await wait(800);
    await shot('deck');
    await page.mouse.move(195, 380); await page.mouse.down(); await page.mouse.move(290, 370, { steps: 8 });
    await shot('deck-drag');
    await page.mouse.move(195, 380, { steps: 8 }); await page.mouse.up(); await wait(700);
    await page.getByRole('checkbox', { name: '未分類' }).last().click(); await wait(700);
    check('sorted 未分類 shows the tied stack', (await art('done')) === 1);
    await shot('deck-done');
  });
  await step('stream', async () => {
    await page.getByRole('tab', { name: '串流' }).click(); await wait(900);
    await shot('stream');
  });
  const w = await page.evaluate(() => document.documentElement.scrollWidth);
  check('no horizontal overflow', w <= 390, String(w));
  check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
}, { autoplay: true });
