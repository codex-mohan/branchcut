#!/usr/bin/env node
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';

const warmups = 3;
const iterations = 9;
const tempPrefix = 'branchcut-observe-traversal-';
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

async function makeFixture(root, wide) {
  const packages = Array.from({ length: 20 }, (_, index) => `packages/p${String(index).padStart(2, '0')}`);
  const tools = ['tools/cli', 'tools/docs', 'tools/release', 'tools/test'];
  const directories = ['src', 'src/nested', 'src/private', 'src/generated', 'tests', 'docs', 'target/debug', 'vendor'];
  const extensions = ['rs', 'toml', 'rs', 'md'];
  const records = [];
  for (const project of [...packages, ...tools]) {
    for (const directory of directories) {
      const base = `${project}/${directory}`;
      await mkdir(path.join(root, base), { recursive: true });
      for (let start = 0; start < 160; start += 40) {
        const files = Array.from({ length: 40 }, (_, offset) => {
          const index = start + offset;
          return `${base}/f${String(index).padStart(3, '0')}.${extensions[index % extensions.length]}`;
        });
        await Promise.all(files.map((file) => writeFile(path.join(root, file), 'observation fixture\n')));
        records.push(...files);
      }
    }
  }
  if (wide) {
    for (const ancestor of ['', 'packages/']) {
      for (let start = 0; start < 4096; start += 64) {
        const files = Array.from({ length: 64 }, (_, offset) =>
          `${ancestor}noise${String(start + offset).padStart(4, '0')}.txt`);
        await Promise.all(files.map((file) => writeFile(path.join(root, file), 'unrelated ancestor entry\n')));
        records.push(...files);
      }
    }
  }
  await mkdir(path.join(root, '.git'));
  await writeFile(path.join(root, '.git', 'HEAD'), 'ref: refs/heads/main\n');
  await writeFile(path.join(root, '.gitignore'), '**/private/\n');
  await writeFile(path.join(root, 'packages/p00/src/.gitignore'), 'f002.rs\n');
  return records.sort();
}

function workloadMatrix(records) {
  const isRust = (file) => file.endsWith('.rs');
  const inside = (file, roots) => roots.some((root) => file.startsWith(`${root}/`));
  const globArgs = (roots) => roots.flatMap((root) => ['--glob', `${root}/**/*.rs`]);
  const rootArgs = (roots) => [...roots.flatMap((root) => ['--search-path', root]), '--glob', '**/*.rs'];
  const scoped = (roots, predicate = () => true) => records.filter((file) => isRust(file) && inside(file, roots) && predicate(file));
  const sameParent = ['packages/p00/src', 'packages/p01/src'];
  const disjoint = ['packages/p00/src', 'tools/cli/src'];
  const fourRoots = [...sameParent, 'tools/cli/src', 'tools/docs/src'];
  const overlapping = ['packages/p00', 'packages/p00/src'];
  const filtered = scoped(disjoint, (file) =>
    !file.includes('/private/') && !file.includes('/generated/') &&
    !(file.startsWith('packages/p00/src/') && file.endsWith('/f002.rs')));
  const filters = ['--gitignore', '--exclude', '**/generated/**'];
  const rust = records.filter(isRust);
  return [
    { name: 'single-prefix', args: globArgs([disjoint[0]]), expected: scoped([disjoint[0]]) },
    { name: 'same-parent-combined', args: globArgs(sameParent), expected: scoped(sameParent) },
    { name: 'same-parent-explicit-roots', args: rootArgs(sameParent), expected: scoped(sameParent) },
    { name: 'disjoint-combined', args: globArgs(disjoint), expected: scoped(disjoint) },
    { name: 'disjoint-explicit-roots', args: rootArgs(disjoint), expected: scoped(disjoint) },
    { name: 'four-combined', args: globArgs(fourRoots), expected: scoped(fourRoots) },
    { name: 'four-explicit-roots', args: rootArgs(fourRoots), expected: scoped(fourRoots) },
    { name: 'overlap-combined', args: globArgs(overlapping), expected: scoped(overlapping) },
    { name: 'overlap-explicit-roots', args: rootArgs(overlapping), expected: scoped(overlapping) },
    { name: 'filtered-combined', args: [...globArgs(disjoint), ...filters], expected: filtered },
    { name: 'filtered-explicit-roots', args: [...rootArgs(disjoint), ...filters], expected: filtered },
    { name: 'broad-one-worker', args: ['--glob', '**/*'], expected: records },
    { name: 'broad-auto', args: ['--glob', '**/*'], expected: records, threads: '0' },
    ...['1', '4', '0'].map((threads) => ({ name: `first-ten-workers-${threads}`, args: ['--glob', '**/*.rs', '--limit', '10'], expected: rust, threads, limit: 10 })),
  ];
}

async function measure(binary, args) {
  const started = performance.now();
  const child = spawn(binary, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  const stdout = [];
  const stderr = [];
  let firstOutput = null;
  child.stdout.on('data', (chunk) => {
    firstOutput ??= performance.now() - started;
    stdout.push(chunk);
  });
  child.stderr.on('data', (chunk) => stderr.push(chunk));
  const status = await new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', resolve);
  });
  const elapsed = performance.now() - started;
  const errorText = Buffer.concat(stderr).toString();
  assert.equal(status, 0, `${binary} ${args.join(' ')}\n${errorText}`);
  return { stdout: Buffer.concat(stdout).toString(), stderr: errorText, elapsed_ms: elapsed, first_output_chunk_ms: firstOutput };
}

