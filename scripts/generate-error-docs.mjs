#!/usr/bin/env node
// Genera docs/errores.md desde el catálogo. Con --check solo verifica que esté al día.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { ERROR_CATALOG } from '../src/utils/errors/error-catalog.ts';

const OUTPUT = fileURLToPath(new URL('../docs/errores.md', import.meta.url));

const AREAS = {
  AUT: 'Inicio de sesión',
  SES: 'Sesión y cuenta',
  PER: 'Permisos',
  USR: 'Usuarios',
  REU: 'Reuniones',
  ASG: 'Asignaciones',
  PLA: 'Listas de acomodadores y micrófonos, y limpieza',
  DIS: 'Salidas a discursar',
  LIM: 'Grupos de limpieza',
  EVE: 'Eventos y grupos de servicio',
  TER: 'Territorios y grupos de predicación',
  INF: 'Informes de predicación',
  ORG: 'Organigrama',
  PAG: 'Pagos',
  NOT: 'Notificaciones',
  DAT: 'Datos enviados por la app',
  SIS: 'Sistema y conexión',
  APP: 'Arranque de la app',
};

const INTRO = `<!-- Archivo generado por scripts/generate-error-docs.mjs. No lo edites a mano. -->

# Errores de OMP: causas y soluciones

Cada error muestra qué pasó, qué hacer y un código, por ejemplo:

> Otra persona cambió esta reunión mientras la editabas. Vuelve a abrirla para ver la versión actual y aplica tus cambios. (Código REU-002)

Busca aquí el código que reporte el usuario. El texto sale en español o en inglés según el idioma elegido en la app; los demás idiomas usan inglés. Los valores entre llaves, como \`{name}\`, se sustituyen por el dato real.

## Cómo identificar un error reportado

1. Pide el código, la hora aproximada y qué estaba haciendo la persona.
2. Busca el código en este documento y aplica la solución.
3. Si es \`SIS-004\`, revisa los registros de Cloud Functions a esa hora.
4. Si es \`SIS-001\`, reproduce los pasos en desarrollo y revisa la consola.

## Cómo agregar un error nuevo

1. Agrega el mensaje a una entrada existente de \`src/utils/errors/error-catalog.ts\`, o crea un código nuevo al final de su área. No reutilices ni renumeres códigos.
2. Ejecuta \`npm run docs:errors\`.
3. Las pruebas fallan si un mensaje de la app o de Cloud Functions no está en el catálogo, o si este documento no está al día.
`;

const cell = (text) => text.replace(/\|/g, '\\|');
const byArea = Object.groupBy(Object.entries(ERROR_CATALOG), ([code]) => code.split('-')[0]);

const renderArea = ([area, errors]) => {
  if (!AREAS[area]) throw new Error(`Falta el nombre del área ${area}.`);
  const rows = errors.map(([code, { es, why }]) => `| \`${code}\` | ${[es.cause, why, es.fix].map(cell).join(' | ')} |`);
  return [`## ${AREAS[area]} (${area})`, '', '| Código | Qué pasó | Por qué se puede deber | Solución |', '| --- | --- | --- | --- |', ...rows, ''].join('\n');
};

const content = [INTRO, ...Object.entries(byArea).map(renderArea)].join('\n');

if (process.argv.includes('--check')) {
  // En Windows, con core.autocrlf, Git descarga el archivo con CRLF aunque el repo lo guarde con LF.
  if (readFileSync(OUTPUT, 'utf8').replace(/\r\n/g, '\n') !== content) {
    console.error('docs/errores.md no está al día. Ejecuta: npm run docs:errors');
    process.exit(1);
  }
} else {
  writeFileSync(OUTPUT, content);
}
