import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const source = fileURLToPath(new URL('./', import.meta.url));
const target = join(source, '..', 'target', 'node-build');
const packageDir = join(source, '..', 'target', 'node-package');
const debug = process.argv.includes('--debug');
const cargo = spawnSync('cargo', [
  'build', '--locked', '--manifest-path', join(source, 'Cargo.toml'),
  '--target-dir', target, ...(debug ? [] : ['--release']),
], { cwd: source, stdio: 'inherit' });
if (cargo.error) throw cargo.error;
if (cargo.status !== 0) process.exit(cargo.status ?? 1);

const library = {
  win32: 'branchcut_node.dll',
  linux: 'libbranchcut_node.so',
  darwin: 'libbranchcut_node.dylib',
}[process.platform];
if (!library) throw new Error(`Unsupported platform: ${process.platform}`);

mkdirSync(packageDir, { recursive: true });
for (const name of ['index.cjs', 'index.mjs', 'index.d.ts', 'README.md']) {
  copyFileSync(join(source, name), join(packageDir, name));
}
copyFileSync(join(source, 'index.d.ts'), join(packageDir, 'index.d.cts'));
copyFileSync(join(source, '..', '..', 'LICENSE'), join(packageDir, 'LICENSE'));
copyFileSync(
  join(target, debug ? 'debug' : 'release', library),
  join(packageDir, 'branchcut.node'),
);

const { scripts, ...manifest } = JSON.parse(readFileSync(join(source, 'package.json'), 'utf8'));
manifest.os = [process.platform];
manifest.cpu = [process.arch];
if (process.platform === 'linux') {
  manifest.libc = [process.report.getReport().header.glibcVersionRuntime ? 'glibc' : 'musl'];
}
writeFileSync(join(packageDir, 'package.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(`Node package staged at ${packageDir}`);
