import { expect, test, type Page } from '@playwright/test';

import { completeOnboarding, loginWithCode, MAILPIT } from './helpers';

test.skip(!MAILPIT, 'Lokaler Stack nötig');

const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
const video = (id: string, platform: string, views: number, more: object = {}) => ({
  id,
  post_id: null,
  group_id: 'g1',
  social_account_id: platform,
  platform,
  title: '',
  caption: 'Drei Tools für jeden Tag',
  permalink: `https://${platform}.test/${id}`,
  cover_url: null,
  published_at: daysAgo(4),
  synced_at: daysAgo(0),
  views,
  likes: 10,
  comments: 2,
  shares: null,
  saves: null,
  reach: null,
  avg_watch_ms: null,
  ...more,
});

/** Plattform-Zahlen kommen in echt vom Server; hier simuliert. */
async function mock(page: Page, accounts: object[], videos: object[]) {
  const rest = (table: string, json: unknown) =>
    page.route(`**/rest/v1/${table}?*`, (r) => r.fulfill({ json, headers: cors }));
  await rest('social_accounts', accounts);
  await rest('social_videos', videos);
  await rest(
    'social_video_days',
    [3, 2, 1].map((n) => ({ video_id: 'a', day: daysAgo(n).slice(0, 10), views: 1000 - n * 100 })),
  );
  await page.route('**/functions/v1/sync-insights', (r) =>
    r.fulfill({ json: { synced: 1, failed: 0 }, headers: cors }),
  );
}
const account = (platform: string, status = 'connected') => ({
  id: platform,
  platform,
  display_name: `max-${platform}`,
  status,
  insights_error: null,
});

test('Insights: eine Kachel pro Video, Zahlen je Plattform', async ({ page, request }) => {
  await loginWithCode(page, request, `e2e-insights-${Date.now()}@example.com`);
  await completeOnboarding(page);
  await page.getByRole('tab', { name: 'Insights' }).click();
  await expect(page.getByText('Sieh, was funktioniert')).toBeVisible();

  await mock(
    page,
    [account('instagram'), account('youtube'), account('tiktok', 'expired')],
    [
      video('a', 'instagram', 900, { saves: 31, avg_watch_ms: 7400 }),
      video('b', 'youtube', 300),
      video('c', 'instagram', 5000, { group_id: 'g2', caption: 'Alter Hit', published_at: daysAgo(60) }),
    ],
  );
  await page.goto('/insights');
  const tiles = page.getByTestId('insight-tile');
  await expect(tiles).toHaveCount(1);
  await expect(tiles.first()).toHaveAttribute('aria-label', /1\.200 Aufrufe, Instagram, YouTube/);
  await expect(page.getByTestId('insights-total')).toContainText('1.200');
  await expect(page.getByTestId('insights-learning')).toContainText('Videos mit Zahlen');
  // Wochenrückblick: neue Aufrufe seit der Veröffentlichung vor vier Tagen
  await expect(page.getByTestId('insights-week')).toContainText('900');
  await expect(page.getByTestId('insights-week-top')).toContainText('900 neue Aufrufe');
  await expect(page.getByText(/TikTok \(max-tiktok\): Die Anmeldung ist abgelaufen/)).toBeVisible();

  await page.getByRole('tab', { name: 'Alle' }).click();
  await expect(tiles).toHaveCount(2);
  await page.getByTestId('insights-sort').click();
  await expect(tiles.first()).toContainText('Alter Hit');

  await tiles.last().click();
  await expect(page.getByTestId('insight-total')).toContainText('1.200');
  await expect(page.getByTestId('insight-winner')).toContainText('Instagram: 75 %');
  await expect(page.getByTestId('insight-instagram')).toContainText('7,4 Sek.');
  await expect(page.getByTestId('insight-instagram').getByTestId('metric-shares')).toHaveCount(0);
  await expect(page.getByTestId('insight-youtube')).toContainText('300');
  await expect(page.getByTestId('day-chart')).toContainText('+100');
});
