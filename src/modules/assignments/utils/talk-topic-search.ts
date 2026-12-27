import { formatTalkTopic, type TalkTopic } from '@/functions/src/shared/talk-topics';
import { matchesPersonSearch } from '@/src/utils/search/person-search';

/** Busca por número o por palabras del título, sin distinguir acentos. */
export const filterTalkTopics = (topics: TalkTopic[], search: string): TalkTopic[] =>
  topics.filter((topic) => matchesPersonSearch({ displayName: formatTalkTopic(topic) }, search));
