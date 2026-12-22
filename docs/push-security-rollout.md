# Seguridad de push en Expo

Con *Enhanced Push Security*, Expo rechaza con `UNAUTHORIZED` todo envío que no lleve un token de
acceso válido. Sin ella, quien obtenga un token push de un dispositivo puede enviarle avisos en nombre
de OMP. El código ya sabe autenticarse, pero está **apagado** hasta completar estos pasos.

Las apps instaladas no cambian: solo Cloud Functions envía push. No requiere una versión nueva.

## Activación (en este orden)

1. **Crear el token en Expo.** En <https://expo.dev/settings/access-tokens>, crear un token exclusivo
   para este uso, limitado a la cuenta dueña de `omp`. Si la cuenta es una organización, conviene un
   usuario robot con el rol mínimo que pueda enviar push. No activar todavía la seguridad.
2. **Guardarlo en Secret Manager.** El comando lo pide sin mostrarlo:

   ```bash
   ./node_modules/.bin/firebase functions:secrets:set EXPO_ACCESS_TOKEN --project ormeprassig-public
   ```

3. **Encender la bandera.** Añadir a `functions/.env.ormeprassig-public` (ignorado por Git). El token
   no va en este archivo:

   ```dotenv
   EXPO_PUSH_AUTH_ENABLED=true
   ```

4. **Desplegar solo las tres funciones que hablan con Expo**, con autorización previa:

   ```bash
   OMP_ALLOW_PRODUCTION_DEPLOY=1 node scripts/firebase-deploy-retry.js --project ormeprassig-public \
     --only functions:sendExpoPushOnNotificationCreated,functions:processPendingExpoPushDispatches,functions:processPendingExpoPushReceipts
   ```

5. **Probar un aviso real** a un dispositivo propio. Debe llegar, y los registros no deben mostrar
   `EXPO_ACCESS_TOKEN is empty` ni `expo_unauthorized`.
6. **Activar Enhanced Push Security** en la misma página de Expo y repetir la prueba.

> Todo despliegue posterior debe hacerse desde un equipo que conserve
> `functions/.env.ormeprassig-public`. Sin la bandera, las funciones vuelven a enviar sin token y Expo
> las rechazará.

## Si algo falla

| Síntoma | Causa probable | Solución |
| --- | --- | --- |
| El despliegue indica que `EXPO_ACCESS_TOKEN` no existe | Bandera encendida antes de crear el secreto | Paso 2, o quitar la bandera |
| `EXPO_ACCESS_TOKEN is empty` | El secreto quedó vacío | Repetir los pasos 2 y 4 |
| `expo_unauthorized` | Token revocado, de otra cuenta, o despliegue sin la bandera | Corregir y repetir los pasos 2 a 4 |

**Reversión inmediata:** desactivar Enhanced Push Security en Expo. No requiere despliegue.

Un rechazo `expo_unauthorized` no descarta el aviso: se reintenta con espera creciente hasta 8 intentos
(unas dos horas). Después queda `exhausted`; el aviso sigue visible dentro de la app.

## Rotación

Crear el token nuevo, repetir los pasos 2, 4 y 5, y solo entonces revocar el anterior. Cambiar el secreto
sin desplegar no basta: cada función conserva la versión con la que se desplegó.

Fuentes: [envío y seguridad push](https://docs.expo.dev/push-notifications/sending-notifications),
[tokens de acceso](https://docs.expo.dev/accounts/programmatic-access.md).
