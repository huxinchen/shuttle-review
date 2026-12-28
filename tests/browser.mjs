import { strict as assert } from 'node:assert';
import { readFile, mkdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { unzipSync } from 'fflate';
const file = pathToFileURL(resolve('dist/羽迹.html')).href;
await mkdir('.work', { recursive: true });
const offline = unzipSync(await readFile('dist/ShuttleReview-offline.zip'));
assert.deepEqual(Buffer.from(offline['羽迹.html']), await readFile('dist/羽迹.html'));
const site = unzipSync(await readFile('dist/ShuttleReview-site.zip'));
const server = createServer((req, res) => {
  const key = req.url === '/' ? 'index.html' : req.url.slice(1);
  if (!Object.hasOwn(site, key)) return res.writeHead(404).end();
  res.setHeader(
    'Content-Type',
    key.endsWith('html') ? 'text/html; charset=utf-8' : 'application/octet-stream',
  );
  res.end(site[key]);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const origin = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({
  channel: process.env.BROWSER || 'chrome',
  args: ['--enable-unsafe-swiftshader'],
});
const errors = [];
try {
  for (const entry of process.env.LIVE ? [process.env.LIVE] : [file, origin + '/']) {
    const offlineMode = entry.startsWith('file:');
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
      acceptDownloads: true,
    });
    if (offlineMode) await context.setOffline(true);
    const page = await context.newPage();
    const requests = [];
    page.on('request', (r) => {
      if (r.url().startsWith('http')) requests.push([r.method(), r.url()]);
    });
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (/violates|refused to|Pose engine:/i.test(m.text())) errors.push(m.text().slice(0, 250));
    });
    const click = (selector) => page.locator(selector).click();
    const read = (selector) => page.locator(selector).innerText();
    const seekValue = async () => Number(await page.locator('#seek').inputValue());
    await page.goto(entry, { waitUntil: 'load', timeout: 60000 });
    assert.equal(await page.locator('#swings button').count(), 3);
    assert.deepEqual(await page.locator('#swings small').allTextContents(), [
      '正手高远球',
      '正手杀球',
      '反手短发球',
    ]);
    assert.match(await read('#evidence'), /球路转折/);
    assert.equal(await read('#shotName'), '正手高远球');
    assert.match(await read('#advice'), /试试先举起/);
    if (offlineMode) await page.screenshot({ path: '.work/desktop.png', fullPage: true });
    for (const width of [320, 390, 800, 905, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      await page.waitForTimeout(80);
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        'overflow at ' + width,
      );
      if (width === 390 && offlineMode)
        await page.screenshot({ path: '.work/mobile.png', fullPage: true });
    }
    assert.equal(await page.locator('.stagebtn').count(), 5);
    const slider = await page.locator('#seek').boundingBox();
    await page.mouse.click(slider.x + slider.width * 0.85, slider.y + slider.height * 0.5);
    assert.match(await read('#swings [aria-pressed=true]'), /第 3 次\s*反手短发球/);
    await click('#graph button:nth-of-type(3)');
    assert.ok((await seekValue()) > 7);
    assert.match(await read('#advice'), /短发球/);
    await click('#left');
    assert.equal(await read('#shotName'), '正手杀球');
    await click('#locate');
    const hitTime = await seekValue();
    await click('#cuePrev');
    assert.ok((await seekValue()) < hitTime);
    await click('#cueNext');
    await click('#confirm');
    await page.selectOption('#shotFix', 'drop');
    assert.match(await read('#shotLabel'), /已修正/);
    assert.match(await read('#locate'), /手动确认/);
    assert.deepEqual(await page.locator('#swings small').allTextContents(), [
      '正手高远球',
      '正手吊球',
      '反手短发球',
    ]);
    await click('#language');
    assert.match(await read('#shotName'), /Forehand drop/);
    await click('#language');
    await click('#export');
    const [mixed] = await Promise.all([page.waitForEvent('download'), click('#txt')]);
    const report = await readFile(await mixed.path(), 'utf8');
    assert.match(await read('aside.star-box'),/去 GitHub 点 Star/);
    await click('.star-skip, aside.star-box .star-direct');
    assert.equal(await page.locator('.star-box').count(),0);
    assert.match(report, /已修正 · 正手吊球/);
    assert.match(report, /手动确认/);
    await page.selectOption('#shotFix', '');
    assert.equal(await read('#shotName'), '正手杀球');
    await click('#confirm');
    assert.match(await read('#locate'), /球路转折/);
    await click('#history');
    assert.match(await read('#storageNote'), /正手杀球/);
    await click('#records .close');
    assert.ok((await seekValue()) > 4 && (await seekValue()) < 5);
    await page.locator('#advice .stagebtn').first().click();
    assert.ok((await seekValue()) < 4.5);
    await click('#peak');
    await click('#prev');
    const prev = await seekValue();
    await click('#next');
    assert.ok((await seekValue()) > prev);
    await page.selectOption('#speed', '.5');
    await click('#loop');
    await click('#play');
    const began = await seekValue();
    await page.waitForTimeout(350);
    await click('#play');
    assert.ok((await seekValue()) > began);
    await click('#bones');
    assert.equal(await page.getAttribute('#bones', 'aria-pressed'), 'false');
    await click('#trail');
    await click('#loop');
    await click('#bones');
    await click('#trail');
    await page.locator('#swings button').first().click();
    await page.locator('#advice .stagebtn').first().click();
    await click('#compare');
    assert.ok(await page.isVisible('#reference'));
    await page.waitForTimeout(100);
    if (offlineMode) {
      await page.locator('#toast').waitFor({ state: 'hidden' });
      await page.screenshot({ path: '.work/pairing.png', fullPage: true });
    }
    await click('#team');
    assert.ok(await page.isVisible('#summary'));
    await click('#language');
    assert.match(await read('#shotName'), /Forehand clear/);
    assert.match(await read('#summary'), /Forehand smash/);
    for (const width of [320, 390, 810, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        'English overflow at ' + width,
      );
    }
    await click('#language');
    await click('#team');
    await click('#compare');
    for (const mode of ['serve', 'backhand', 'drop', 'smash', 'clear']) {
      await click('[data-mode=' + mode + ']');
      assert.equal(await page.locator('#swings button').count(), 3);
    }
    await click('#history');
    await click('#record');
    await page.locator('#sessions button').first().click();
    assert.ok(await page.isVisible('#comparison'));
    await click('#history');
    await click('#sessions button:last-child');
    await click('#sessions button:last-child');
    await click('#records .close');
    await click('#export');
    const [picture] = await Promise.all([page.waitForEvent('download'), click('#png')]);
    assert.equal(await page.locator('.star-box').count(),0);
    const png = await readFile(await picture.path());
    assert.equal(png.readUInt32BE(16), 1080);
    if (offlineMode) await picture.saveAs('.work/share-v2.png');
    await click('#export');
    const [d] = await Promise.all([page.waitForEvent('download'), click('#txt')]);
    const exported = await readFile(await d.path(), 'utf8');
    assert.ok(exported.includes('模拟示例') && exported.includes('第 3 次'));
    await page.evaluate(()=>localStorage.removeItem('hxc.shuttle-review.star.seen'));
    await page.reload({waitUntil:'load',timeout:60000});
    await click('#language');
    await click('[data-star-download]');
    assert.equal(await read('.star-direct'),'Download now');
    assert.equal(await page.getAttribute('.star-skip','href'),await page.getAttribute('[data-star-download]','href'));
    await page.keyboard.press('Escape');
    await click('#language');
    await click('#guide');
    await click('#help .close');
    await click('#compare');
    await click('#import');
    assert.equal(await page.inputValue('#action'), 'auto');
    await page.setInputFiles('#file', {
      name: 'bad.mp4',
      mimeType: 'video/mp4',
      buffer: Buffer.from('invalid'),
    });
    await page.waitForSelector('#error:not([hidden])');
    await page.setInputFiles('#file', 'tests/empty.webm');
    await page.waitForSelector('#picked:not([hidden])');
    await page.fill('#from', '1');
    await click('#start');
    assert.match(await read('#error'), /秒/);
    await page.fill('#from', '0');
    await click('#fast');
    await click('#detect');
    if (offlineMode) {
      await click('#start');
      await click('#stop');
      await page.waitForSelector('#error:not([hidden])');
      assert.match(await read('#error'), /已停止/);
    }
    await click('#start');
    await page.waitForSelector('#busy[hidden]', { state: 'attached', timeout: 125000 });
    assert.equal(
      await page.isVisible('#upload'),
      false,
      JSON.stringify([await page.textContent('#error'), errors]),
    );
    assert.match(await read('#advice'), /没有找到清晰/);
    assert.equal(await page.locator('#swings button').count(), 0);
    assert.ok(await page.isDisabled('#compare'));
    assert.ok(await page.isHidden('#reference'));
    await click('#mark');
    assert.match(await read('#toast'), /不清楚/);
    await click('#settings');
    await click('[data-hand=left]');
    await click('#mirror');
    await click('#start');
    assert.match(await read('#info'), /左手持拍 · 镜像/);
    await click('#reset');
    assert.equal(await page.locator('#swings button').count(), 3);
    assert.ok(await page.isEnabled('#compare'));
    if (process.env.CHECK_VIDEO) {
      await click('#import');
      if (await page.isChecked('#fast')) await click('#fast');
      if (!(await page.isChecked('#detect'))) await click('#detect');
      await page.setInputFiles('#file', process.env.CHECK_VIDEO);
      await click('#start');
      await page.waitForSelector('#busy[hidden]', { state: 'attached', timeout: 125000 });
      console.log((await read('#advice')).slice(0, 260));
      const n = await page.locator('#swings button').count();
      assert.ok(n > 0);
      await click('#prev');
      await click('#prev');
      await click('#prev');
      await click('#prev');
      for (let i = 0; i < 10 && !(await read('#readout')).includes('肘角'); i++)
        await click('#prev');
      await click('#mark');
      assert.equal(await page.locator('#swings button').count(), n + 1);
      await click('#mark');
      assert.equal(await page.locator('#swings button').count(), n);
      await click('#reset');
    }
    if (process.env.MATCH) {
      await click('#import');
      await page.setInputFiles('#file', process.env.MATCH);
      if (await page.isChecked('#fast')) await click('#fast');
      if (!(await page.isChecked('#detect'))) await click('#detect');
      await page.waitForSelector('#picked:not([hidden])');
      await page.fill('#from', '5.5');
      await page.fill('#to', '9.9');
      await click('#crop');
      const bb = await page.locator('#region').boundingBox();
      const move = (x, y) => page.mouse.move(bb.x + bb.width * x, bb.y + bb.height * y);
      await move(0.18, 0.393);
      await page.mouse.down();
      await move(0.63, 0.98);
      await page.mouse.up();
      await click('#crop');
      await click('#start');
      await page.waitForSelector('#busy[hidden]', { state: 'attached', timeout: 120000 });
      console.log('Match', await read('#impact'), await read('#total'));
      assert.ok(await page.isVisible('#locate'));
      assert.equal(await read('#shotName'), '正手高远球');
      assert.match(await read('#evidence'), /球路转折/);
      if (process.env.MATCH_AUDIO) assert.match(await read('#evidence'), /多项吻合.*音画相差/);
      await click('#locate');
      assert.ok(Math.abs((await seekValue()) - 7.15) < 0.11);
      await click('#confirm');
      assert.match(await read('#locate'), /手动确认/);
      await page.selectOption('#shotFix', 'backhand');
      assert.equal(await read('#shotName'), '反手高远球');
      assert.match(await read('#locate'), /手动确认/);
      await click('[data-mode=clear]');
      await click('[data-mode=auto]');
      assert.equal(await read('#shotName'), '反手高远球');
      assert.match(await read('#locate'), /手动确认/);
      await page.selectOption('#shotFix', '');
      await click('#confirm');
      assert.doesNotMatch(await read('#locate'), /手动确认/);
    }
    for (const [method, url] of requests) {
      assert.equal(method, 'GET');
      assert.ok(!offlineMode && url.startsWith(entry), 'unexpected network ' + url);
      assert.ok(!new URL(url).search);
    }
    if (offlineMode) assert.equal(requests.length, 0);
    else
      for (const name of ['vision', 'pose', 'loader'])
        assert.ok(requests.some(([_, url]) => url.endsWith('assets/' + name + '.bin')));
    assert.deepEqual(errors, []);
    console.log('PASS', offlineMode ? 'offline' : entry, requests.length + ' HTTP requests');
    await context.close();
  }
} finally {
  await browser.close();
  server.close();
}
