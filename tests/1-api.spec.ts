import { test, expect } from '@playwright/test';
import { generarIccid, type Linea, type RespuestaError, type Sesion } from './apoyo/api';

// El nombre original era "alta y activación de una línea". Se amplió porque el test
// también cubre la baja y la verificación posterior (404).
test('ciclo de vida de una línea: alta, activación y baja', async ({ request }) => {
  // Sesión
  const respSesion = await request.post('/api/sesion', {
    data: { usuario: 'qa', clave: 'qa123' },
  });
  expect(respSesion.status()).toBe(200);
  const { token }: Sesion = await respSesion.json();
  expect(token).toBeTruthy();
  const headers = { Authorization: `Bearer ${token}` };

  // Alta
  const datos = { iccid: generarIccid(), pais: 'AR', plan: 'BASICO' };
  const respAlta = await request.post('/api/lineas', { headers, data: datos });
  expect(respAlta.status()).toBe(201);
  const linea: Linea = await respAlta.json();
  expect(linea).toMatchObject({ ...datos, estado: 'INACTIVA' });
  const url = `/api/lineas/${linea.id}`;

  // Activación: el cambio es asíncrono, se consulta hasta que finaliza.
  // El contrato indica "unos segundos"; se toma un máximo de 15 s.
  const respCambio = await request.patch(`${url}/estado`, {
    headers,
    data: { estado: 'ACTIVA' },
  });
  expect(respCambio.status()).toBe(202);

  await expect
    .poll(
      async () => {
        const resp = await request.get(url, { headers });
        expect(resp.status()).toBe(200);
        const actual: Linea = await resp.json();
        return actual.estado;
      },
      { message: 'La línea debe quedar ACTIVA', timeout: 15_000 },
    )
    .toBe('ACTIVA');

  // Baja
  const respBaja = await request.delete(url, { headers });
  expect(respBaja.status()).toBe(204);

  // Verificación: la línea ya no existe
  const respFinal = await request.get(url, { headers });
  expect(respFinal.status()).toBe(404);
  const cuerpo: RespuestaError = await respFinal.json();
  expect(cuerpo.error).toBeTruthy();
});
