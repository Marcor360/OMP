import { Timestamp } from 'firebase/firestore';

// Forma que produce `Timestamp.prototype.toJSON()` (Firebase JS SDK 13) al pasar
// por JSON.stringify. Tras JSON.parse queda un objeto plano sin `toDate()`.
const SERIALIZED_TIMESTAMP_TYPE = 'firestore/timestamp/1.0';

type SerializedTimestamp = {
  type: typeof SERIALIZED_TIMESTAMP_TYPE;
  seconds: number;
  nanoseconds: number;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isSerializedTimestamp = (value: unknown): value is SerializedTimestamp =>
  isRecord(value) &&
  value.type === SERIALIZED_TIMESTAMP_TYPE &&
  Number.isFinite(value.seconds) &&
  Number.isFinite(value.nanoseconds);

const toTimestamp = (value: SerializedTimestamp): Timestamp =>
  new Timestamp(value.seconds, value.nanoseconds);

/**
 * Convierte, en el mismo objeto, los Timestamps serializados en instancias reales
 * de `Timestamp`. Solo debe recibir valores recién salidos de JSON.parse (no
 * compartidos), porque los modifica en lugar de copiarlos.
 */
export const reviveFirestoreTimestampsInPlace = (value: unknown): void => {
  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      if (isSerializedTimestamp(item)) {
        value[index] = toTimestamp(item);
      } else {
        reviveFirestoreTimestampsInPlace(item);
      }
    });
    return;
  }

  if (!isRecord(value) || value instanceof Timestamp) return;

  for (const [key, item] of Object.entries(value)) {
    if (isSerializedTimestamp(item)) {
      value[key] = toTimestamp(item);
    } else {
      reviveFirestoreTimestampsInPlace(item);
    }
  }
};
