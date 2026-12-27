import { findRepeatedTalkTopic, parseTalkTopicLines, readTalkTopics } from '../shared/talk-topics.js';

describe('talk topics', () => {
  it('reads one topic per line, with or without a number', () => {
    expect(parseTalkTopicLines('1 Uno\n 02. Dos \r\n\n3) Tres\n4 - Cuatro\nSin número\n2026 en resumen\n15')).toEqual([
      { number: 1, title: 'Uno' },
      { number: 2, title: 'Dos' },
      { number: 3, title: 'Tres' },
      { number: 4, title: 'Cuatro' },
      { number: null, title: 'Sin número' },
      { number: null, title: '2026 en resumen' },
      { number: null, title: '15' },
    ]);
  });

  it('sorts numbered topics first and ignores damaged entries', () => {
    const topic = (id: string, number: number | null, title: string) => ({ id, number, title });
    expect(readTalkTopics([
      topic('c', null, 'Beta'), topic('d', null, 'Alfa'), topic('b', 10, 'Diez'), topic('a', 2, 'Dos'),
      { id: 'x', number: 0, title: 'Cero' }, { title: 'Sin id' }, null,
    ]).map(({ id }) => id)).toEqual(['a', 'b', 'd', 'c']);
    expect(readTalkTopics(undefined)).toEqual([]);
  });

  it('finds repeated numbers and titles, ignoring accents and case', () => {
    expect(findRepeatedTalkTopic([{ number: 1, title: 'Uno' }, { number: null, title: 'Dos' }, { number: null, title: 'Tres' }])).toBeUndefined();
    expect(findRepeatedTalkTopic([{ number: 1, title: 'Uno' }, { number: 1, title: 'Dos' }])).toEqual({ number: 1, title: 'Dos' });
    expect(findRepeatedTalkTopic([{ number: 1, title: 'La Oración' }, { number: 2, title: 'la oracion' }])).toEqual({ number: 2, title: 'la oracion' });
  });
});
