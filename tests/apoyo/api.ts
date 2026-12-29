import { expect, type APIRequestContext } from '@playwright/test';

export type Pais = 'AR' | 'CL' | 'PE';
export type Plan = 'BASICO' | 'PLUS';
export type Estado = 'INACTIVA' | 'EN_PROCESO' | 'ACTIVA' | 'SUSPENDIDA';
export type Encabezados = Record<string, string>;

export interface Sesion {
  token: string;
}

export interface Linea {
  // El contrato no define el tipo de id: se admiten ambos.
  id: string | number;
  iccid: string;
  pais: Pais;
  plan: Plan;
  estado: Estado;
}

export interface Cotizacion {
  moneda: string;
  neto: number;
  impuesto: number;
  total: number;
}

export interface RespuestaMasiva {
  // El contrato no define el tipo de aceptadas: se asume la cantidad de líneas.
  aceptadas: number;
}

export interface RespuestaError {
  error: string;
}

// El ICCID no se puede repetir: prefijo 89 + 17 dígitos aleatorios (19 en total).
export function generarIccid(): string {
  const digitos = Array.from({ length: 17 }, () => Math.floor(Math.random() * 10));
  return `89${digitos.join('')}`;
}

export async function iniciarSesion(request: APIRequestContext): Promise<Encabezados> {
  const resp = await request.post('/api/sesion', { data: { usuario: 'qa', clave: 'qa123' } });
  expect(resp.status()).toBe(200);
  const { token }: Sesion = await resp.json();
  return { Authorization: `Bearer ${token}` };
}

export async function crearLinea(request: APIRequestContext, headers: Encabezados): Promise<Linea> {
  const resp = await request.post('/api/lineas', {
    headers,
    data: { iccid: generarIccid(), pais: 'AR', plan: 'BASICO' },
  });
  expect(resp.status()).toBe(201);
  return resp.json();
}

export async function consultarEstado(
  request: APIRequestContext,
  headers: Encabezados,
  id: Linea['id'],
): Promise<Estado> {
  const resp = await request.get(`/api/lineas/${id}`, { headers });
  expect(resp.status()).toBe(200);
  const linea: Linea = await resp.json();
  return linea.estado;
}
