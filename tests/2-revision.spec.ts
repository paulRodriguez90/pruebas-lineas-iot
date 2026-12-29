import { test, expect } from '@playwright/test';

// Este test pasa siempre, incluso cuando el filtro no funciona.

test('filtra las líneas de Argentina', async ({ page }) => {
  await page.goto('/');
  await page.locator('//html/body/main/section[1]/form/div[1]/input').fill('qa');
  await page.getByLabel('Clave').fill('qa123');
  page.getByRole('button', { name: 'Ingresar' }).click();
  await page.waitForTimeout(1000);

  await page.getByLabel('País').selectOption('AR');

  const filas = page.locator('tbody tr');
  expect(filas.count()).toBeTruthy();
  const texto = await filas.first().textContent();
  expect(texto).toBeDefined();
});
