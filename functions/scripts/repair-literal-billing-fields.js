/**
 * Repara los campos raíz con punto literal (`billing.status`) que dejó el webhook de Stripe.
 * Si son más recientes que el mapa `billing`, copia sus valores dentro; después los borra.
 *
 * Uso: node functions/scripts/repair-literal-billing-fields.js [--write]
 * Sin `--write` solo muestra lo que haría.
 */
const { initializeApp, applicationDefault } = require('firebase-admin/app');
const { getFirestore, FieldPath, FieldValue } = require('firebase-admin/firestore');

const PREFIX = 'billing.';

const toMillis = (value) => (typeof value?.toMillis === 'function' ? value.toMillis() : 0);

const readable = (values) =>
  Object.fromEntries(
    Object.entries(values).map(([key, value]) => [
      key,
      typeof value?.toDate === 'function' ? value.toDate().toISOString() : value,
    ])
  );

const main = async () => {
  const write = process.argv.includes('--write');
  initializeApp({ credential: applicationDefault() });

  const snapshot = await getFirestore().collection('congregations').get();
  let affected = 0;

  for (const doc of snapshot.docs) {
    const data = doc.data();
    const literalKeys = Object.keys(data).filter((key) => key.startsWith(PREFIX));
    if (literalKeys.length === 0) continue;

    affected += 1;
    const literal = Object.fromEntries(
      literalKeys.map((key) => [key.slice(PREFIX.length), data[key]])
    );
    const restore = toMillis(literal.updatedAt) > toMillis(data.billing?.updatedAt);

    console.log(`\n[congregations] ${doc.id}`);
    console.log('billing actual:', readable(data.billing ?? {}));
    console.log('campos literales:', readable(literal));
    console.log(restore ? 'Acción: copiar a billing y borrar.' : 'Acción: solo borrar (billing es más reciente).');

    if (!write) continue;

    const changes = literalKeys.flatMap((key) => [
      new FieldPath(key),
      FieldValue.delete(),
      ...(restore ? [new FieldPath('billing', key.slice(PREFIX.length)), data[key]] : []),
    ]);
    // La precondición evita pisar un evento de Stripe que llegue entre la lectura y la escritura.
    await doc.ref.update(...changes, { lastUpdateTime: doc.updateTime });
  }

  console.log('\n', { mode: write ? 'write' : 'dry-run', scanned: snapshot.size, affected });
};

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
