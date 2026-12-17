/**
 * estado-media.mjs — Revisa qué alabanzas del catálogo tienen audio original,
 * pistas por instrumento (stems) y hojas de acordes, en disco y en el manifest.
 * Uso:  node tools/musica/estado-media.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const MEDIA = path.join(RAIZ, 'musica-media');
const STEMS = ['vocals', 'drums', 'bass', 'guitar', 'piano', 'other'];

const catalogo = JSON.parse(fs.readFileSync(path.join(RAIZ, 'src/main/resources/static/musica/canciones.json'), 'utf8'));
const rutaManifest = path.join(MEDIA, 'manifest.json');
const manifest = fs.existsSync(rutaManifest) ? JSON.parse(fs.readFileSync(rutaManifest, 'utf8')) : { canciones: {} };

let pendientes = 0;
for (const c of catalogo.canciones) {
  const dir = path.join(MEDIA, c.id);
  const original = fs.existsSync(path.join(dir, 'original.mp3'));
  const enDisco = STEMS.filter(s => fs.existsSync(path.join(dir, 'stems', s + '.mp3')));
  const m = manifest.canciones?.[c.id];
  const enManifest = STEMS.filter(s => m?.stems?.[s]);
  const ok = original && enDisco.length === STEMS.length && enManifest.length === STEMS.length;
  if (!ok) pendientes++;
  console.log(`${ok ? '✔' : '✖'} ${c.id.padEnd(32)} original:${original ? 'sí' : 'NO'}  stems disco:${enDisco.length}/6  manifest:${m ? enManifest.length + '/6' : 'sin entrada'}  acordes:${m?.acordes ? 'sí' : '-'}`);
}
console.log(`\n${catalogo.canciones.length} alabanzas, ${pendientes} pendientes.`);
if (pendientes) process.exitCode = 1;

