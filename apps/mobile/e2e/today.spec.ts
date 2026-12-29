import { expect, test, type Page } from '@playwright/test';

/**
 * Heute-Seite mit iPhone-Rahmen (D-075). Läuft ohne lokalen Stack: Anmeldung und Datenbank sind nachgestellt,
 * die Videos sind die eigenen Loops aus public/loops.
 */
const SUPABASE = process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:54321';
const USER = '11111111-1111-4111-8111-111111111111';
const BRAND = '22222222-2222-4222-8222-222222222222';

const TITLES = [
  '3 KI-Tools, die mir jede Woche 5 Stunden sparen',
  'So schneide ich ein Reel in 10 Minuten',
  'Was nach 30 Tagen täglich Posten passiert, wenn du dabei nur ein einziges Handy und gar kein Budget hast',
];
const LOOPS = ['studio', 'cut', 'post'];

const idea = (i: number, embedOnly: boolean) => ({
  id: `33333333-3333-4333-8333-33333333333${i}`,
  user_id: USER,
  brand_id: BRAND,
  source: 'daily',
  generator: 'gemini',
  hashtags: [],
  caption: '',
  script: '',
  environment: '',
  shot_list: [],
  platforms: [],
  position: i + 1,
  status: 'new',
  title: TITLES[i],
  hook: 'Hätte ich das bloß früher gewusst.',
  best_time: '17:00',
  cover_image_url: null,
  cover_video_url: null,
  cover_credit: null,
  idea_references: [
    {
      id: `r${i}`,
      url: 'https://www.instagram.com/reel/C9abc123/',
      platform: 'instagram',
      creator_handle: 'beispiel',
      is_source: false,
      view_count: 2_400_000,
      like_count: 91_000,
      comment_count: 1200,
      video_url: embedOnly ? null : `http://localhost:${process.env.E2E_PORT ?? 8081}/loops/${LOOPS[i]}.mp4`,
      thumbnail_url: null,
    },
  ],
});

async function openToday(
  page: Page,
  {
    embedOnly = false,
    consent = true,
    youtube = false,
  }: { embedOnly?: boolean; consent?: boolean; youtube?: boolean } = {},
) {
  if (consent) await page.addInitScript(() => localStorage.setItem('clippilot.external-media', 'on'));
  await page.addInitScript(
    ({ key, user }) => {
      const session = {
        access_token: 'test',
        refresh_token: 'test',
        token_type: 'bearer',
        expires_in: 86_400,
        expires_at: Math.floor(Date.now() / 1000) + 86_400,
        user: { id: user, aud: 'authenticated', email: 'test@example.com', app_metadata: {}, user_metadata: {} },
      };
      localStorage.setItem(key, JSON.stringify(session));
    },
    { key: `sb-${new URL(SUPABASE).hostname.split('.')[0]}-auth-token`, user: USER },
  );
  // Instagram nicht wirklich laden
  await page.route('https://www.instagram.com/**', (route) => route.fulfill({ status: 200, body: '<html></html>' }));
  await page.route('https://www.youtube-nocookie.com/**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<html></html>' }),
  );
  await page.route('https://i.ytimg.com/**', (route) => route.fulfill({ status: 200, body: '' }));
  await page.route(`${SUPABASE}/**`, (route) => {
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 200, headers });
    const table = new URL(route.request().url()).pathname.split('/').pop() ?? '';
    const rows: Record<string, unknown> = {
      profiles: [
        {
          user_id: USER,
          active_brand_id: BRAND,
          onboarding_completed_at: '2026-01-01T00:00:00Z',
          example_platform: youtube ? 'youtube' : null,
        },
      ],
      brands: [{ id: BRAND, user_id: USER, name: 'KI für Gründer', posting_frequency_per_week: 5, is_demo: false }],
      daily_ideas: [0, 1, 2].map((i) => {
        const base = idea(i, embedOnly);
        if (!youtube) return base;
        const short = { ...base.idea_references[0]!, id: `y${i}`, video_url: null, platform: 'youtube' };
        return {
          ...base,
          idea_references: [
            ...base.idea_references,
            { ...short, url: `https://www.youtube.com/shorts/abcDEF1234${i}` },
          ],
        };
      }),
    };
    return route.fulfill({ status: 200, headers, json: rows[table] ?? [] });
  });
  await page.goto('/');
  await expect(page.getByTestId('phone-frame')).toBeVisible();
  await expect(page.getByTestId('idea-text')).toContainText(TITLES[0] as string);
  // Startanimation abwarten, sie liegt sonst noch über der Seite
  await expect(page.getByTestId('intro')).toHaveCount(0);
}

const box = async (page: Page, id: string) => {
  const rect = await page.getByTestId(id).boundingBox();
  if (!rect) throw new Error(`${id} fehlt`);
  return rect;
};

