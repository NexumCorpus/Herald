import test from 'node:test';
import assert from 'node:assert/strict';
import {nextRolloutStep as gate} from './rollout-gate.mjs';
const artifact='1'.repeat(40);
const batch=(...checks)=>checks.map(check=>({check,artifact,result:'pass'}));
const qual=batch('compiler-verified','compiled-parity','acuity-offline','turn-taking-qualified','migration-copy','rollback-rehearsed');
const canary=batch('main-matches','identity-preserved','private-dm','private-restart','scope-and-stop');
const paused=batch('canary-reviewed','guild-identity','one-channel','starts-paused','operator-stop');
test('a compiler pass alone keeps main and service off the new artifact',()=>{
 assert.equal(gate({artifact,reports:batch('compiler-verified')}).action,'continue-offline');
});
test('all offline evidence still allows only main and private canary',()=>{
 assert.equal(gate({artifact,reports:qual}).action,'main-and-private-canary-only');
});
test('private success is not permission to speak until pause and egress checks pass',()=>{
 assert.equal(gate({artifact,reports:[...qual,...canary]}).action,'existing-bot-paused-one-channel-only');
 assert.equal(gate({artifact,reports:[...qual,...canary,...paused]}).action,'eligible-for-observed-one-channel-pilot');
});
test('no mixed-artifact or duplicated evidence; stop overrides earlier success',()=>{
 const all=[...qual,...canary,...paused];
 assert.equal(gate({artifact,reports:[...all,{...all[0],artifact:'2'.repeat(40)}]}).action,'hold');
 assert.equal(gate({artifact,reports:[...all,all[0]]}).action,'hold');
 assert.equal(gate({artifact,reports:all,halt:true}).action,'stop-and-rollback');
 assert.equal(gate({halt:true}).action,'stop-and-rollback');
});
test('a failed safety check blocks the rollout even with other passing evidence',()=>{
 const reports=[...qual,...canary.map(x=>x.check==='scope-and-stop'?{...x,result:'fail'}:x)];
 assert.deepEqual(gate({artifact,reports}),{action:'hold-or-rollback',missing:['scope-and-stop']});
});
