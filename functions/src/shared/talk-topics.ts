/**
 * Lista de temas de discursos públicos de una congregación. PURO: lo usan la app
 * y Cloud Functions. Se guarda completa en un documento para leerla de una vez.
 */
export type TalkTopicInput = { number: number | null; title: string };
export type TalkTopic = TalkTopicInput & { id: string };

export const MAX_TALK_TOPICS = 400;
export const MAX_TALK_TOPIC_NUMBER = 999;
export const MAX_TALK_TOPIC_TITLE = 200;

export const isTalkTopicNumber = (value: unknown): value is number | null =>
  value === null || (Number.isInteger(value) && Number(value) >= 1 && Number(value) <= MAX_TALK_TOPIC_NUMBER);

const isTalkTopic = (value: unknown): value is TalkTopic => {
  const topic = value as Partial<TalkTopic> | null | undefined;
  return typeof topic?.id === 'string' && typeof topic.title === 'string' && isTalkTopicNumber(topic.number);
};

const compareTopics = (left: TalkTopic, right: TalkTopic): number =>
  (left.number ?? Infinity) === (right.number ?? Infinity)
    ? left.title.localeCompare(right.title, 'es')
    : (left.number ?? Infinity) - (right.number ?? Infinity);

/** Primero los numerados, en orden; después los demás por título. */
export const readTalkTopics = (value: unknown): TalkTopic[] =>
  Array.isArray(value)
    ? value.filter(isTalkTopic).map(({ id, number, title }) => ({ id, number, title })).sort(compareTopics)
    : [];

export const formatTalkTopic = ({ number, title }: TalkTopicInput): string =>
  number === null ? title : `${number}. ${title}`;

/** Un tema por línea, con o sin número al inicio: "12 Título", "12. Título" o "Título". */
export const parseTalkTopicLines = (text: string): TalkTopicInput[] =>
  text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
    const [, number, title] = /^0*([1-9]\d{0,2})(?:\s*[.):\-–]\s*|\s+)(\S.*)$/.exec(line) ?? [];
    return title ? { number: Number(number), title } : { number: null, title: line };
  });

const titleKey = (title: string): string =>
  title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Primer tema cuyo número o título ya aparece antes en la lista. */
export const findRepeatedTalkTopic = (topics: readonly TalkTopicInput[]): TalkTopicInput | undefined => {
  const seen = new Set<string | number>();
  return topics.find(({ number, title }) => {
    const keys = [titleKey(title), ...(number === null ? [] : [number])];
    const repeated = keys.some((key) => seen.has(key));
    keys.forEach((key) => seen.add(key));
    return repeated;
  });
};
