import { FieldValue, type DocumentReference } from 'firebase-admin/firestore';
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https';

import { adminDb } from './config/firebaseAdmin.js';
import { assertTalkTopicsManager, getRequesterProfile } from './planning-schedules/permissions.js';
import {
  findRepeatedTalkTopic,
  formatTalkTopic,
  isTalkTopicNumber,
  MAX_TALK_TOPIC_TITLE,
  MAX_TALK_TOPICS,
  readTalkTopics,
  type TalkTopic,
  type TalkTopicInput,
} from './shared/talk-topics.js';
import { assertAdministrativeBillingAccess } from './users/authorization.js';

type TopicChange = TalkTopicInput & { topicId?: string };
type TopicsResult = { topics: TalkTopic[] };

const resolveCatalog = async (request: CallableRequest) => {
  if (!request.auth?.uid) throw new HttpsError('unauthenticated', 'Debes iniciar sesion.');
  const data = (request.data ?? {}) as Record<string, unknown>;
  if (typeof data.congregationId !== 'string' || !data.congregationId) {
    throw new HttpsError('invalid-argument', 'Solicitud invalida.');
  }
  const requester = await getRequesterProfile(request.auth.uid);
  assertTalkTopicsManager(requester, data.congregationId);
  await assertAdministrativeBillingAccess(requester.congregationId);
  return {
    data,
    congregationId: requester.congregationId,
    requesterUid: request.auth.uid,
    ref: adminDb.doc(`congregations/${requester.congregationId}/talkTopics/catalog`),
  };
};

const parseChange = (value: unknown): TopicChange => {
  const { topicId, number = null, title } = (value ?? {}) as Record<string, unknown>;
  const cleanTitle = typeof title === 'string' ? title.replace(/\s+/g, ' ').trim() : '';
  if (!cleanTitle || cleanTitle.length > MAX_TALK_TOPIC_TITLE) {
    throw new HttpsError('invalid-argument', `El titulo del tema debe tener entre 1 y ${MAX_TALK_TOPIC_TITLE} caracteres.`);
  }
  if (!isTalkTopicNumber(number)) throw new HttpsError('invalid-argument', 'El numero del tema no es valido.');
  if (topicId !== undefined && typeof topicId !== 'string') throw new HttpsError('invalid-argument', 'Solicitud invalida.');
  return { topicId, number, title: cleanTitle };
};

const assertTopicExists = (topics: readonly TalkTopic[], topicId: unknown): void => {
  if (!topics.some((topic) => topic.id === topicId)) throw new HttpsError('not-found', 'Tema de discurso no encontrado.');
};

const applyChanges = (current: TalkTopic[], changes: TopicChange[], newId: () => string): TalkTopic[] => {
  const topics = new Map(current.map((topic) => [topic.id, topic]));
  for (const { topicId, number, title } of changes) {
    if (topicId !== undefined) assertTopicExists(current, topicId);
    const id = topicId ?? newId();
    topics.set(id, { id, number, title });
  }
  const next = [...topics.values()];
  if (next.length > MAX_TALK_TOPICS) {
    throw new HttpsError('failed-precondition', `La lista no puede tener mas de ${MAX_TALK_TOPICS} temas.`);
  }
  const repeated = findRepeatedTalkTopic(next);
  if (repeated) {
    throw new HttpsError('already-exists', `El numero o el titulo ya esta en la lista: ${formatTalkTopic(repeated)}`);
  }
  return next;
};

const updateCatalog = (
  { ref, congregationId, requesterUid }: { ref: DocumentReference; congregationId: string; requesterUid: string },
  update: (current: TalkTopic[]) => TalkTopic[]
): Promise<TopicsResult> =>
  adminDb.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    const topics = readTalkTopics(update(readTalkTopics(snapshot.get('topics'))));
    transaction.set(ref, { congregationId, topics, updatedBy: requesterUid, updatedAt: FieldValue.serverTimestamp() });
    return { topics };
  });

/** Agrega los temas sin `topicId` y cambia los que lo traen; se guardan todos o ninguno. */
export const saveTalkTopicsByManager = onCall({ region: 'us-central1' }, async (request): Promise<TopicsResult> => {
  const target = await resolveCatalog(request);
  const { topics } = target.data;
  if (!Array.isArray(topics) || !topics.length || topics.length > MAX_TALK_TOPICS) {
    throw new HttpsError('invalid-argument', 'Solicitud invalida.');
  }
  const changes = topics.map(parseChange);
  return updateCatalog(target, (current) => applyChanges(current, changes, () => target.ref.parent.doc().id));
});

export const deleteTalkTopicByManager = onCall({ region: 'us-central1' }, async (request): Promise<TopicsResult> => {
  const target = await resolveCatalog(request);
  const { topicId } = target.data;
  return updateCatalog(target, (current) => {
    assertTopicExists(current, topicId);
    return current.filter((topic) => topic.id !== topicId);
  });
});
