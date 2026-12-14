import { test } from './support/fixtures';
import { registerViaUi } from './support/ui';
import { uniquePhone } from './support/env';

test('debug cookie rotation across reloads', async ({ page }) => {
  const user = await registerViaUi(page, { firstName: 'Dbg', lastName: 'User', phone: uniquePhone() });
  const dumpCookies = async (tag: string) => {
    const c = await page.context().cookies();
    console.log(`COOKIE ${tag}`, JSON.stringify(c.map((x) => x.name + '=' + x.value.slice(0, 12))));
  };
  await dumpCookies('after-login');
  page.on('response', (r) => {
    if (r.url().includes('/auth/refresh')) {
      console.log('REFRESH-RESP status=', r.status());
      const sc = r.headers()['set-cookie'] ?? [];
      console.log('REFRESH-RESP set-cookie=', JSON.stringify(sc));
    }
  });
  await page.reload();
  await page.waitForTimeout(1500);
  await dumpCookies('after-reload1');
  await page.reload();
  await page.waitForTimeout(1500);
  await dumpCookies('after-reload2');
});
