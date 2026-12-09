import {stat} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const inputs = [
  ['RACEHUB_NATIVE_BINARY', 'file'],
  ['RACEHUB_REAL_RECORDING_PATH', 'file'],
  ['RACEHUB_REAL_PARQUET_PATH', 'file'],
  ['RACEHUB_REAL_LEGACY_PARQUET_PATH', 'file'],
  ['RACEHUB_REAL_SPARSE_PARQUET_PATH', 'file'],
  ['RACEHUB_REAL_PARQUET_SESSION_DIR', 'directory'],
];
const missing = [];
for (const [name, kind] of inputs) {
  const info = process.env[name] ? await stat(process.env[name]).catch(() => null) : null;
  if (!info || (kind === 'file' ? !info.isFile() || !info.size : !info.isDirectory())) missing.push(name);
}
if (missing.length) {
  process.stderr.write(`Set these inputs to actual local recordings and the native executable before acceptance checks:\n${missing.join('\n')}\n`);
  process.exitCode = 1;
} else {
  const child = spawn(process.execPath, ['--experimental-strip-types', '--test'], {
    cwd: fileURLToPath(new URL('..', import.meta.url)), stdio: 'inherit', env: process.env,
  });
  child.on('error', error => { process.stderr.write(`${error.message}\n`); process.exitCode = 1; });
  child.on('exit', code => { process.exitCode = code ?? 1; });
}
