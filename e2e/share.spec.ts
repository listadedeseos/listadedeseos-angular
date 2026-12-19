import { expect, Page } from '@playwright/test';
import { test } from './helpers';
import { ISOLATED_API, startBackend, stopBackend, useBackend } from './isolated-backend';

const ADMIN = { email: 'admin@admin.com', password: 'admin' };

test.beforeAll(startBackend);
test.afterAll(stopBackend);
test.beforeEach(({ page }) => useBackend(page));

async function login(page: Page, user: { email: string; password: string }) {
  await page.goto('/login');
  await page.locator('[formcontrolname=email]').fill(user.email);
  await page.locator('[formcontrolname=password]').fill(user.password);
  await page.locator('button[type=submit]').click();
  await expect(page).not.toHaveURL(/\/login/);
}

test('el botón Compartir abre el panel con el enlace y el QR', async ({ page }) => {
  await login(page, ADMIN);
  await page.goto('/list');

  await page.getByRole('button', { name: 'Compartir lista' }).first().click();

  const modal = page.locator('sau-modal');
  await expect(modal.getByText('Comparte tu lista')).toBeVisible();
  await expect(modal.getByText(/listadedeseos\.es\//)).toBeVisible();
  await expect(modal.locator('canvas')).toBeVisible();
  await expect(modal.getByRole('button', { name: 'Copiar enlace' })).toBeVisible();
});

test('una lista vacía muestra la guía de 3 pasos a su dueño', async ({ page }) => {
  await login(page, ADMIN);

  // A brand-new empty list, created straight against the throwaway backend (not rate-limited)
  const token = (await (await page.request.post(`${ISOLATED_API}/login`, { data: ADMIN })).json()).token;
  const name = `vacia${Date.now()}`;
  const created = await page.request.post(`${ISOLATED_API}/wishlist`, {
    headers: { Authorization: `Bearer ${token}` },
    data: { name },
  });
  const uuid = (await created.json()).wishList.uuid;

  await page.goto(`/list/${uuid}`);

  await expect(page.getByText('Empieza tu lista en 3 pasos')).toBeVisible();
  await expect(page.getByText('Comparte el enlace')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Añadir mi primer producto' })).toBeVisible();
});
