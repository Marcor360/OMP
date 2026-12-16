// Capacitated matching with residual paths. The caller supplies only eligible candidates.
type Edge = { to: number; reverse: number; capacity: number };
export type PlanningSlot = {
  id: string; meeting: string; month: string; candidates: string[];
};
export type PlanningCapacity = {
  uid: string; monthly: Record<string, number>; total: number;
};

export function completePlanningMatch(
  slots: PlanningSlot[], capacities: PlanningCapacity[], preferred: ReadonlyMap<string, string>,
): Map<string, string> {
  const graph: Edge[][] = [[], []];
  const source = 0;
  const sink = 1;
  const nodes = new Map<string, number>();
  const node = (...key: string[]) => {
    const encoded = JSON.stringify(key);
    const existing = nodes.get(encoded);
    if (existing !== undefined) return existing;
    const index = graph.length;
    nodes.set(encoded, index);
    graph.push([]);
    return index;
  };
  const edge = (from: number, to: number, capacity: number): Edge => {
    const forward = { to, reverse: graph[to].length, capacity };
    graph[to].push({ to: from, reverse: graph[from].length, capacity: 0 });
    graph[from].push(forward);
    return forward;
  };
  const send = (from: number, step: Edge) => {
    step.capacity -= 1;
    graph[step.to][step.reverse].capacity += 1;
  };
  const capacityByUid = new Map(capacities.map(value => [value.uid, value]));
  const totalEdges = new Map<string, Edge>();
  const monthEdges = new Map<string, Edge>();
  const meetingEdges = new Map<string, Edge>();
  const slotEdges = new Map<string, { entry: Edge; from: number; choices: Map<string, Edge> }>();
  const key = (...parts: string[]) => JSON.stringify(parts);

  for (const slot of slots) {
    const from = node('slot', slot.id);
    const entry = edge(source, from, 1);
    const choices = new Map<string, Edge>();
    for (const uid of new Set(slot.candidates)) {
      const limits = capacityByUid.get(uid);
      if (!limits || limits.total <= 0 || (limits.monthly[slot.month] ?? 0) <= 0) continue;
      const person = node('person', uid);
      if (!totalEdges.has(uid)) totalEdges.set(uid, edge(person, sink, limits.total));
      const monthKey = key(uid, slot.month);
      const month = node('month', uid, slot.month);
      if (!monthEdges.has(monthKey)) monthEdges.set(monthKey, edge(month, person, limits.monthly[slot.month]));
      const meetingKey = key(uid, slot.meeting);
      const meeting = node('meeting', uid, slot.meeting);
      if (!meetingEdges.has(meetingKey)) meetingEdges.set(meetingKey, edge(meeting, month, 1));
      choices.set(uid, edge(from, meeting, 1));
    }
    slotEdges.set(slot.id, { entry, from, choices });
  }

  // Seed the existing fair greedy solution. This preserves its rotation when it already covers all possible posts.
  for (const slot of slots) {
    const uid = preferred.get(slot.id);
    if (!uid) continue;
    const data = slotEdges.get(slot.id)!;
    const choice = data.choices.get(uid);
    const meeting = meetingEdges.get(key(uid, slot.meeting));
    const month = monthEdges.get(key(uid, slot.month));
    const total = totalEdges.get(uid);
    if (!choice || !meeting || !month || !total || [data.entry, choice, meeting, month, total].some(e => e.capacity < 1)) continue;
    send(source, data.entry);
    send(data.from, choice);
    send(choice.to, meeting);
    send(meeting.to, month);
    send(month.to, total);
  }

  // Shortest augmenting paths can move only generated choices, never the caller's fixed assignments.
  // Each pass adds one filled slot. No recursion, network, randomness or paid model.
  while (true) {
    const previous = new Int32Array(graph.length).fill(-1);
    const previousEdge = new Int32Array(graph.length);
    previous[source] = source;
    const queue = [source];
    for (let head = 0; head < queue.length && previous[sink] === -1; head++) {
      const from = queue[head];
      for (let index = 0; index < graph[from].length; index++) {
        const step = graph[from][index];
        if (step.capacity <= 0 || previous[step.to] !== -1) continue;
        previous[step.to] = from;
        previousEdge[step.to] = index;
        queue.push(step.to);
        if (step.to === sink) break;
      }
    }
    if (previous[sink] === -1) break;
    for (let to = sink; to !== source; to = previous[to]) {
      const from = previous[to];
      send(from, graph[from][previousEdge[to]]);
    }
  }

  const matched = new Map<string, string>();
  for (const slot of slots) {
    const data = slotEdges.get(slot.id)!;
    for (const [uid, choice] of data.choices) {
      if (choice.capacity === 0) {
        matched.set(slot.id, uid);
        break;
      }
    }
  }
  return matched;
}
