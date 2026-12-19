import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';

export function roomReplyDecision({origin,leadingMention,parent,scope}){
  if(origin!=='human')return 'silent';
  const validParent=scope==='same'&&(parent==='own'||parent==='human'||parent==='bot');
  const addressed=leadingMention||(validParent&&parent==='own');
  if(!addressed)return 'silent';
  if(parent==='none')return 'reply-no-parent';
  return validParent?'reply-available':'reply-unavailable';
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
 const cases=JSON.parse(readFileSync(new URL('./reply-parent-parity.json',import.meta.url),'utf8'));
 for(const fixture of cases)assert.equal(roomReplyDecision(fixture),fixture.expected,fixture.id);
 console.log(JSON.stringify({scope:'portable reference decision; not live Discord or Rattle',cases:cases.length,failures:0}));
}
