import { test, expect, type Page } from '@playwright/test';

// Columna "País" de todas las filas.
const COLUMNA_PAIS = 'tbody tr td:nth-child(2)';

async function ingresar(page: Page): Promise<void> {
  // Se reemplazó el XPath absoluto por la etiqueta visible, que no depende de la estructura.
  await page.getByLabel('Usuario').fill('qa');
  await page.getByLabel('Clave').fill('qa123');
  await page.getByRole('button', { name: 'Ingresar' }).click();

  // Condición previa: hay líneas de otro país para filtrar.
  // Reemplaza la espera fija: continúa apenas se carga la tabla.
  await expect(page.locator(COLUMNA_PAIS).filter({ hasText: 'CL' })).not.toHaveCount(0);
}

// Se comparan los países distintos de toda la tabla, no solo la primera fila.
// Falla si queda otro país o si la tabla está vacía. 
async function verificarSoloArgentina(page: Page): Promise<void> {
  await expect
    .poll(async () => [...new Set(await page.locator(COLUMNA_PAIS).allTextContents())], {
      message: 'Solo deben verse líneas de Argentina',
    })
    .toEqual(['AR']);
}

// El test original pasaba siempre: no comprobaba que las líneas fueran de Argentina.
test('filtra las líneas de Argentina', async ({ page }) => {
  await page.goto('/');
  await ingresar(page);
  await page.getByLabel('País').selectOption('AR');
  await verificarSoloArgentina(page);
});

// Evidencia de que la verificación anterior detecta un filtro roto. La falla es provocada
// con ?falla=filtro: este test pasa solo si la verificación falla con su propio mensaje.
test('la verificación detecta un filtro por país roto', async ({ page }) => {
  await page.goto('/?falla=filtro');
  await ingresar(page);
  await page.getByLabel('País').selectOption('AR');
  await expect(verificarSoloArgentina(page)).rejects.toThrow(
    'Solo deben verse líneas de Argentina',
  );
});
