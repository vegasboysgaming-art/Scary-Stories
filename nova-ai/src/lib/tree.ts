/**
 * Conversations are trees: editing a message or regenerating an answer adds a
 * sibling instead of overwriting anything. These helpers turn the tree plus a
 * chosen leaf into the straight line of messages shown on screen.
 */
interface Node {
  id: string;
  parent_id: string | null;
  created_at: string;
}

export function pathTo<T extends Node>(messages: T[], leafId: string | null | undefined): T[] {
  const byId = new Map(messages.map((m) => [m.id, m]));
  let current = leafId ? byId.get(leafId) : undefined;
  if (!current && messages.length) current = byId.get(latestLeaf(messages, null) ?? "");
  const path: T[] = [];
  const seen = new Set<string>();
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    path.push(current);
    current = current.parent_id ? byId.get(current.parent_id) : undefined;
  }
  return path.reverse();
}

export function siblingsOf<T extends Node>(messages: T[], message: T): T[] {
  return messages
    .filter((m) => m.parent_id === message.parent_id)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
}

/** Follows the most recent child at every step, starting below `fromId` (or at the roots). */
export function latestLeaf<T extends Node>(messages: T[], fromId: string | null): string | null {
  const children = new Map<string | null, T[]>();
  for (const m of messages) {
    const list = children.get(m.parent_id);
    if (list) list.push(m);
    else children.set(m.parent_id, [m]);
  }
  let current = fromId;
  for (let i = 0; i <= messages.length; i++) {
    const next = children.get(current);
    if (!next?.length) break;
    current = next.reduce((a, b) => (b.created_at >= a.created_at ? b : a)).id;
  }
  return current;
}
