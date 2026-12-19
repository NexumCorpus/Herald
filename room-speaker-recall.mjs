const id = value => typeof value === 'string' && /^[A-Za-z0-9_.:-]{1,80}$/.test(value);
const bounded = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
const kinds = new Set(['human', 'bot', 'assistant']);
const words = text => text.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const contains = (haystack, needle) => haystack.some((_, i) =>
  i + needle.length <= haystack.length && needle.every((word, j) => haystack[i+j] === word));

/**
 * Extract exact utterances for a caller-authenticated current speaker and an explicit topic.
 * Row order is chronological. The caller, not the message body or model, supplies scoped
 * records and trusted IDs. This is a candidate receipt, not a global absence or truth claim.
 */
export function collectSpeakerRecall(rows, {room, currentAuthorId, currentSpeaker, topic, limit=4, window='first'}={}) {
  if (!Array.isArray(rows) || rows.length > 512 || !id(room) || !id(currentAuthorId) ||
      !bounded(currentSpeaker,80) || !bounded(topic,96) || !Number.isInteger(limit) ||
      limit < 1 || limit > 8 || !['first','last'].includes(window)) throw new TypeError('Invalid speaker recall request');
  const needle=words(topic);
  if (!needle.length || needle.length > 12) throw new TypeError('Invalid recall topic');
  const seen=new Set(), eligible=[];
  for (const row of rows) {
    if (row?.room !== room) continue;
    const {id: recordId, authorId, speaker, kind, text}=row;
    if (!id(recordId) || !id(authorId) || !kinds.has(kind) ||
        !bounded(speaker,80) || !bounded(text,750)) throw new TypeError('Invalid room speaker record');
    if (seen.has(recordId)) throw new TypeError('Duplicate room speaker record');
    seen.add(recordId);
    if (authorId!==currentAuthorId || kind==='assistant' || !contains(words(text),needle)) continue;
    eligible.push({id:recordId,author:currentSpeaker,exactText:text});
  }
  return {
    authenticatedCurrentSpeaker:currentSpeaker,
    firstPersonRecall:{
      topic,
      exactRecords:window==='first'?eligible.slice(0,limit):eligible.slice(-limit),
      ordering:'oldest first; a later correction is not the original.',
      omittedMatchingRecords:Math.max(0,eligible.length-limit),
    },
  };
}

/**
 * Route an explicitly requested verbatim lookup without calling a model.
 * "Original" and "latest" refer only to matches in the supplied room history.
 * Use "only" if the request does not specify a position.
 */
export function resolveVerbatimRoomRecall(rows, options={}) {
  const {selection='only', ...scope}=options;
  if (!['only','original','latest'].includes(selection)) throw new TypeError('Invalid verbatim selection');
  const receipt=collectSpeakerRecall(rows,{
    ...scope,
    limit:selection==='only'?2:1,
    window:selection==='latest'?'last':'first',
  }).firstPersonRecall;
  if (!receipt.exactRecords.length) return {status:'missing',source:null};
  if (selection==='only' && receipt.exactRecords.length!==1) return {status:'ambiguous',source:null};
  return {status:'found',source:receipt.exactRecords[0]};
}
