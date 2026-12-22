// Borra el correo guardado en /congregations/{id}/departmentAssignments/{id}.
//
// Toda la congregacion lee el organigrama y la app no muestra ese correo.
// Functions ya no lo escribe y lo borra al regenerar el organigrama; este
// script limpia el resto, incluidas las asignaciones inactivas.
//
// Ejecutar DESPUES de desplegar Functions: la version anterior lo volveria a
// escribir. Idempotente. Dry-run por defecto; requiere --apply. No imprime correos.
//
// Uso (Google Cloud Shell, desde la raiz del repo y con `npm ci` en functions/):
//   export GOOGLE_CLOUD_PROJECT=ormeprassig-public NODE_PATH=functions/node_modules
//   node scripts/migrations/2026-12-22-remove-org-chart-emails.js
//   node scripts/migrations/2026-12-22-remove-org-chart-emails.js --apply
const { initializeApp, applicationDefault } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');

const PAGE_SIZE = 300;

const main = async () => {
  const apply = process.argv.slice(2).includes('--apply');
  initializeApp({ credential: applicationDefault() });
  const firestore = getFirestore();

  if (!apply) console.log('DRY RUN. Re-run con --apply para escribir.');

  const report = { processed: 0, withEmail: 0, cleaned: 0 };
  const baseQuery = firestore
    .collectionGroup('departmentAssignments')
    .orderBy('__name__')
    .select('email')
    .limit(PAGE_SIZE);
  let cursor = null;

  while (true) {
    const snap = await (cursor ? baseQuery.startAfter(cursor) : baseQuery).get();
    if (snap.empty) break;

    const withEmail = snap.docs.filter((doc) => doc.get('email') !== undefined);
    report.processed += snap.size;
    report.withEmail += withEmail.length;

    if (apply && withEmail.length > 0) {
      const batch = firestore.batch();
      withEmail.forEach((doc) => batch.update(doc.ref, { email: FieldValue.delete() }));
      await batch.commit();
      report.cleaned += withEmail.length;
    }

    cursor = snap.docs[snap.docs.length - 1];
  }

  console.log({
    project: process.env.GOOGLE_CLOUD_PROJECT,
    mode: apply ? 'apply' : 'dry-run',
    ...report,
  });
};

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
