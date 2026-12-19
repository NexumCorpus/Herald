import test from 'node:test';
import assert from 'node:assert/strict';
import {tmpdir} from 'node:os';
import {join,dirname,basename} from 'node:path';
import {realpath,mkdtemp,rm} from 'node:fs/promises';
import {openWorkshop} from './workshop.mjs';
import {connectProjectContinuity as connect} from './project-continuity.mjs';
async function fixture(t){
 const base=await realpath(tmpdir()), dir=await mkdtemp(join(base,'herald-project-'));
 t.after(async()=>{const p=await realpath(dir);assert.equal(dirname(p),base);assert.ok(basename(p).startsWith('herald-project-'));await rm(p,{recursive:true});});
 const open=async()=>connect(await openWorkshop(dir));
 const a=await open();assert.equal((await a.create({key:'rain',title:'Rain signal',draft:'Everyone sees the blue cue.',why:'A cue should let people enter without interrupting.'})).ok,true);
 return open;
}
const critique={id:'review-1',key:'rain',revision:1,excerpt:'blue cue',objection:'The cue is not available to a listener.'};
test('a fresh session recovers original reasons and records an actual revision with its reason',async t=>{
 const open=await fixture(t), b=await open();assert.deepEqual((await b.list()).projects,[{key:'rain',revision:1}]);
 assert.match((await b.read('rain')).project.why,/without interrupting/);
 const saved=await b.respond(critique,{choice:'revise',reason:'A spoken cue makes it usable without sight.',draft:'A spoken cue accompanies the blue signal.'});
 assert.equal(saved.revision,2);
 const c=await open(), r=await c.read('rain');
 assert.equal(r.project.draft,'A spoken cue accompanies the blue signal.');
 assert.equal(r.project.why,'A cue should let people enter without interrupting.');
 assert.deepEqual(r.project.decision,{reviewId:'review-1',reviewRevision:1,excerpt:'blue cue',objection:critique.objection,choice:'revise',reason:'A spoken cue makes it usable without sight.'});
});
test('a supported decision to keep is a durable decision but not an artifact rewrite',async t=>{
 const open=await fixture(t), b=await open();
 assert.equal((await b.respond(critique,{choice:'keep',reason:'This edition is explicitly a visual installation.',draft:null})).ok,true);
 const r=await (await open()).read('rain');
 assert.equal(r.project.draft,'Everyone sees the blue cue.');
 assert.equal(r.project.decision.choice,'keep');
});
test('a mismatched excerpt, stale revision or no-op revision cannot report success',async t=>{
 const open=await fixture(t), b=await open();
 assert.equal((await b.respond({...critique,excerpt:'never printed'},{choice:'defer',reason:'No excerpt',draft:null})).code,'stale-review');
 assert.equal((await b.respond(critique,{choice:'revise',reason:'Done',draft:'Everyone sees the blue cue.'})).code,'unchanged-revision');
 assert.equal((await b.respond(critique,{choice:'defer',reason:'Wait for an audio brief.',draft:null})).ok,true);
 assert.equal((await b.respond(critique,{choice:'keep',reason:'stale',draft:null})).code,'stale-review');
});

test('separate public and private capabilities do not resolve each other by project name',async t=>{
 const privateOpen=await fixture(t), privateStore=await privateOpen();
 const parent=await realpath(tmpdir()), publicDir=await mkdtemp(join(parent,'herald-project-public-'));
 t.after(async()=>{const p=await realpath(publicDir);assert.equal(dirname(p),parent);assert.ok(basename(p).startsWith('herald-project-public-'));await rm(p,{recursive:true});});
 const publicStore=connect(await openWorkshop(publicDir));
 assert.deepEqual((await publicStore.list()).projects,[]);
 assert.equal((await publicStore.read('rain')).code,'missing');
 await publicStore.create({key:'rain',title:'Public name',draft:'Shared draft only.',why:'A separately shared artifact.'});
 assert.equal((await publicStore.read('rain')).project.draft,'Shared draft only.');
 assert.equal((await privateStore.read('rain')).project.draft,'Everyone sees the blue cue.');
});

test('create and revise receipts round-trip the logical project key, never a storage prefix',async t=>{
 const open=await fixture(t), a=await open();
 const made=await a.create({key:'notes',title:'Note',draft:'Notice the snow.',why:'Invite someone to pause.'});
 assert.deepEqual(made,{ok:true,code:'stored',key:'notes',revision:1});
 assert.equal((await a.read(made.key)).project.draft,'Notice the snow.');
 const revised=await a.respond(
  {id:'review-notes',key:made.key,revision:made.revision,excerpt:'Notice',objection:'Who can take part?'},
  {choice:'revise',draft:'Listen for snow, then share a line.',reason:'Give people a way to take part.'});
 assert.deepEqual(revised,{ok:true,code:'stored',key:'notes',revision:2});
 const b=await open();
 assert.equal((await b.read(revised.key)).revision,2);
 assert.equal((await b.read('p-notes')).code,'missing');
});

test('an anchored decision frame offers choices and retains the original purpose without recommending an action',async t=>{
 const open=await fixture(t), b=await open();
 const frame=await b.reviewFrame(critique);
 assert.equal(frame.originalPurpose,'A cue should let people enter without interrupting.');
 assert.equal(frame.activePurpose,frame.originalPurpose);
 assert.deepEqual(frame.review,critique);
 assert.deepEqual(frame.choices,['revise','keep','defer']);
 assert.equal((await b.reviewFrame({...critique,revision:2})).code,'stale-review');
});
test('a model proposal cannot silently replace purpose, and an exact host grant survives restart',async t=>{
 const open=await fixture(t), b=await open();
 const response={choice:'revise',reason:'The entrance is now always operated by an attendant.',
   draft:'Ask the attendant to tell you when to enter.',revisedPurpose:'Make the assisted entrance obvious.'};
 const grant={key:'rain',revision:1,reviewId:'review-1',purpose:response.revisedPurpose};
 assert.equal((await b.respond(critique,response)).code,'purpose-not-authorized');
 assert.equal((await b.respond(critique,response,{...grant,purpose:'Something else'})).code,'purpose-not-authorized');
 assert.equal((await b.read('rain')).revision,1);
 assert.equal((await b.respond(critique,response,grant)).revision,2);
 const c=await open();
 const next={id:'review-2',key:'rain',revision:2,excerpt:'attendant',objection:'Use larger print.'};
 const frame=await c.reviewFrame(next);
 assert.equal(frame.originalPurpose,'A cue should let people enter without interrupting.');
 assert.equal(frame.activePurpose,response.revisedPurpose);
 assert.equal((await c.respond(next,{choice:'keep',reason:'The original print is already readable.',draft:null})).revision,3);
 assert.equal((await c.read('rain')).project.purpose.text,response.revisedPurpose);
});
