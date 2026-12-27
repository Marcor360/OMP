# Entrar con huella

La huella existe solo en la app de Android e iOS: desbloquea con `expo-local-authentication` la sesión que
ya estaba abierta y se vuelve a pedir tras 30 segundos en segundo plano. El dato biométrico nunca sale del
teléfono y no interviene ningún servidor.

La web, también desde el navegador del teléfono, entra solo con contraseña y no muestra opciones biométricas
(decisión del 24 de diciembre de 2026).

## Functions sin uso

Las Functions de WebAuthn (`functions/src/users/passkeys.ts`) siguen publicadas, pero ninguna pantalla las
llama. No se debe dar a su cuenta de servicio el rol `iam.serviceAccountTokenCreator`: sin él no pueden abrir
sesiones. Si se vuelve a ofrecer la huella en la web, el cliente y la guía de despliegue están en el PR 68
y el PR 101. Si se descarta, conviene retirarlas en la próxima publicación de Functions.

## Seguridad

- Solo Cloud Functions lee y escribe `users/{uid}/passkeys` y `webauthnChallenges`.
- Activar la huella exige haber confirmado la contraseña en los últimos 5 minutos.
- Cada solicitud sirve una vez y vence a los 5 minutos.
- El servidor comprueba el origen `https://app.ompsuite.com`, la firma y que la cuenta esté activa.
- Si un administrador cambia la contraseña, se borran todas las huellas del usuario.

Las huellas quedan ligadas al dominio `app.ompsuite.com`. Si cambia, cada usuario debe activarla de nuevo.