function validateCli(root, workload, result) {
  const paths = result.stdout.trimEnd().split(/\r?\n/).filter(Boolean).map((file) =>
    path.relative(root, file.replace(/^\/\/\?\//, '')).replaceAll('\\', '/')).sort();
  assert.equal(new Set(paths).size, paths.length, `${workload.name} duplicate paths`);
  if (workload.limit) {
    assert.equal(paths.length, workload.limit);
    const expected = new Set(workload.expected);
    assert.ok(paths.every((file) => expected.has(file)), `${workload.name} unexpected paths`);
  } else {
    assert.deepEqual(paths, workload.expected, `${workload.name} path set`);
  }
  const stats = {};
  for (const [, key, value] of result.stderr.matchAll(/^([a-z][a-z ]*?)\s+(\d+)\s*$/gm)) stats[key.replaceAll(' ', '_')] = Number(value);
  assert.equal(stats.filesystem_errors, 0);
  assert.equal(stats.matched, paths.length);
  return { elapsed_ms: result.elapsed_ms, first_output_chunk_ms: result.first_output_chunk_ms, stats, output_sha256: sha256(paths.join('\n')) };
}

const median = (values) => values.slice().sort((a, b) => a - b)[Math.floor(values.length / 2)];

async function main() {
  const [cli, probe, output] = process.argv.slice(2).map((value) => path.resolve(value));
  const variant = process.argv[5] ?? 'compact';
  if (!cli || !probe || !output || !['compact', 'wide'].includes(variant) || process.argv.length > 6) {
    throw new Error('Usage: node scripts/observe-traversal.mjs CLI PROBE OUTPUT [compact|wide]');
  }
  const temp = path.resolve(os.tmpdir());
  const root = await mkdtemp(path.join(temp, tempPrefix));
  try {
    console.log(`Generating the ${variant} observation fixture`);
    const records = await makeFixture(root, variant === 'wide');
    const workloads = workloadMatrix(records);
    const launch = [];
    for (const workload of workloads) workload.cli = [];
    console.log(`Measuring ${workloads.length} workloads across ${warmups + iterations} rotated CLI rounds`);
    for (let round = 0; round < warmups + iterations; round++) {
      const version = await measure(cli, ['--version']);
      if (round >= warmups) launch.push(version.elapsed_ms);
      const offset = round % workloads.length;
      for (const workload of [...workloads.slice(offset), ...workloads.slice(0, offset)]) {
        const query = ['--cwd', root, ...workload.args, '--threads', workload.threads ?? '1'];
        const result = await measure(cli, [...query, '--absolute', '--strict', '--stats']);
        const sample = validateCli(root, workload, result);
        if (round >= warmups) workload.cli.push(sample);
      }
    }
    for (const workload of workloads) {
      const args = ['--cwd', root, ...workload.args, '--threads', workload.threads ?? '1', '--stream', '--warmups', String(warmups), '--iterations', String(iterations)];
      const { stdout } = await measure(probe, args);
      const [compile, ...engine] = stdout.trim().split(/\r?\n/).map((line) => JSON.parse(line));
      const count = workload.limit ?? workload.expected.length;
      assert.equal(engine.length, iterations);
      assert.ok(engine.every((sample) => sample.matches === count), `${workload.name} engine count`);
      workload.compile_ns = compile.compile_ns;
      workload.engine = engine;
      workload.summary = {
        cli_ms: median(workload.cli.map((sample) => sample.elapsed_ms)),
        first_output_chunk_ms: median(workload.cli.map((sample) => sample.first_output_chunk_ms)),
        engine_ms: median(engine.map((sample) => sample.elapsed_ns)) / 1e6,
        first_match_ms: median(engine.map((sample) => sample.first_match_ns)) / 1e6,
        dirs_opened: median(engine.map((sample) => sample.dirs_opened)),
        entries_seen: median(engine.map((sample) => sample.entries_seen)),
        metadata_calls: median(engine.map((sample) => sample.metadata_calls)),
      };
      workload.expected_matches = count;
      delete workload.expected;
      console.log(workload.name, workload.summary);
    }
    const record = {
      recorded_at: new Date().toISOString(),
      binaries: { cli_sha256: sha256(await readFile(cli)), engine_sha256: sha256(await readFile(probe)), version: (await measure(cli, ['--version'])).stdout.trim() },
      sources: { runner_sha256: sha256(await readFile(new URL(import.meta.url))), probe_sha256: sha256(await readFile(new URL('../examples/measure_engine.rs', import.meta.url))) },
      system: { os: `${os.type()} ${os.release()} ${os.arch()}`, cpu: os.cpus()[0]?.model, logical_cpus: os.cpus().length, ram_bytes: os.totalmem(), node: process.version, rustc: spawnSync('rustc', ['--version'], { encoding: 'utf8', windowsHide: true }).stdout?.trim() },
      method: 'Rotated fresh CLI processes capture output and stats. Warm-engine observations are grouped per workload and reuse one compiled query. Engine checks counts and CLI independently verifies path sets or limit membership. Filesystem cache state is uncontrolled. Explicit roots use the existing public multi-root API as a proxy for a future planner change.',
      fixture_variant: variant,
      corpus_files: records.length,
      manifest_sha256: sha256(records.join('\n')),
      warmups,
      iterations,
      cli_launch_ms: launch,
      cli_launch_median_ms: median(launch),
      workloads,
    };
    await mkdir(path.dirname(output), { recursive: true });
    await writeFile(output, `${JSON.stringify(record, null, 2)}\n`);
  } finally {
    assert.equal(path.dirname(path.resolve(root)), temp, 'unexpected fixture parent');
    assert.ok(path.basename(root).startsWith(tempPrefix), 'unexpected fixture directory');
    await rm(root, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