test('Pfeile bewegen nur das Reel, der Rahmen steht still', async ({ page }) => {
  await openToday(page);
  const island = page.getByTestId('phone-island');
  const frame = await box(page, 'phone-frame');
  await expect(island).toHaveText('Idee 1');

  await page.getByRole('button', { name: 'Nächste Idee' }).click();
  await expect(island).toHaveText('Idee 2');
  await expect(page.getByTestId('idea-text')).toContainText(TITLES[1] as string);
  // Das zweite Reel füllt nach dem Wischen genau die Bildfläche
  await expect.poll(async () => Math.round((await box(page, 'idea-card-2')).x - frame.x)).toBe(9);
  const reel = await box(page, 'idea-card-2');
  expect(Math.round(reel.width)).toBe(Math.round(frame.width - 18));
  expect(Math.round(reel.height)).toBe(Math.round(frame.height - 18));
  // 9:16 und nicht beschnitten; das Nachbar-Reel liegt mit Abstand daneben
  expect(reel.width / reel.height).toBeCloseTo(9 / 16, 3);
  await expect(page.getByTestId('idea-card-2').getByTestId('idea-video')).toHaveCSS('object-fit', 'contain');
  await expect.poll(async () => (await box(page, 'idea-card-3')).x - reel.x - reel.width).toBeGreaterThan(10);

  await page.getByRole('button', { name: 'Nächste Idee' }).click();
  await expect(island).toHaveText('Idee 3');
  await page.getByRole('button', { name: 'Nächste Idee' }).click();
  await expect(island).toHaveText('Idee 1');
  await page.getByRole('button', { name: 'Vorherige Idee' }).click();
  await expect(island).toHaveText('Idee 3');
  expect(await box(page, 'phone-frame')).toEqual(frame);
});

test('Wischen blättert, Tippen öffnet das Reel, „Zur Idee“ die Idee', async ({ page }) => {
  await openToday(page);
  const frame = await box(page, 'phone-frame');
  const y = frame.y + frame.height / 2;
  await page.mouse.move(frame.x + frame.width - 30, y);
  await page.mouse.down();
  await page.mouse.move(frame.x + 40, y, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByTestId('phone-island')).toHaveText('Idee 2');
  await expect(page.getByTestId('reel-viewer')).toHaveCount(0);

  await page.getByTestId('idea-card-2').click();
  await expect(page.getByTestId('reel-viewer')).toBeVisible();
  await page.getByTestId('reel-close').click();
  await page.getByTestId('open-idea').click();
  await expect(page).toHaveURL(/\/idea\/33333333-3333-4333-8333-333333333331/);
});

test('Ton: nur das Reel im Bild ist zu hören, der Knopf schaltet ihn aus', async ({ page }) => {
  await openToday(page);
  /** Nummern der Reels, die gerade mit Ton laufen */
  const loud = () =>
    page
      .getByTestId('idea-video')
      .evaluateAll((all) => (all as HTMLVideoElement[]).flatMap((v, i) => (v.paused || v.muted ? [] : [i + 1])));
  const button = page.getByRole('switch', { name: 'Ton des Reels' });
  // Ohne Klick sperren Browser den Ton; schon der erste Klick gibt ihn frei
  if (!(await button.isChecked())) await button.click();
  await expect(button).toBeChecked();
  await expect.poll(loud).toEqual([1]);
  await page.getByTestId('idea-next').click();
  await expect.poll(loud).toEqual([2]);

  await page.getByTestId('idea-card-2').click();
  await expect(page.getByTestId('reel-viewer')).toBeVisible();
  await expect.poll(loud).toEqual([]);
  await page.getByTestId('reel-close').click();
  await expect.poll(loud).toEqual([2]);

  await page.getByRole('tab', { name: 'Planer' }).click();
  await expect.poll(loud).toEqual([]);
  await page.getByRole('tab', { name: 'Heute' }).click();
  await button.click();
  await expect(button).not.toBeChecked();
  await expect.poll(loud).toEqual([]);
});

test('Text ausblenden macht das iPhone größer und bleibt gemerkt', async ({ page }) => {
  await openToday(page);
  const toggle = page.getByRole('switch', { name: 'Text zum Reel anzeigen' });
  await expect(toggle).toBeChecked();
  const before = await box(page, 'phone-frame');
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await expect(page.getByTestId('idea-text')).toHaveCount(0);
  await expect.poll(async () => (await box(page, 'phone-frame')).height).toBeGreaterThan(before.height + 40);
  await page.reload();
  await expect(page.getByTestId('phone-frame')).toBeVisible();
  await expect(page.getByTestId('idea-text')).toHaveCount(0);
});

