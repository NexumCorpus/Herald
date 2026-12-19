import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { openWorkshop } from './workshop.mjs';

const run = promisify(execFile);
const key = 'title-card';
const first = 'First line: night, rain, and caf\u00e9.\nSecond line stays.';
const second = 'Revised line: dusk, fog, and tea.';

async function fixture(t) {
  const parent = await realpath(tmpdir());
  const root = await mkdtemp(join(parent, 'herald-ophanim-'));
  t.after(async () => {
    const actual = await realpath(root);
    assert.equal(dirname(actual), parent);
    assert.ok(basename(actual).startsWith('herald-ophanim-'));
    await rm(actual, { recursive: true, force: true });
  });
  return root;
}

async function create(ws) {
  const result = await ws.act({ op: 'create', key, text: first });
  assert.equal(result.ok, true);
  assert.ok(Number.isSafeInteger(result.revision));
  return result.revision;
}

test('durable revisions survive a fresh Node process and read back exactly', async t => {
  const root = await fixture(t);
  const url = new URL('./workshop.mjs', import.meta.url).href;
  const writeScript = `import {openWorkshop} from ${JSON.stringify(url)};
    const w = await openWorkshop(process.argv[1]);
    const r = await w.act({op:'create',key:${JSON.stringify(key)},text:${JSON.stringify(first)}});
    process.stdout.write(JSON.stringify(r));`;
  const readScript = `import {openWorkshop} from ${JSON.stringify(url)};
    const w = await openWorkshop(process.argv[1]);
    process.stdout.write(JSON.stringify(await w.act({op:'read',key:${JSON.stringify(key)}})));`;
  const write = JSON.parse((await run(process.execPath, ['--input-type=module', '-e', writeScript, root], {timeout:10000})).stdout);
  const read = JSON.parse((await run(process.execPath, ['--input-type=module', '-e', readScript, root], {timeout:10000})).stdout);
  assert.equal(write.ok, true);
  assert.equal(read.ok, true);
  assert.equal(read.revision, write.revision);
  assert.equal(read.text, first);
});

test('a conflicting stale edit is rejected and cannot become the persisted value', async t => {
  const root = await fixture(t);
  const ws = await openWorkshop(root);
  const original = await create(ws);
  const edit = await ws.act({ op: 'edit', key, text: second, expectedRevision: original });
  assert.equal(edit.ok, true);
  assert.ok(edit.revision > original);
  const stale = await ws.act({ op: 'edit', key, text: 'wrong overwrite', expectedRevision: original });
  assert.equal(stale.ok, false);
  const reopened = await openWorkshop(root);
  const read = await reopened.act({ op: 'read', key });
  assert.equal(read.ok, true);
  assert.equal(read.text, second);
  assert.equal(read.revision, edit.revision);
});

test('restore after reopen creates a fresh revision and restores exact prior bytes', async t => {
  const root = await fixture(t);
  const ws = await openWorkshop(root);
  const original = await create(ws);
  const edited = await ws.act({ op: 'edit', key, text: second, expectedRevision: original });
  assert.equal(edited.ok, true);
  const reopened = await openWorkshop(root);
  const restored = await reopened.act({ op: 'restore', key, expectedRevision: edited.revision });
  assert.equal(restored.ok, true);
  const after = await openWorkshop(root);
  const read = await after.act({ op: 'read', key });
  assert.equal(read.ok, true);
  assert.equal(read.text, first);
  assert.ok(read.revision > edited.revision);
  assert.equal((await after.act({ op:'edit', key, text:'stale pre-restore writer', expectedRevision:edited.revision })).ok, false);
});

test('a malformed durable record fails closed and is not overwritten', async t => {
  const root = await fixture(t);
  await create(await openWorkshop(root));
  const filename = join(root, 'workshop.json');
  const invalid = Buffer.from('{"cards":[', 'utf8');
  await writeFile(filename, invalid);
  await assert.rejects(openWorkshop(root));
  assert.deepEqual(await readFile(filename), invalid);
});

test('deterministic mixed edit/restore sequence tolerates partial history across 24 reopens', async t => {
  const root = await fixture(t);
  let w = await openWorkshop(root);
  let revision = await create(w);
  let current = first;
  let prior;
  for (let i = 0; i < 24; i++) {
    w = await openWorkshop(root);
    const observed = await w.act({ op:'read', key });
    assert.equal(observed.text, current, `read before operation ${i}`);
    assert.equal(observed.revision, revision, `revision before operation ${i}`);
    const stale = await w.act({ op:'edit', key, expectedRevision:revision-1, text:'not permitted' });
    assert.equal(stale.ok, false);
    const old = current;
    const restore = i % 3 === 2;
    const next = restore ? prior : `Round ${i}: 새 문장.\n\tExact text.`;
    const command = restore
      ? { op:'restore', key, expectedRevision:revision }
      : { op:'edit', key, expectedRevision:revision, text:next };
    assert.equal((await w.act(command)).ok, true);
    const after = await w.act({ op:'read', key });
    assert.ok(after.revision > revision, `monotonic revision after operation ${i}`);
    assert.equal(after.text, next);
    current = next;
    prior = old;
    revision = after.revision;
  }
});

test('overlapping handles cannot both accept edits against one durable revision', async t => {
  const root = await fixture(t);
  const a = await openWorkshop(root);
  const expectedRevision = await create(a);
  const b = await openWorkshop(root);
  const variants = ['Blue pencil.', 'Green pencil.'];
  const attempts = await Promise.all([a, b].map((w,i) => w.act({op:'edit',key,expectedRevision,text:variants[i]})));
  assert.equal(attempts.filter(x => x.ok).length, 1);
  const winning = attempts.findIndex(x => x.ok);
  const reopened = await openWorkshop(root);
  const observed = await reopened.act({op:'read',key});
  assert.equal(observed.text,variants[winning]);
  assert.equal(observed.revision,attempts[winning].revision);
});

test('invalid UTF-8 in otherwise parseable JSON is rejected without rewriting a byte', async (t) => {
  const root=await fixture(t);
  const file=join(root,'workshop.json');
  const stored=Buffer.concat([
    Buffer.from('{"version":1,"cards":[{"key":"card","revision":1,"text":"original '),
    Buffer.from([0xff]),
    Buffer.from(' text","previous":null}]}'),
  ]);
  await writeFile(file,stored);
  await assert.rejects(openWorkshop(root));
  assert.deepEqual(await readFile(file),stored);
});
