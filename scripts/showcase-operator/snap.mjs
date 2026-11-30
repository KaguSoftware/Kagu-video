// Usage: TOUCHPADEL_DIR=~/Desktop/All\ repos/TouchPadel node snap.mjs <outDir> <email> /route=name[@Button] ...
// Sign in to the local operator (fake data) and screenshot routes.
const { chromium } = await import(process.env.TOUCHPADEL_DIR + '/node_modules/playwright/index.mjs');
const [,, outDir, email = 'owner@dev.touch.local', ...routes] = process.argv;
const BASE = 'http://localhost:5190';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.25, locale: 'en-US', timezoneId: 'Asia/Baghdad' });
await page.goto(BASE);
await page.getByLabel('Email').fill(email);
await page.getByLabel('Password').fill('touch-dev-password');
await page.getByRole('button', { name: 'Sign in' }).click();
await page.getByRole('heading', { name: 'Staff sign-in' }).waitFor({ state: 'detached', timeout: 30000 });
await page.waitForTimeout(2500);
for (const r of routes) {
  // path=name or path=name@Click text (a button or tab to press first)
  const cut = r.lastIndexOf('='); const path = cut < 0 ? r : r.slice(0, cut); const rest = cut < 0 ? path.replace(/[^a-z0-9]+/gi, '_') : r.slice(cut + 1);
  const [name, click] = rest.split('@');
  await page.goto(BASE + path);
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(2000);
  if (click) {
    const target = page.getByRole('button', { name: click.startsWith('=') ? click.slice(1) : click, exact: click.startsWith('=') }).or(page.getByRole('tab', { name: click })).first();
    await target.click();
    await page.waitForLoadState('networkidle').catch(() => {});
    await page.waitForTimeout(2000);
  }
  await page.mouse.move(1, 899);
  await page.screenshot({ path: `${outDir}/${name}.png` });
  console.log('shot', name);
}
await browser.close();
