import { test, expect, type APIResponse } from '@playwright/test';
import {
  crearLinea,
  generarIccid,
  iniciarSesion,
  type Encabezados,
  type Linea,
  type RespuestaError,
} from './apoyo/api';

// Pruebas adicionales: comprueban que la aplicación rechace los datos y las operaciones
// que el contrato no permite.

let headers: Encabezados;
let creadas: Linea['id'][];

test.beforeEach(async ({ request }) => {
  headers = await iniciarSesion(request);
  creadas = [];
});

test.afterEach(async ({ request }) => {
  for (const id of creadas) {
    await request.delete(`/api/lineas/${id}`, { headers });
  }
});

// Todo error debe informar el código esperado y un campo "error".
async function verificarError(resp: APIResponse, codigo: number): Promise<void> {
  expect(resp.status()).toBe(codigo);
  const cuerpo: RespuestaError = await resp.json();
  expect(cuerpo.error).toBeTruthy();
}

test.describe('alta con datos inválidos (400)', () => {
  const CASOS = [
    { caso: 'ICCID de 18 dígitos', cambio: { iccid: generarIccid().slice(0, 18) } },
    { caso: 'ICCID de 20 dígitos', cambio: { iccid: `${generarIccid()}0` } },
    { caso: 'ICCID que no empieza con 89', cambio: { iccid: `12${generarIccid().slice(2)}` } },
    { caso: 'ICCID con letras', cambio: { iccid: `${generarIccid().slice(0, 18)}A` } },
    { caso: 'país inexistente', cambio: { pais: 'XX' } },
    { caso: 'plan inexistente', cambio: { plan: 'OTRO' } },
  ];

  for (const { caso, cambio } of CASOS) {
    test(caso, async ({ request }) => {
      const valida = { iccid: generarIccid(), pais: 'AR', plan: 'BASICO' };
      const resp = await request.post('/api/lineas', { headers, data: { ...valida, ...cambio } });
      // Si la aplicación la acepta por error, se registra para borrarla al final.
      if (resp.status() === 201) creadas.push((await resp.json()).id);
      await verificarError(resp, 400);
    });
  }
});

test('rechaza un ICCID repetido (409)', async ({ request }) => {
  const linea = await crearLinea(request, headers);
  creadas.push(linea.id);
  const resp = await request.post('/api/lineas', {
    headers,
    data: { iccid: linea.iccid, pais: 'AR', plan: 'BASICO' },
  });
  if (resp.status() === 201) creadas.push((await resp.json()).id);
  await verificarError(resp, 409);
});

test('rechaza un estado no permitido (400)', async ({ request }) => {
  const { id } = await crearLinea(request, headers);
  creadas.push(id);
  // Solo se puede pedir ACTIVA o SUSPENDIDA.
  const resp = await request.patch(`/api/lineas/${id}/estado`, {
    headers,
    data: { estado: 'INACTIVA' },
  });
  await verificarError(resp, 400);
});

test('rechaza la cotización de un país inexistente (400)', async ({ request }) => {
  const resp = await request.get('/api/cotizacion', {
    headers,
    params: { pais: 'XX', plan: 'BASICO' },
  });
  await verificarError(resp, 400);
});

test.describe('token inválido (401)', () => {
  const OPERACIONES = [
    { method: 'GET', ruta: '/api/lineas/:id' },
    { method: 'PATCH', ruta: '/api/lineas/:id/estado', data: { estado: 'ACTIVA' } },
    { method: 'DELETE', ruta: '/api/lineas/:id' },
    { method: 'GET', ruta: '/api/cotizacion?pais=AR&plan=BASICO' },
  ];

  for (const { method, ruta, data } of OPERACIONES) {
    test(`${method} ${ruta}`, async ({ request }) => {
      // Se usa una línea existente para que el único dato inválido sea el token.
      const { id } = await crearLinea(request, headers);
      creadas.push(id);
      const resp = await request.fetch(ruta.replace(':id', String(id)), {
        method,
        data,
        headers: { Authorization: 'Bearer token-invalido' },
      });
      await verificarError(resp, 401);
    });
  }
});

test.describe('línea inexistente (404)', () => {
  const OPERACIONES = [
    { method: 'GET', sufijo: '' },
    { method: 'PATCH', sufijo: '/estado', data: { estado: 'ACTIVA' } },
    { method: 'DELETE', sufijo: '' },
  ];

  for (const { method, sufijo, data } of OPERACIONES) {
    test(`${method} /api/lineas/:id${sufijo}`, async ({ request }) => {
      // Se crea y se borra una línea para contar con un id inexistente de formato válido.
      const { id } = await crearLinea(request, headers);
      const respBaja = await request.delete(`/api/lineas/${id}`, { headers });
      expect(respBaja.status()).toBe(204);

      const resp = await request.fetch(`/api/lineas/${id}${sufijo}`, { method, headers, data });
      await verificarError(resp, 404);
    });
  }
});
