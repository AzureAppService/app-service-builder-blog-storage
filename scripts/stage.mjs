import { cp, mkdir } from 'node:fs/promises';
import { isAbsolute, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const destination = process.env.DESTINATION_DIR?.trim();
if (!destination || !isAbsolute(destination) || resolve(destination) === root) {
  throw new Error('Set DESTINATION_DIR to an absolute, separate Builder staging directory.');
}

await mkdir(destination, { recursive: true });
for (const name of ['dist', 'node_modules', 'package.json']) {
  await cp(resolve(root, name), resolve(destination, name), { recursive: true, verbatimSymlinks: true });
}
