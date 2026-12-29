import { test, expect } from '@playwright/test';
import {
  consultarEstado,
  crearLinea,
  iniciarSesion,
  type Cotizacion,
  type Encabezados,
  type Linea,
  type RespuestaError,
  type RespuestaMasiva,
} from './apoyo/api';

const PAISES = [
  { pais: 'AR', moneda: 'ARS', porcentaje: 21 },
  { pais: 'CL', moneda: 'CLP', porcentaje: 19 },
  { pais: 'PE', moneda: 'PEN', porcentaje: 18 },
];

const PLANES = [
  { plan: 'BASICO', neto: 100 },
  { plan: 'PLUS', neto: 250 },
];

let headers: Encabezados;

test.beforeEach(async ({ request }) => {
  headers = await iniciarSesion(request);
});

test.describe('cotización', () => {
  for (const { pais, moneda, porcentaje } of PAISES) {
    for (const { plan, neto } of PLANES) {
      test(`${pais} - ${plan}`, async ({ request }) => {
        const resp = await request.get('/api/cotizacion', { headers, params: { pais, plan } });
        expect(resp.status()).toBe(200);
        const cotizacion: Cotizacion = await resp.json();

        // El contrato no define redondeo: se esperan los importes exactos, también en CLP.
        const impuesto = (neto * porcentaje) / 100;
        expect(cotizacion.moneda).toBe(moneda);
        expect(cotizacion.neto).toBeCloseTo(neto, 2);
        expect(cotizacion.impuesto).toBeCloseTo(impuesto, 2);
        expect(cotizacion.total).toBeCloseTo(neto + impuesto, 2);
      });
    }
  }
});

test.describe('operación masiva', () => {
  // La operación no se puede deshacer: solo se usan líneas creadas por el propio test.
  let lineas: Linea[];

  test.beforeEach(() => {
    lineas = [];
  });

  test.afterEach(async ({ request }) => {
    for (const { id } of lineas) {
      await request.delete(`/api/lineas/${id}`, { headers });
    }
  });

  // Valores límite permitidos: 1 y 10.
  for (const cantidad of [1, 10]) {
    test(`activa ${cantidad} línea(s)`, async ({ request }) => {
      for (let i = 0; i < cantidad; i++) {
        lineas.push(await crearLinea(request, headers));
      }
      const ids = lineas.map((linea) => linea.id);

      const resp = await request.post('/api/lineas/masivo/estado', {
        headers,
        data: { ids, estado: 'ACTIVA' },
      });
      expect(resp.status()).toBe(202);
      const cuerpo: RespuestaMasiva = await resp.json();
      expect(cuerpo.aceptadas).toBe(cantidad);

      for (const id of ids) {
        await expect
          .poll(() => consultarEstado(request, headers, id), {
            message: `La línea ${id} debe quedar ACTIVA`,
            timeout: 15_000,
          })
          .toBe('ACTIVA');
      }
    });
  }

  // Valores límite rechazados: 0 y 11.
  for (const cantidad of [0, 11]) {
    test(`rechaza ${cantidad} líneas`, async ({ request }) => {
      for (let i = 0; i < cantidad; i++) {
        lineas.push(await crearLinea(request, headers));
      }
      const ids = lineas.map((linea) => linea.id);

      const resp = await request.post('/api/lineas/masivo/estado', {
        headers,
        data: { ids, estado: 'ACTIVA' },
      });
      expect(resp.status()).toBe(400);
      const cuerpo: RespuestaError = await resp.json();
      expect(cuerpo.error).toBeTruthy();

      for (const id of ids) {
        expect(await consultarEstado(request, headers, id)).toBe('INACTIVA');
      }
    });
  }

  test('no cambia ninguna línea si una no existe', async ({ request }) => {
    lineas.push(await crearLinea(request, headers));
    const [existente] = lineas;

    // Se crea y se borra una línea para contar con un id inexistente de formato válido.
    const borrada = await crearLinea(request, headers);
    const respBaja = await request.delete(`/api/lineas/${borrada.id}`, { headers });
    expect(respBaja.status()).toBe(204);

    // La inexistente va al final: permite detectar si la anterior se procesó igual.
    const resp = await request.post('/api/lineas/masivo/estado', {
      headers,
      data: { ids: [existente.id, borrada.id], estado: 'ACTIVA' },
    });
    expect(resp.status()).toBe(404);
    const cuerpo: RespuestaError = await resp.json();
    expect(cuerpo.error).toBeTruthy();

    // Si se hubiera procesado, el estado ya sería EN_PROCESO.
    expect(await consultarEstado(request, headers, existente.id)).toBe('INACTIVA');
  });
});
