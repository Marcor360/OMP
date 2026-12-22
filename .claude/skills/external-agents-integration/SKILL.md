---
name: external-agents-integration
description: Uso seguro de herramientas externas en el flujo de desarrollo de OMP — FreeLLMAPI (routing/fallback a APIs gratuitas de LLM para pruebas y scripts auxiliares), PonyTail / Cloud Man (automatización y utilidades en la nube) y Agent Reach (acceso del agente a recursos externos). Úsala cuando el usuario mencione estas herramientas, quiera llamar un LLM externo desde un script, configurar un MCP o automatizar tareas en la nube.
---

# External agents integration (OMP)

## Estado detectado (2026-12-21)
Ninguna de estas herramientas está instalada ni configurada: no hay referencias en el repo, ni binarios en el PATH, ni variables en `.env`/`.env.example`, ni `.mcp.json`. **No inventes comandos, flags, endpoints ni nombres de variables**: lee primero la documentación oficial de cada herramienta, o pídela al usuario, y verifica la instalación (`command -v <cli>`, `npm ls -g`, `pip show`).

## Reglas estrictas
1. **Credenciales**: solo en `.env` local (gitignored) o en el gestor de secretos; nunca en código, nunca con prefijo `EXPO_PUBLIC_` (iría al bundle de la app), nunca en logs ni en la respuesta.
2. **Aprobación explícita** antes de: instalar la herramienta, ejecutar scripts descargados, añadir un servidor a `.mcp.json`, o enviar cualquier dato a un servicio externo.
3. **Privacidad**: OMP maneja datos personales de congregaciones. Nunca envíes a LLMs gratuitos/terceros datos reales (nombres, emails, informes, exports de Firestore). Solo datos sintéticos o código sin secretos.
4. **Fuera de la app**: estas herramientas son solo para desarrollo (scripts en `scripts/` o fuera del repo). No se importan en `app/`, `src/` ni `functions/` sin una decisión de arquitectura aprobada.
5. Lee el código de cualquier script externo antes de ejecutarlo.

## FreeLLMAPI
- Rol: routing/fallback a APIs de LLM gratuitas para scripts auxiliares y pruebas (p. ej. generar datos sintéticos, resumir logs **sin datos personales**).
- Configuración pendiente: el usuario debe aportar la URL base y el nombre exacto de la variable según la documentación de FreeLLMAPI. Sugerencia de nombres locales (no `EXPO_PUBLIC_`): `FREELLMAPI_BASE_URL`, `FREELLMAPI_API_KEY` en `.env`; agregar solo las claves vacías a `.env.example` cuando se apruebe.
- Los scripts deben leer la clave de `process.env`, fallar con mensaje claro si falta y no imprimirla.

## PonyTail / Cloud Man
- Rol previsto: automatización, despliegue o utilidades en la nube del flujo de desarrollo.
- No detectados. Lugar en el flujo: **después** de `npm run validate`, nunca en lugar de `scripts/firebase-deploy-retry.js` / `deploy:*` ni de EAS sin aprobación. Cualquier despliegue requiere confirmación explícita del usuario.
- Pendiente: documentación oficial, método de instalación y credenciales que requiera.

## Agent Reach
- Rol previsto: ampliar el alcance del agente a recursos externos/documentación.
- No detectado; **no se creó `.mcp.json`**. Si expone un servidor MCP, se añadirá a `.mcp.json` en la raíz solo con aprobación y con los secretos referenciados como variables de entorno (`${VAR}`), nunca literales.
- Alternativas ya disponibles en Claude Code: búsqueda/lectura web integrada y plugins oficiales (`/plugin`).

## Checklist antes de conectar una herramienta
- [ ] Documentación oficial leída y enlazada aquí.
- [ ] Instalada y versión verificada.
- [ ] Variables definidas en `.env` (y vacías en `.env.example`).
- [ ] Ningún dato real de congregación sale del entorno.
- [ ] Usuario aprobó explícitamente.
