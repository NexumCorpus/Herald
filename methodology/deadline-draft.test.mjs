import test from 'node:test';import assert from 'node:assert/strict';import {deadlineEvidence as e,canSendDraft as ok} from './deadline-draft.mjs';
const p={audience:'owner-backstage',text:'Old deadline was Wednesday, but the new deadline is Friday. What should I say first?'};
test('keeps the explicitly corrected day',()=>assert.equal(e(p),'Friday'));
test('rejects missing day, stale day, and mixed days',()=>{
 assert.equal(ok('Quick update: the deadline is now Friday.','Friday'),true);
 for(const s of ['Tell them the date changed.','It is Wednesday.','It is Friday not Wednesday.','The deadline is not Friday.','Is the deadline now Friday?'])assert.equal(ok(s,'Friday'),false);
});
test('refuses uncertainty, quotes, conflicting dates, public or scene',()=>{
 for(const q of [{...p,audience:'public'},{...p,audience:'guest-dm'},{...p,scene:'clock'},{...p,text:'Maybe the new deadline is Friday. Draft a message.'},{...p,text:'The new deadline is Friday. The corrected deadline is Monday. Draft a message.'},{...p,text:'If the deadline moved to Friday, draft a message.'},{...p,text:'"The new deadline is Friday." Draft a message.'}])assert.equal(e(q),null);
});
