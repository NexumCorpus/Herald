import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const x=JSON.parse(readFileSync(new URL('./qwen4-capacity-receipt.json',import.meta.url),'utf8'));
assert.equal(x.kind,'local-synthetic-capacity-trial');
assert.equal(x.discordPosts,0);
assert.equal(x.productionChanged,false);
assert.equal(x.default,'development-32k');
assert.deepEqual(x.profiles.map(p=>p.allocated),[32768,65536]);
for(const p of x.profiles){
 assert.equal(p.loggedSlot,p.allocated);
 assert.ok(p.cold.tokens>=p.allocated*.8&&p.cold.tokens<p.allocated);
 assert.equal(p.cold.answer,'ORCHID SPARROW | GLASS ATRIUM');
 assert.equal(p.warm.answer,'GLASS ATRIUM');
 assert.ok(p.warm.newPrefillTokens<p.warm.tokens/100);
 assert.ok(p.peakC<74&&p.peakVRAMMiB<x.hardware.vramMiB);
}
assert.equal(x.profiles[0].vision.answer,'blue circle, orange square');
assert.equal(x.profiles[1].vision,null);
console.log(JSON.stringify({status:'recorded-capacity-evidence-pass',profiles:x.profiles.map(p=>({id:p.id,inputTokens:p.cold.tokens,visionTested:!!p.vision})),modelCalls:0}));
