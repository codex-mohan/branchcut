import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { test } from 'node:test';

import { Query } from '@branchcut/node';

async function collect(paths) {
  const values = [];
  for await (const path of paths) values.push(path);
  return values;
}

test('CJS and ESM expose the same compiled query constructor', () => {
  assert.equal(createRequire(import.meta.url)('@branchcut/node').Query, Query);
});

test('compiled queries rebase and stream paths with filters and ignore rules', async (context) => {
  const root = await mkdtemp(join(tmpdir(), 'branchcut-node-'));
  context.after(() => rm(root, { recursive: true, force: true }));
  for (const name of ['first', 'second']) {
    const source = join(root, name, 'src');
    await mkdir(source, { recursive: true });
    await writeFile(join(source, 'café.txt'), 'hello');
    await writeFile(join(source, 'empty.txt'), '');
    await writeFile(join(source, 'skip.txt'), 'hello');
    await writeFile(join(root, name, '.ignore'), 'skip.txt\n');
  }

  const query = new Query({ globs: ['src/**/*.txt'], where: 'size >0B', ignore: true });
  for (const name of ['first', 'second']) {
    const cwd = join(root, name);
    const encoding = process.platform === 'win32' ? 'utf16le' : 'utf8';
    const path = join('src', 'café.txt');
    assert.deepEqual(await collect(query.search(cwd, { threads: 2 })), [path]);
    assert.deepEqual(
      await collect(query.search(Buffer.from(cwd, encoding), { encoding: 'buffer' })),
      [Buffer.from(path, encoding)],
    );
  }
});

test('early exit, abort and filesystem errors propagate through the iterator', async (context) => {
  const root = await mkdtemp(join(tmpdir(), 'branchcut-node-'));
  context.after(() => rm(root, { recursive: true, force: true }));
  await Promise.all(Array.from({ length: 100 }, (_, i) => writeFile(join(root, i + '.txt'), '')));
  const query = new Query();
  const paths = query.search(root);
  for await (const path of paths) {
    assert.match(path, /\.txt$/);
    break;
  }
  assert.equal((await paths.next()).done, true);
  assert.equal((await collect(query.search(root))).length, 100);

  const controller = new AbortController();
  const abortable = query.search(root, { signal: controller.signal });
  assert.equal((await abortable.next()).done, false);
  controller.abort();
  await assert.rejects(abortable.next(), { name: 'AbortError' });
  await assert.rejects(collect(query.search(join(root, 'missing'))));
  await assert.rejects(collect(query.search(root, { threads: 1.5 })), /threads/);
  assert.throws(() => new Query({ where: '(' }));
});

test('buffer mode preserves invalid UTF-8 on Unix', { skip: process.platform === 'win32' }, async (context) => {
  const root = await mkdtemp(join(tmpdir(), 'branchcut-native-'));
  context.after(() => rm(root, { recursive: true, force: true }));
  const path = Buffer.from([0xff, 0x2e, 0x74, 0x78, 0x74]);
  await writeFile(Buffer.concat([Buffer.from(root + sep), path]), '');
  const query = new Query();
  assert.deepEqual(await collect(query.search(root, { encoding: 'buffer' })), [path]);
  await assert.rejects(collect(query.search(root)), /use encoding/);
});
