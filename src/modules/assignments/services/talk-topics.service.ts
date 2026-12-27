import { getDoc } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';

import { readTalkTopics, type TalkTopic, type TalkTopicInput } from '@/functions/src/shared/talk-topics';
import { functions } from '@/src/lib/firebase/app';
import { talkTopicsDocRef } from '@/src/lib/firebase/refs';

type TopicsResult = { topics: TalkTopic[] };

/** La lista completa cuesta una sola lectura. */
export const getTalkTopics = async (congregationId: string): Promise<TalkTopic[]> =>
  readTalkTopics((await getDoc(talkTopicsDocRef(congregationId))).data()?.topics);

const callTopics = async <TPayload extends object>(name: string, payload: TPayload): Promise<TalkTopic[]> =>
  (await httpsCallable<TPayload, TopicsResult>(functions, name)(payload)).data.topics;

/** Con `topicId` cambia ese tema; sin él, lo agrega. Devuelve la lista ya guardada. */
export const saveTalkTopics = (
  congregationId: string,
  topics: (TalkTopicInput & { topicId?: string })[]
): Promise<TalkTopic[]> => callTopics('saveTalkTopicsByManager', { congregationId, topics });

export const deleteTalkTopic = (congregationId: string, topicId: string): Promise<TalkTopic[]> =>
  callTopics('deleteTalkTopicByManager', { congregationId, topicId });
