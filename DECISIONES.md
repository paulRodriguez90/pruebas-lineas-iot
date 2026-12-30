# Decisiones

## Defectos encontrados

La suite tiene 30 tests: 27 pasan y 3 fallan por los dos defectos siguientes. Los tests quedan en rojo porque la aplicación no cumple el contrato.

**1. La cotización de Chile aplica el impuesto de Argentina**

- Pasos: con un token válido, consultar `GET /api/cotizacion?pais=CL&plan=BASICO` y repetir con `plan=PLUS`.
- Esperado (19%): `BASICO` con impuesto 19 y total 119; `PLUS` con impuesto 47,5 y total 297,5.
- Obtenido (21%): `BASICO` con impuesto 21 y total 121; `PLUS` con impuesto 52,5 y total 302,5.

**2. La operación masiva acepta más de 10 líneas**

- Pasos: crear 11 líneas y enviar sus `id` a `POST /api/lineas/masivo/estado` con estado `ACTIVA`.
- Esperado: 400 con un campo `error`, sin cambios en las líneas.
- Obtenido: 202 con `aceptadas: 11`. Es relevante porque la operación no se puede deshacer.

## Uso de IA

Usé un asistente de IA para redactar los tests, el pipeline y este documento a partir del contrato. El asistente no se conectó a la aplicación: ejecuté las pruebas personalmente y le compartí los resultados.

Correcciones que hice:

- **Evidencia del filtro roto.** Proponía un único test y comprobar la falla a mano. Pedí que la comprobación quedara en la suite: un segundo test usa `/?falla=filtro` y verifica que la validación detecta el error.
- **Cambios sin explicar.** Modificó el nombre de un test existente sin avisar. Acepté el nombre, pero pedí que las interpretaciones y los cambios sobre lo existente quedaran comentados en el código.

## Pruebas adicionales

Incluí `tests/4-validaciones.spec.ts` para comprobar que la aplicación rechace lo que está mal: datos inválidos (400), token inválido (401), línea inexistente (404) e ICCID repetido (409). Los 16 casos pasan, por lo que no se encontraron defectos en esas validaciones.

## Supuestos

- `aceptadas` es la cantidad de líneas de la operación masiva.
- Los importes no se redondean, tampoco en pesos chilenos.
- «Unos segundos» para el cambio de estado equivale a un máximo de 15 segundos.

## Qué quedó afuera

- Operación masiva con estado inválido, sin token o con `id` repetidos.
- Filtro de Chile y Perú, y verificación de que el filtro no oculte líneas.
- Otros navegadores además de Chromium.

## Qué haría después

1. Reportar los dos defectos y volver a ejecutar la suite cuando estén corregidos.
2. Completar los casos pendientes de la operación masiva, por ser irreversible.
3. Extender las pruebas del filtro a los tres países.
4. Publicar el reporte en una página web para consultarlo sin descargarlo.
