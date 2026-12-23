/**
 * Repara los campos raíz con punto literal (`billing.status`) que dejó el webhook de Stripe.
 * Sin opciones solo los muestra junto al mapa `billing`, para compararlos con Stripe.
 *
 * Uso: node functions/scripts/repair-literal-billing-fields.js [--restore <id> | --discard <id>]
 *   --restore  copia los valores literales a `billing` y borra los campos literales.
 *   --discard  borra los campos literales y conserva `billing` como está.
 */
const { initializeApp, applicationDefault } = require('firebase-admin/app');
const { getFirestore, FieldPath, FieldValue } = require('firebase-admin/firestore');

const PREFIX = 'billing.';

const parseArgs = ([action, congregationId, ...rest]) => {
  if (action === undefined) return {};
  if (!['--restore', '--discard'].includes(action) || !congregationId || rest.length > 0) {
    throw new Error('Uso: [--restore <congregationId> | --discard <congregationId>]');
  }
  return { action, congregationId };
};

const readable = (values) =>
  Object.fromEntries(
    Object.entries(values).map(([key, value]) => [
      key,
      typeof value?.toDate === 'function' ? value.toDate().toISOString() : value,
    ])
  );

const main = async () => {
  const { action, congregationId } = parseArgs(process.argv.slice(2));
  initializeApp({ credential: applicationDefault() });

  const congregations = getFirestore().collection('congregations');
  const docs = congregationId
    ? [await congregations.doc(congregationId).get()]
    : (await congregations.get()).docs;
  let affected = 0;

  for (const doc of docs) {
    if (!doc.exists) throw new Error(`No existe la congregación ${doc.id}.`);
    const data = doc.data();
    const literalKeys = Object.keys(data).filter((key) => key.startsWith(PREFIX));
    if (literalKeys.length === 0) continue;

    affected += 1;
    const literal = Object.fromEntries(
      literalKeys.map((key) => [key.slice(PREFIX.length), data[key]])
    );

    console.log(`\n[congregations] ${doc.id}`);
    console.log('billing actual:', readable(data.billing ?? {}));
    console.log('campos literales:', readable(literal));

    if (!action) continue;

    const changes = literalKeys.flatMap((key) => [
      new FieldPath(key),
      FieldValue.delete(),
      ...(action === '--restore' ? [new FieldPath('billing', key.slice(PREFIX.length)), data[key]] : []),
    ]);
    // La precondición evita pisar un evento de Stripe que llegue entre la lectura y la escritura.
    await doc.ref.update(...changes, { lastUpdateTime: doc.updateTime });
  }

  console.log('\n', { action: action ?? 'solo lectura', scanned: docs.length, affected });
};

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
