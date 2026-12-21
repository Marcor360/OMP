import { matchAssignmentSlots } from './deterministic-matching';

describe('matchAssignmentSlots', () => {
  it('reassigns proposals to maximize coverage', () => {
    const result = matchAssignmentSlots([
      { id: 'a', candidateIds: ['1', '2'] },
      { id: 'b', candidateIds: ['1', '3'] },
      { id: 'c', candidateIds: ['1', '3'] },
    ]);
    expect(result.size).toBe(3);
    expect(new Set(result.values()).size).toBe(3);
  });

  it('preserves occupied users and leaves impossible slots empty', () => {
    const result = matchAssignmentSlots([
      { id: 'a', candidateIds: ['reserved', 'free', 'free'] },
      { id: 'b', candidateIds: ['reserved'] },
    ], ['reserved']);
    expect([...result]).toEqual([['a', 'free']]);
  });

  it('is deterministic and respects candidate preference when possible', () => {
    const slots = [
      { id: 'b', candidateIds: ['2', '1'] },
      { id: 'a', candidateIds: ['2', '1'] },
    ];
    expect([...matchAssignmentSlots(slots)]).toEqual([['a', '2'], ['b', '1']]);
    expect([...matchAssignmentSlots([...slots].reverse())]).toEqual([...matchAssignmentSlots(slots)]);
  });

  it('rejects duplicate slot identifiers', () => {
    expect(() => matchAssignmentSlots([
      { id: 'a', candidateIds: [] },
      { id: 'a', candidateIds: [] },
    ])).toThrow();
  });
});
