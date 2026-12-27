// Behaviour added after the December 2026 review: error screens, one notice at a
// time, grouped settings, 登出, text-only posts without a download button, a
// download that goes on after a failure, notes kept when a share link turns out
// to be saved already, 原貼文已刪除 and 精選保存原檔.
const { run } = require('./lib/harness.cjs');

run(__filename, async ({ base, newPage, check, step, until, scheme, out }) => {
  const errs = [];
  const open = async (query = '') => {
    const page = await newPage();
    if (!query.includes('fail=draw')) page.on('pageerror', (e) => errs.push(e.message));
    await page.goto(base + query);
    return page;
  };
  let page = await open('/?fail=open');
  const has = async (s) => (await page.getByText(s).count()) > 0;
  const shows = (s) => until(() => has(s), { timeout: 6000 });
  const btn = (name) => page.getByRole('button', { name });
  const wait = (ms) => page.waitForTimeout(ms);
  const shot = async (name) => { await wait(400); await page.screenshot({ path: `${out}/${scheme}-${name}.png` }); };
  const U = (code, user) => `https://www.threads.com/@${user}/post/${code}`;
  const addLink = async (url, { note } = {}) => {
    await btn('收藏連結').last().click(); await wait(300);
    await page.getByLabel('貼文連結').fill(url);
    await page.getByText('收藏', { exact: true }).last().click(); await wait(200);
    if (note) {
      if (await has('加一句筆記…')) await page.getByText('加一句筆記…').click();
      await page.getByLabel(/筆記/).last().fill(note);
    }
    await page.getByText('完成', { exact: true }).click(); await wait(1200);
  };

  await step('collection that does not open', async () => {
    check('error screen instead of a blank app', !!(await shows('打不開收藏')));
    check('says why', await has('database disk image is malformed'));
    await btn('匯出錯誤紀錄').click(); await wait(200);
    const log = await page.evaluate(() => window.__errorLog || '');
    check('log has the error', /無法開啟收藏/.test(log) && /malformed/.test(log));
    await shot('01-open-failed');
    await btn('再試一次').click();
    check('retry opens the app', !!(await shows('還沒有收藏')));
  });
  await page.close();

  page = await open('/?fail=draw');
  await step('screen that throws', async () => {
    check('error boundary shown', !!(await shows('畫面出了問題')));
    await btn('再試一次').click();
    check('retry draws the app', !!(await shows('還沒有收藏')));
  });
  await page.close();

  page = await open();
  await wait(2000);

  await step('text-only post has no download', async () => {
    await addLink(U('TXT1', 'quiet.one'));
    await btn(/@quiet\.one/).first().click(); await wait(600);
    check('detail open', await has('開啟原文'));
    check('no 下載到相簿', !(await has('下載到相簿')));
    await btn('返回').last().click(); await wait(400);
  });

  await step('download goes on where it broke off', async () => {
    await addLink(U('CARBREAK1', 'tainan.eats'));
    await btn(/@tainan\.eats/).first().click(); await wait(600);
    await page.getByText('下載到相簿', { exact: true }).click();
    check('picker', !!(await shows('下載哪幾項')));
    await page.getByText('下載 3 項').click();
    check('fails half-way', !!(await shows(/下載失敗 · 點這裡重試/)));
    await btn('返回').last().click(); await wait(400);
    await page.getByText(/下載失敗 · 點這裡重試/).click();
    check('retry does not start over', !!(await shows('下載中 2/3')) && !(await has('下載哪幾項')));
    check('finishes', !!(await shows(/已存到相簿/)));
  });

  await step('one notice at a time', async () => {
    check('triage entry alone', await has(/整理未分類（2 篇）/));
    await addLink(U('LIMIT1', 'a.a')); await addLink(U('FAIL2', 'b.b'));
    check('labelled as limited', await has('Threads 暫時限制讀取'));
    check('failure strip', (await page.getByTestId('fetch-health').count()) === 1);
    check('nothing else stacked', !(await has(/整理未分類/)));
    await shot('02-one-notice');
    await btn('先不要提醒').click(); await wait(300);
    check('the next one follows', await has(/整理未分類/));
  });

  await step('note survives a share link that was saved already', async () => {
    const share = 'https://www.threads.com/share/IMGdup/';
    await addLink(share, { note: '第一次' });
    await addLink(share, { note: '第二次' });
    check('still one card', (await btn(/@someone\.tw/).count()) === 1);
    await btn(/@someone\.tw/).first().click(); await wait(600);
    check('both notes kept', (await has(/第一次/)) && (await has(/第二次/)));
    await btn('返回').last().click(); await wait(400);
  });

  await step('a post deleted after it was saved is marked', async () => {
    await addLink(U('VANISH1', 'gone.soon'));
    await wait(1200); // its picture fails, so the card is read again: first miss
    const card = btn(/@gone\.soon/).first();
    check('one miss is not enough', !/原貼文已刪除/.test((await card.getAttribute('aria-label')) || ''));
    await page.evaluate(() => { const now = Date.now; Date.now = () => now() + 11 * 60 * 1000; });
    await card.click();
    check('second miss, 11 minutes later, marks it', !!(await shows(/原貼文已刪除或不公開/)));
    check('no download offered', !(await has('下載到相簿')));
    await btn('返回').last().click(); await wait(400);
  });

  await step('settings groups, about, originals', async () => {
    await btn('設定').first().click(); await wait(700);
    for (const g of ['整理', '外觀', '備份與保存', '帳號與更新']) check(`group ${g}`, (await page.getByRole('heading', { name: g, exact: true }).count()) === 1);
    check('about folded', !(await has('字型')));
    await shot('03-settings');
    await page.getByRole('switch', { name: '精選保存原檔' }).click(); await wait(300);
    await btn(/關於這個 App/).click(); await wait(300);
    check('about opens', (await has('字型')) && (await has('匯出錯誤紀錄')));
    await btn(/關於這個 App/).scrollIntoViewIfNeeded();
    await shot('04-settings-about');
    await btn('關閉').first().click(); await wait(500);
    await btn(/@tainan\.eats/).first().click(); await wait(600);
    await btn('設為精選').click(); await wait(500);
    check('files kept for the 精選 post', (await page.evaluate(() => window.__originals().length)) === 3);
    await btn('返回').last().click(); await wait(400);
    await btn('設定').first().click(); await wait(700);
    check('usage shown', await has(/已保存 1 篇 · 3 MB/));
    await btn('清除').click(); await wait(200);
    check('clearing asks first', await has(/會找不回來/));
    await btn('確定清除').click(); await wait(300);
    check('cleared', (await page.evaluate(() => window.__originals().length)) === 0 && !(await has(/已保存 1 篇/)));
  });

  await step('logout', async () => {
    await btn(/登出 Threads/).click(); await wait(600);
    check('asks first', await has('登出 Threads？'));
    await shot('05-logout');
    await btn('登出').click();
    check('done, collection kept', !!(await shows('已登出 Threads，收藏都還在')) && (await btn(/@tainan\.eats/).count()) > 0);
  });

  await step('update check that fails says so', async () => {
    await page.route(/^https:\/\/api\.github\.com\//, (r) => r.abort());
    await btn('設定').first().click(); await wait(600);
    await btn(/檢查更新/).click();
    check('not 「已是最新版本」', !!(await shows('檢查失敗，請確認網路後再試')) && !(await has('已是最新版本')));
  });
  check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
});
