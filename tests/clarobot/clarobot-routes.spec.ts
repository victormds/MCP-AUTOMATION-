import { test, expect } from '../../fixtures/evidence';
import { ClaroBotPage } from '../../pages/clarobot.page';
import { tagsFor } from '../../utils/tags';
import { ENV_NAME } from '../../utils/env';
import { ROUTES, type Route } from './routes.data';

// ClaroBot - every route of its option tree (see routes.data.ts). Each case
// starts a new conversation, follows the route option by option and checks,
// at the end of it, the answer of the bot, the options it offers next and its
// links. Options that hand the chat to a human agent, log in, register, rate
// the bot or ask for personal data are never chosen: they are only checked as
// offered options.

/** Without accents, case, emoji or extra spaces: how answers are compared. */
const plain = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().toLowerCase();

/** Main menu option of a route: its first step. */
const BRANCHES = [...new Set(ROUTES.map((r) => r.path[0]))];

// ClaroBot lives only on the public production site.
test.skip(ENV_NAME !== 'default', 'ClaroBot runs in production only.');

for (const branch of BRANCHES) {
  test.describe(`ClaroBot › Routes › ${branch}`, () => {
    for (const route of ROUTES.filter((r) => r.path[0] === branch)) {
      test(`${route.id} - ${route.path.join(' › ')}`, tagsFor(route.id), async ({ page }) => {
        const bot = new ClaroBotPage(page);
        await bot.goto();
        await bot.open();
        for (const step of route.path) {
          await test.step(`Choose "${step}"`, async () => {
            await bot.choose(step);
          });
        }
        await checkEnd(bot, route);
      });
    }
  });
}

async function checkEnd(bot: ClaroBotPage, route: Route): Promise<void> {
  const answer = await bot.answer();
  expect(plain(answer), `answer of "${route.path.at(-1)}"`).toContain(plain(route.says));
  expect(await bot.lastOptionTexts(), 'options offered next').toEqual(route.options);
  // Options that leave the chat (links) and the links in the answer: secure, to a known site.
  const hrefs = await bot.root.evaluate((root) => {
    const all = [...root.querySelectorAll('.aivochat-message')];
    const lastUser = all.map((m) => m.classList.contains('aivochat-message-client')).lastIndexOf(true);
    return all.slice(lastUser + 1).flatMap((m) => [...m.querySelectorAll('a[href]')]).map((a) => a.getAttribute('href') ?? '').filter((h) => /^https?:/i.test(h));
  });
  for (const href of hrefs) {
    expect(href, 'link of the answer uses https').toMatch(/^https:\/\//i);
  }
  // The links of the route still go to the same site (the full address can change: tracking, campaigns).
  const hosts = hrefs.map((h) => new URL(h).host);
  for (const link of route.links) {
    expect(hosts, `link "${link.text}" goes to ${link.host}`).toContain(link.host);
  }
}
