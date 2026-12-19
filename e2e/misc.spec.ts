import { expect, Page } from '@playwright/test';
import { API, test } from './helpers';
import { startBackend, stopBackend, useBackend } from './isolated-backend';

const USER = { email: 'usuario@usuario.com', password: 'usuario' };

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

test('un doble clic en contacto solo envía un mensaje', async ({ page }) => {
  let posts = 0;
  // Count on the app's own :8000 URL and fall through to useBackend, which reroutes it to :8123
  await page.route(`${API}/contact`, (route) => {
    if (route.request().method() === 'POST') posts++;
    return route.fallback();
  });

  await page.goto('/contact');
  await page.locator('[formcontrolname=name]').fill('Ana Ruiz');
  await page.locator('[formcontrolname=email]').fill('ana@example.com');
  await page.locator('[formcontrolname=title]').fill('Doble clic');
  await page.locator('[formcontrolname=body]').fill('Hola, esto es una prueba.');
  await page.getByRole('button', { name: 'Enviar mensaje' }).dblclick();

  await expect(page.getByText('Mensaje enviado').first()).toBeVisible();
  expect(posts).toBe(1);
});

test('un usuario normal que abre una página de admin no pierde la sesión', async ({ page }) => {
  await login(page, USER);

  // The admin API now answers 403 (not 401), so the ErrorInterceptor must not clear the session
  await page.goto('/user');
  await page.waitForTimeout(1500);

  expect(await page.evaluate(() => localStorage.getItem('currentUser'))).not.toBeNull();
  await expect(page).not.toHaveURL(/\/login/);
});
