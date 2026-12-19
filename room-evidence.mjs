const kinds = new Set(['human', 'bot', 'assistant']);
const validId = x => typeof x === 'string' && /^[A-Za-z0-9_.:-]{1,80}$/.test(x);

// The adapter, not the message body, supplies room, speaker, kind, and reply IDs.
// This is evidence selection, not authorization, claim verification, or tool approval.
export function collectRoomEvidence(rows, {room, anchors = [], limit = 6} = {}) {
  if (!validId(room) || !Number.isInteger(limit) || limit < 1 || limit > 32 ||
      !Array.isArray(rows) || rows.length > 512 || !Array.isArray(anchors) ||
      anchors.length > limit || !anchors.every(validId)) throw new TypeError('Invalid room evidence request');
  const seen = new Map();
  for (const [order, row] of rows.entries()) {
    if (row?.room !== room) continue;
    const {id, speaker, kind, text} = row;
    if (!validId(id) || typeof speaker !== 'string' || !speaker.trim() || speaker.length > 80 ||
        !kinds.has(kind) || typeof text !== 'string' || !text.trim() || text.length > 750) {
      throw new TypeError('Invalid room evidence record');
    }
    if (seen.has(id)) throw new TypeError('Duplicate room evidence ID');
    seen.set(id, {id, speaker, kind, text, order});
  }
  const selected = new Set(anchors.filter(id => seen.has(id)));
  for (const id of [...seen.keys()].reverse()) {
    if (selected.size >= limit) break;
    selected.add(id);
  }
  return {
    records: [...seen.values()].filter(x => selected.has(x.id)).map(({order, ...row}) => row),
    missingAnchors: [...new Set(anchors.filter(id => !seen.has(id)))],
  };
}
