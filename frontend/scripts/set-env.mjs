import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const rawApiUrl = (process.env.API_URL || '').trim().replace(/\/+$/, '');
const rawWsUrl = (process.env.WS_URL || '').trim().replace(/\/+$/, '');

if (!rawApiUrl && !rawWsUrl) {
  console.log('[set-env] API_URL/WS_URL no definidas; se mantiene src/environments/environment.prod.ts actual.');
  process.exit(0);
}

const apiUrl = rawApiUrl || 'https://api.servicehub.pe/api';
const derivedWs = apiUrl
  .replace(/^https:\/\//i, 'wss://')
  .replace(/^http:\/\//i, 'ws://')
  .replace(/\/api$/i, '/ws');
const wsUrl = rawWsUrl || derivedWs;
const culqiPublicKey = (process.env.CULQI_PUBLIC_KEY || '').trim();
const googleMapsApiKey = (process.env.GOOGLE_MAPS_API_KEY || '').trim();

const content = `export const environment = {
  production: true,
  apiUrl: ${JSON.stringify(apiUrl)},
  wsUrl: ${JSON.stringify(wsUrl)},
  geocodingProvider: 'nominatim' as 'nominatim' | 'google',
  googleMapsApiKey: ${JSON.stringify(googleMapsApiKey)},
  mapTilesUrl: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
  culqiPublicKey: ${JSON.stringify(culqiPublicKey)},
};
`;

const targetPath = resolve(process.cwd(), 'src/environments/environment.prod.ts');
writeFileSync(targetPath, content, 'utf8');
console.log(`[set-env] environment.prod.ts generado -> apiUrl=${apiUrl}, wsUrl=${wsUrl}`);
