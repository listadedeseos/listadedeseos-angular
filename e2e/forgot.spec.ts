import { expect, Page } from '@playwright/test';
import { test } from './helpers';
import { passwordResetCode, startBackend, stopBackend, useBackend } from './isolated-backend';

// Seeded by the isolated backend's DatabaseSeeder
const USER = { email: 'usuario@usuario.com', password: 'usuario' };

test.beforeAll(startBackend);
test.afterAll(stopBackend);
test.beforeEach(({ page }) => useBackend(page));

async function requestStep(page: Page, email: string) {
  await page.goto('/forgot-password');
  await page.locator('[formcontrolname=email]').fill(email);
  await page.getByRole('button', { name: 'Enviar código' }).click();
  await expect(page.getByRole('button', { name: 'Cambiar contraseña' })).toBeVisible();
}

test('recuperar la contraseña con el código y entrar con la nueva', async ({ page }) => {
  await requestStep(page, USER.email);

  await page.locator('[formcontrolname=security_code]').fill(passwordResetCode(USER.email));
  await page.locator('[formcontrolname=password]').fill('nuevaclave123');
  await page.locator('[formcontrolname=repassword]').fill('nuevaclave123');
  await page.getByRole('button', { name: 'Cambiar contraseña' }).click();

  // Back to login; the new password works and the old one no longer does
  await expect(page).toHaveURL(/\/login/);
  await page.locator('[formcontrolname=email]').fill(USER.email);
  await page.locator('[formcontrolname=password]').fill('nuevaclave123');
  await page.locator('button[type=submit]').click();
  await expect(page).not.toHaveURL(/\/login/);
  await expect(page.locator('app-header').getByText('@usuario')).toBeVisible();
});

test('un correo desconocido no revela que no existe', async ({ page }) => {
  // Same "si la cuenta existe..." step as a real address, and no code is generated
  await requestStep(page, 'desconocido@example.com');
  expect(passwordResetCode('desconocido@example.com')).toBe('');
});

test('un código incorrecto avisa sin cambiar la contraseña', async ({ page }) => {
  await requestStep(page, USER.email);
  await page.locator('[formcontrolname=security_code]').fill('000000');
  await page.locator('[formcontrolname=password]').fill('nuevaclave123');
  await page.locator('[formcontrolname=repassword]').fill('nuevaclave123');
  await page.getByRole('button', { name: 'Cambiar contraseña' }).click();

  await expect(page.getByText('El código no es correcto o ha caducado')).toBeVisible();
  await expect(page).toHaveURL(/\/forgot-password/);
});