for (const [width, height] of [
  [360, 640],
  [390, 664],
  [390, 844],
  [1280, 800],
] as const) {
  test(`alles im Bild auf ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openToday(page);
    for (const text of [true, false]) {
      if (!text) await page.getByTestId('reel-text-toggle').click();
      for (const id of ['idea-previous', 'idea-next', 'phone-frame', 'open-idea']) {
        const rect = await box(page, id);
        expect(rect.x).toBeGreaterThanOrEqual(0);
        expect(rect.x + rect.width).toBeLessThanOrEqual(width);
      }
      // Die Hauptaktion liegt ohne Scrollen über der Navigation
      if (width < 600 && height >= 660) {
        const action = await box(page, 'open-idea');
        const nav = await page.getByRole('tab', { name: 'Heute' }).boundingBox();
        expect(action.y + action.height).toBeLessThanOrEqual(nav?.y ?? 0);
      }
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

test('Reel ohne eigenes Video: der Player füllt den Rahmen', async ({ page }) => {
  await openToday(page, { embedOnly: true });
  const player = page.getByTestId('idea-card-1').locator('iframe');
  await expect(player).toHaveAttribute('src', 'https://www.instagram.com/reel/C9abc123/embed/');
  // Eine Scrollleiste im Player (Windows) ließe unten einen weißen Streifen stehen
  await expect(player).toHaveAttribute('scrolling', 'no');
  const inner = await player.boundingBox();
  const screen = await box(page, 'idea-card-1');
  if (!inner) throw new Error('Player fehlt');
  expect(inner.x).toBeLessThanOrEqual(screen.x);
  expect(inner.y).toBeLessThan(screen.y);
  expect(inner.x + inner.width).toBeGreaterThanOrEqual(screen.x + screen.width);
  expect(inner.y + inner.height).toBeGreaterThanOrEqual(screen.y + screen.height);
});

test('Ohne Zustimmung lädt nichts von Instagram, erst nach dem Tipp', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (r) => r.url().includes('instagram.com') && requests.push(r.url()));
  await openToday(page, { embedOnly: true, consent: false });
  await expect(page.locator('iframe')).toHaveCount(0);

  await page.getByTestId('idea-card-1').click();
  const viewer = page.getByTestId('reel-viewer');
  await expect(viewer.getByTestId('reel-consent')).toBeVisible();
  expect(requests).toEqual([]);

  await viewer.getByTestId('reel-consent-load').click();
  await expect(viewer.locator('iframe')).toHaveAttribute('src', /C9abc123\/embed/);
  await page.getByTestId('reel-close').click();
  await expect(page.getByTestId('idea-card-1').locator('iframe')).toBeAttached();
});

test('Player der Plattform: Die Mitte spielt auf Heute ab, daneben bleiben Wischen und Antippen', async ({ page }) => {
  await openToday(page, { embedOnly: true });
  const hit = (dx: number, dy: number) =>
    page.getByTestId('idea-card-1').evaluate(
      (card, [fx, fy]) => {
        const r = card.getBoundingClientRect();
        return document.elementFromPoint(r.x + r.width * fx!, r.y + r.height * fy!)?.tagName;
      },
      [dx, dy],
    );
  await expect(page.getByTestId('idea-card-1').locator('iframe')).toBeAttached();
  expect(await hit(0.5, 0.5)).toBe('IFRAME');
  expect(await hit(0.1, 0.5)).toBe('DIV');
  expect(await hit(0.5, 0.85)).toBe('DIV');
  // Nur das Reel im Bild nimmt Klicks an
  await expect(page.getByTestId('idea-card-2').locator('iframe')).toHaveCSS('pointer-events', 'none');

  // Die Mitte ist oben per Trefferprobe geprüft: Ein echter Klick in den nachgestellten Player landet im CI-Browser
  // nicht verlässlich im fremden Rahmen. Am Rand muss er das Reel groß öffnen.
  const frame = await box(page, 'idea-card-1');
  await page.mouse.click(frame.x + 15, frame.y + frame.height / 2);
  await expect(page.getByTestId('reel-viewer')).toBeVisible();
});

test('YouTube gewählt: Nur das Reel im Rahmen lädt den Player, die Nachbarn zeigen ein Standbild', async ({ page }) => {
  await openToday(page, { youtube: true });
  const card = (n: number) => page.getByTestId(`idea-card-${n}`);
  await expect(card(1).locator('iframe')).toHaveAttribute(
    'src',
    /youtube-nocookie\.com\/embed\/abcDEF12340\?autoplay=1&mute=1/,
  );
  await expect(card(2).locator('iframe')).toHaveCount(0);
  await expect(card(2).getByTestId('idea-reel-still')).toBeAttached();

  await page.getByRole('button', { name: 'Nächste Idee' }).click();
  await expect(card(1).locator('iframe')).toHaveCount(0);
  await expect(card(2).locator('iframe')).toHaveAttribute('src', /abcDEF12341/);
});

test('Die Plattform für Beispiele lässt sich auf Heute wählen', async ({ page }) => {
  await openToday(page);
  await page.getByTestId('example-platform').click();
  const saved = page.waitForRequest((r) => r.method() === 'PATCH' && r.url().includes('/profiles'));
  await page.getByRole('radio', { name: 'YouTube' }).click();
  expect((await saved).postDataJSON()).toEqual({ example_platform: 'youtube' });
});
