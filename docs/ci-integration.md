# Puerta de calidad para integración y navegador

El workflow `Integration and browser QA` ejecuta las suites de Functions con Firestore emulado, incluidas las pruebas que requieren `FIRESTORE_EMULATOR_HOST`, y los recorridos de Playwright con Auth, Firestore y Functions. Es complementario a CI: no reemplaza sus pruebas unitarias, reglas, índices, lint, build ni Expo Doctor.

- Node 24, Java 21, Chromium y ambos lockfiles.
- Proyecto sintético `demo-omp` explícito. No usar secretos, credenciales, cuentas o datos de producción. No se ejecuta ningún despliegue.
- Se comprueba que las reglas generadas coincidan y que los índices requeridos estén declarados.
- Una falla de integración impide aprobar este job; no ocultar suites fallidas ni marcar pruebas como omitidas para alcanzar verde.
- Las trazas y registros no se publican como artefactos automáticamente. Revisarlos localmente para excluir datos privados si se necesitan compartir.

Para reproducir localmente, seguir [testing.md](testing.md). Una vez validado el nuevo workflow, agregar ambos checks (CI e Integration and browser QA) como requeridos en la protección de main con aprobación del propietario. No se han modificado reglas de rama ni entornos remotos.

La simulación no sustituye staging, builds nativas ni pruebas físicas de push y App Check.
