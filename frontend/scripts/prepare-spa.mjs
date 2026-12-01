import { copyFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const browserDir = resolve(process.cwd(), 'dist/app/browser');
const csrIndex = resolve(browserDir, 'index.csr.html');
const spaIndex = resolve(browserDir, 'index.html');

if (existsSync(csrIndex) && !existsSync(spaIndex)) {
  copyFileSync(csrIndex, spaIndex);
  console.log('[prepare-spa] Copiado dist/app/browser/index.csr.html -> dist/app/browser/index.html');
} else {
  console.log('[prepare-spa] dist/app/browser/index.html ya existe o no se requiere copia.');
}
