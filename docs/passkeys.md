# Entrar con huella

| | Web (computadora) | Android e iOS |
| --- | --- | --- |
| Qué hace | Abre una sesión nueva sin contraseña | Desbloquea la sesión que ya estaba abierta |
| Tecnología | WebAuthn (Windows Hello, Touch ID) | `expo-local-authentication` |
| Inactividad | La sesión se cierra a los 15 minutos; se vuelve a entrar con la huella | La sesión no se cierra; se bloquea tras 30 segundos en segundo plano |
| Dónde se activa | Configuración → Entrar con huella | Siempre activo |

El dato biométrico nunca sale del equipo. El servidor solo guarda una clave pública.

## Qué ve cada equipo

| Situación | Pantalla «Entrar con huella» |
| --- | --- |
| Sin huella, rostro ni PIN configurado | «No cuentas con esta funcionalidad» |
| Compatible, pero las Functions no están publicadas o no hay conexión | «No está disponible por ahora», con reintento |
| Compatible y con servicio | Formulario para activarla |

El navegador solo informa si el equipo puede verificar a la persona; no distingue huella, rostro o PIN.
Con las Functions de producción solo se activa desde `https://app.ompsuite.com`; `http://localhost:8081`
funciona únicamente con los emuladores.

## Seguridad

- Solo Cloud Functions lee y escribe `users/{uid}/passkeys` y `webauthnChallenges`.
- Activar la huella exige haber confirmado la contraseña en los últimos 5 minutos.
- Cada solicitud sirve una vez y vence a los 5 minutos.
- El servidor comprueba el origen `https://app.ompsuite.com`, la firma y que la cuenta esté activa.
- Si un administrador cambia la contraseña, se borran todas las huellas del usuario.

Las huellas quedan ligadas al dominio `app.ompsuite.com`. Si cambia, cada usuario debe activarla de nuevo.

## Primer despliegue

Requiere la autorización habitual de [las puertas de salida](release-gates.md).

1. Dar permiso a la cuenta de servicio de las Functions para firmar el acceso. Sin él, la huella se
   activa bien pero al entrar aparece un error interno:

   ```bash
   SA=$(gcloud functions describe updateUserPasswordByAdmin --region us-central1 \
     --project ormeprassig-public --format='value(serviceConfig.serviceAccountEmail)')
   gcloud services enable iamcredentials.googleapis.com --project ormeprassig-public
   gcloud iam service-accounts add-iam-policy-binding "$SA" --project ormeprassig-public \
     --member="serviceAccount:$SA" --role=roles/iam.serviceAccountTokenCreator
   ```

2. Desplegar Functions.
3. Desplegar los índices: incluyen el borrado automático (TTL) de las solicitudes vencidas.
4. Publicar la web y, después, la app móvil.
