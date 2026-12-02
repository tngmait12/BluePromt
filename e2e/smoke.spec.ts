import { expect, test } from '@playwright/test';

test.describe('PromptForge Foundation Smoke Tests', () => {
  test('landing page and health endpoint respond cleanly without horizontal overflow', async ({
    page,
    request,
  }) => {
    const healthRes = await request.get('/api/health');
    expect(healthRes.status()).toBe(200);
    const healthJson = await healthRes.json();
    expect(healthJson).toMatchObject({
      ok: true,
      service: 'promptforge',
      status: 'healthy',
    });

    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(hasHorizontalOverflow).toBe(false);
  });

  test('auth page renders email and Google sign-in controls', async ({ page }) => {
    await page.goto('/auth');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('PromptForge');
    await expect(page.getByLabel('Email')).toBeVisible();
    await expect(page.getByLabel('Mật khẩu')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Tiếp tục với Google' })).toBeVisible();
  });
});
