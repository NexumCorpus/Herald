import assert from 'node:assert/strict';
import { mkdtemp, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { connectProjectContinuity } from './project-continuity.mjs';
import { connectProjectRoomHandoff } from './project-room-handoff.mjs';
import { openWorkshop } from './workshop.mjs';

const projectKey = 'private-scratch';
const excerpt = 'The copper and slate versions meet here.';
const otherExcerpt = 'The lobby version omits the clock.';
const title = 'Private title sentinel';
const why = 'Private rationale sentinel';
const draft = ['Unshared opening sentinel.', excerpt, otherExcerpt, 'Unshared ending sentinel.'].join('\n');

async function fixture(t) {
  const parent = await realpath(tmpdir());
  const base = await mkdtemp(join(parent, 'herald-room-handoff-'));
  t.after(async () => {
    if (dirname(await realpath(base)) !== parent) throw new Error('Unexpected temporary path');
    await rm(base, { recursive: true });
  });
  const privateWorkshop = await openWorkshop(join(base, 'private'));
  const sharedWorkshop = await openWorkshop(join(base, 'share'));
  const privateProjects = connectProjectContinuity(privateWorkshop);
  const created = await privateProjects.create({ key: projectKey, title, draft, why });
  assert.equal(created.ok, true);
  const connect = room => connectProjectRoomHandoff({ privateProjects, sharedWorkshop, room });
  return { privateProjects, sharedWorkshop, revision: created.revision, connect };
}

test('room reader gets the literal published excerpt and nothing from the private record', async (t) => {
  const { connect, revision, sharedWorkshop } = await fixture(t);
  const { owner, roomView } = connect('studio');
  assert.equal(typeof roomView.publish, 'undefined');
  assert.equal(typeof roomView.withdraw, 'undefined');
  assert.equal((await owner.publish({ projectKey, revision, alias: 'sample', excerpt })).ok, true);
  assert.deepEqual(await roomView.read('sample'), { ok: true, code: 'shared', excerpt });
  const listed = await sharedWorkshop.act({ op: 'list' });
  assert.equal(listed.ok, true);
  assert.equal(listed.cards.length, 1);
  const stored = await sharedWorkshop.act({ op: 'read', key: listed.cards[0].key });
  for (const sentinel of [projectKey, title, why, 'Unshared opening sentinel.', 'Unshared ending sentinel.', otherExcerpt]) {
    assert.equal(stored.text.includes(sentinel), false, sentinel);
  }
});

test('stale revisions, invented excerpts and invalid aliases publish nothing', async (t) => {
  const { connect, revision } = await fixture(t);
  const { owner, roomView } = connect('studio');
  const attempts = [
    { projectKey, revision: revision + 1, alias: 'stale', excerpt },
    { projectKey, revision, alias: 'inexact', excerpt: 'The copper and slate versions end here.' },
    { projectKey, revision, alias: '../outside', excerpt },
  ];
  for (const request of attempts) {
    const result = await owner.publish(request);
    assert.equal(result.ok, false, request.alias);
    assert.equal((await roomView.read(request.alias)).ok, false, request.alias);
    assert.equal(JSON.stringify(result).includes(excerpt), false);
    assert.equal(JSON.stringify(result).includes(why), false);
  }
});

test('withdrawal is revision-checked and hides the share from the room reader', async (t) => {
  const { connect, revision } = await fixture(t);
  const { owner, roomView } = connect('studio');
  const published = await owner.publish({ projectKey, revision, alias: 'sample', excerpt });
  assert.equal(published.ok, true);
  assert.equal((await owner.withdraw({ alias: 'sample', expectedRevision: published.revision + 1 })).ok, false);
  assert.deepEqual(await roomView.read('sample'), { ok: true, code: 'shared', excerpt });
  assert.equal((await owner.withdraw({ alias: 'sample', expectedRevision: published.revision })).ok, true);
  const after = await roomView.read('sample');
  assert.equal(after.ok, false);
  assert.equal(JSON.stringify(after).includes(excerpt), false);
});

test('the same alias in a common shared store resolves only inside its bound room', async (t) => {
  const { connect, revision } = await fixture(t);
  const studio = connect('studio');
  const lobby = connect('lobby');
  assert.equal((await studio.owner.publish({ projectKey, revision, alias: 'sample', excerpt })).ok, true);
  assert.equal((await lobby.roomView.read('sample')).ok, false);
  assert.equal((await lobby.owner.publish({ projectKey, revision, alias: 'sample', excerpt: otherExcerpt })).ok, true);
  assert.deepEqual(await studio.roomView.read('sample'), { ok: true, code: 'shared', excerpt });
  assert.deepEqual(await lobby.roomView.read('sample'), { ok: true, code: 'shared', excerpt: otherExcerpt });
});

test('a stored record with the wrong embedded room is unavailable, like a missing alias', async (t) => {
  const { connect, sharedWorkshop } = await fixture(t);
  const stored = await sharedWorkshop.act({
    op: 'create',
    key: 'share-studio--sample',
    text: JSON.stringify({ room: 'lobby', excerpt, withdrawn: false }),
  });
  assert.equal(stored.ok, true);
  const { roomView } = connect('studio');
  assert.deepEqual(await roomView.read('unknown'), { ok: false, code: 'unavailable' });
  assert.deepEqual(await roomView.read('sample'), { ok: false, code: 'unavailable' });
});

test('an in-flight source read cannot change the already approved bytes or alias', async (t) => {
  const {privateProjects,sharedWorkshop,revision}=await fixture(t);
  let release;
  const delayed=new Promise(resolve=>{release=resolve;});
  const slow={async read(key){await delayed;return privateProjects.read(key);}};
  const {owner,roomView}=connectProjectRoomHandoff({privateProjects:slow,sharedWorkshop,room:'gallery'});
  const input={projectKey,revision,alias:'approved',excerpt};
  const p=owner.publish(input);
  input.alias='unexpected';input.excerpt=otherExcerpt;release();
  assert.equal((await p).ok,true);
  assert.deepEqual(await roomView.read('approved'),{ok:true,code:'shared',excerpt});
  assert.deepEqual(await roomView.read('unexpected'),{ok:false,code:'unavailable'});
});
