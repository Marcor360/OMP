// P0-1: borra los tokens push heredados del documento /users/{uid}.
//
// Ese documento lo leen admins y supervisores de la congregacion, y un token
// de Expo permite enviar notificaciones al dispositivo. Los envios ya solo
// usan /users/{uid}/pushTokens (lectura del propio usuario), asi que borrar
// estos campos no corta ninguna notificacion. bindPushInstallation los borra
// al registrar un dispositivo; este script limpia a quien no abra la app.
//
// La lista de campos es la misma que LEGACY_PUSH_TOKEN_FIELDS en
// functions/src/modules/notifications/legacy-push-fields.ts.
//
// Idempotente. Dry-run por defecto; requiere --apply. No imprime tokens.
//
// Uso (Google Cloud Shell, despues de desplegar reglas y Functions):
//   node 2026-12-21-remove-legacy-push-tokens.js
//   node 2026-12-21-remove-legacy-push-tokens.js --apply
const { initializeApp, applicationDefault } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');

const PAGE_SIZE = 300;
const LEGACY_PUSH_TOKEN_FIELDS = [
  'notificationTokens',
  'expoPushTokens',
  'pushTokens',
  'expoPushToken',
  'pushToken',
  'notificationToken',
];

const main = async () => {
  const apply = process.argv.slice(2).includes('--apply');
  initializeApp({ credential: applicationDefault() });
  const firestore = getFirestore();

  if (!apply) console.log('DRY RUN. Re-run con --apply para escribir.');

  const report = { processed: 0, cleaned: 0, clean: 0, failed: 0 };
  let cursor = null;

  while (true) {
    let query = firestore.collection('users').orderBy('__name__').limit(PAGE_SIZE);
    if (cursor) query = query.startAfter(cursor);

    const snap = await query.get();
    if (snap.empty) break;

    for (const doc of snap.docs) {
      report.processed += 1;
      const data = doc.data() || {};
      const present = LEGACY_PUSH_TOKEN_FIELDS.filter((field) => field in data);

      if (present.length === 0) {
        report.clean += 1;
        continue;
      }

      console.log(`[legacy-push-tokens] ${doc.ref.path}: ${present.join(', ')}`);

      if (!apply) {
        report.cleaned += 1;
        continue;
      }

      try {
        await doc.ref.update(
          Object.fromEntries(present.map((field) => [field, FieldValue.delete()]))
        );
        report.cleaned += 1;
      } catch (error) {
        report.failed += 1;
        console.error(`[legacy-push-tokens] ${doc.ref.path}: FALLO`, error);
      }
    }

    cursor = snap.docs[snap.docs.length - 1];
  }

  console.log({ mode: apply ? 'apply' : 'dry-run', ...report });
};

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
