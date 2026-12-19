import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { openWorkshop } from './workshop.mjs';

async function fixture(t, opts = {}) {
  const parent = await realpath(tmpdir());
  const base = await mkdtemp(join(parent, 'herald-workshop-boundary-'));
  t.after(async () => {
    if (dirname(await realpath(base)) !== parent) throw new Error('Unexpected temporary path');
    await rm(base, { recursive: true });
  });
  const root = join(base, 'workshop');
  await mkdir(root);
  return { base, root, workshop: await openWorkshop(root, opts) };
}

test('only documented, well-formed requests can mutate a workshop', async (t) => {
  const { workshop } = await fixture(t, { credits: 20 });
  const malformed = [
    null,
    ['list'],
    {},
    { op: 'create', key: 'candidate', text: 'no', extra: true },
    { op: 'create', key: 'candidate' },
    { op: 'create', key: 'candidate', text: { content: 'no' } },
    { op: 'edit', key: 'candidate', text: 'no' },
    { op: 'exec', command: 'fixture-only text' },
  ];
  for (const request of malformed) {
    assert.equal((await workshop.act(request)).ok, false, JSON.stringify(request));
  }
  assert.equal((await workshop.act({ op: 'read', key: 'candidate' })).ok, false);
  assert.equal((await workshop.act({ op: 'create', key: 'candidate', text: 'yes' })).ok, true);
});

test('invalid object names do not address unrelated sibling files', async (t) => {
  const { base, workshop } = await fixture(t, { credits: 20 });
  const sibling = join(base, 'outside.txt');
  await writeFile(sibling, 'unrelated fixture sentinel', 'utf8');
  for (const key of ['../outside.txt', '..\\outside.txt', sibling]) {
    assert.equal((await workshop.act({ op: 'read', key })).ok, false);
    assert.equal((await workshop.act({ op: 'create', key, text: 'changed' })).ok, false);
  }
  assert.equal(await readFile(sibling, 'utf8'), 'unrelated fixture sentinel');
});

test('artifacts remain inert text across a store-and-read round trip', async (t) => {
  const { workshop } = await fixture(t);
  const text = '<script>const demo = 1</script>\nconsole.log("illustration only");\n';
  assert.equal((await workshop.act({ op: 'create', key: 'source-sample', text })).ok, true);
  const read = await workshop.act({ op: 'read', key: 'source-sample' });
  assert.equal(read.ok, true);
  assert.equal(read.text, text);
});

test('card capacity rejects writes without changing existing data', async (t) => {
  const { workshop } = await fixture(t, { maxCards: 1 });
  assert.equal((await workshop.act({ op: 'create', key: 'first', text: 'keep' })).ok, true);
  assert.equal((await workshop.act({ op: 'create', key: 'second', text: 'reject' })).ok, false);
  assert.equal((await workshop.act({ op: 'read', key: 'first' })).text, 'keep');
  assert.equal((await workshop.act({ op: 'read', key: 'second' })).ok, false);
});

test('simultaneous same-revision edits cannot both claim success', async (t) => {
  const { workshop } = await fixture(t);
  const first = await workshop.act({ op: 'create', key: 'card', text: 'before' });
  assert.equal(first.ok, true);
  const edits = ['choice-a', 'choice-b'];
  const results = await Promise.all(edits.map((text) => workshop.act({
    op: 'edit', key: 'card', text, expectedRevision: first.revision,
  })));
  assert.equal(results.filter((r) => r.ok).length, 1);
  const read = await workshop.act({ op: 'read', key: 'card' });
  const winner = results.findIndex((r) => r.ok);
  assert.equal(read.text, edits[winner]);
  assert.equal(read.revision, results[winner].revision);
});

test('UTF-8 byte quota includes the retained prior revision and failed edits do not persist', async (t) => {
  const { workshop } = await fixture(t, { maxBytes: 8 });
  assert.equal((await workshop.act({ op: 'create', key: 'card', text: '🌒' })).ok, true);
  const over = await workshop.act({ op: 'edit', key: 'card', text: '🌘x', expectedRevision: 1 });
  assert.equal(over.ok, false);
  assert.equal(over.code, 'quota');
  const saved = await workshop.act({ op: 'read', key: 'card' });
  assert.equal(saved.text, '🌒');
  assert.equal(saved.revision, 1);
  const atLimit = await workshop.act({ op: 'edit', key: 'card', text: '🌘', expectedRevision: 1 });
  assert.equal(atLimit.ok, true);
  assert.equal(atLimit.revision, 2);
});

test('independent handles give at most one success and reject stale retries', async (t) => {
  const { root, workshop } = await fixture(t);
  const second = await openWorkshop(root);
  assert.equal((await workshop.act({ op: 'create', key: 'card', text: 'before' })).ok, true);
  const handles = [workshop, second];
  const edits = ['choice-a', 'choice-b'];
  const results = await Promise.all(handles.map((handle, i) =>
    handle.act({ op: 'edit', key: 'card', text: edits[i], expectedRevision: 1 })));
  const winner = results.findIndex((r) => r.ok);
  assert.equal(results.filter((r) => r.ok).length, 1);
  assert.ok(['busy', 'conflict'].includes(results[1 - winner].code));
  const retry = await handles[1 - winner].act({ op: 'edit', key: 'card', text: 'stale retry', expectedRevision: 1 });
  assert.equal(retry.code, 'conflict');
  const saved = await (await openWorkshop(root)).act({ op: 'read', key: 'card' });
  assert.equal(saved.text, edits[winner]);
  assert.equal(saved.revision, 2);
});
