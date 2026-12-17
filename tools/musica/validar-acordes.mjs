/*
 * validar-acordes.mjs — Revisa que los acordes de cada alabanza estén escritos en su tonalidad
 * (detecta acordes que quedaron sin transponer al corregir el tono, p. ej. [E5] en una canción en Eb).
 *
 * Uso:  node tools/musica/validar-acordes.mjs            (solo revisa; sale con código 1 si hay problemas)
 *       node tools/musica/validar-acordes.mjs --arreglar (aplica las correcciones de ARREGLOS)
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const archivo = path.resolve(aqui, '..', '..', 'src', 'main', 'resources', 'static', 'musica', 'canciones.json');
const core = await import(pathToFileURL(path.join(path.dirname(archivo), 'musica-core.js')).href);

// Acorde dentro del texto crudo del JSON. No puede contener "[", comillas ni saltos de línea:
// así no confunde el corchete de inicio de "lineas": [ ... ] con un acorde.
const RE_ACORDE_JSON = /\[([^\[\]"\r\n]+)\]/g;
// Acordes fuera de la escala que SÍ son intencionales (préstamos, dominantes secundarias…).
const PERMITIDOS = {};

// Acordes que quedaron en el tono anterior → su equivalente en el tono actual de la canción.
const ARREGLOS = {
  'vamos-a-cantar': { 'E5': 'Eb5' },                    // hoja original en E, catálogo en Eb (−1)
  'vida-tu-me-das': { 'Eb': 'E', 'Bb/D': 'B/D#' },       // hoja original en Bb, catálogo en B (+1)
  'lo-haras-otra-vez': { 'Eb': 'D', 'Ebmaj7': 'Dmaj7' }  // hoja original en Bb, catálogo en A (−1)
};
function bloqueDe(texto, id) {
  const ini = texto.indexOf(`"id": "${id}"`);
  if (ini < 0) throw new Error(`No se encontró la canción ${id}`);
  const sig = texto.indexOf('"id": "', ini + 10);
  return [ini, sig < 0 ? texto.length : sig];
}

let texto = fs.readFileSync(archivo, 'utf8');

if (process.argv.includes('--arreglar')) {
  for (const [id, mapa] of Object.entries(ARREGLOS)) {
    const [ini, fin] = bloqueDe(texto, id);
    let n = 0;
    const bloque = texto.slice(ini, fin)
      .replace(RE_ACORDE_JSON, (m, a) => (a in mapa ? (n++, `[${mapa[a]}]`) : m))
      .replace(/"nota": "Eb al final"/, id === 'vida-tu-me-das' ? '"nota": "E al final"' : '$&');
    texto = texto.slice(0, ini) + bloque + texto.slice(fin);
    console.log(`${id}: ${n} acorde(s) corregido(s)`);
  }
  JSON.parse(texto); // valida antes de guardar
  fs.writeFileSync(archivo, texto);
}

const catalogo = JSON.parse(texto);
let problemas = 0;
for (const c of catalogo.canciones) {
  const t = core.notaAIndice(core.raizDeTono(c.tono));
  const menor = /m$/.test(c.tono);
  const escala = (menor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11]).map(x => (x + t) % 12);
  const bemoles = core.usaBemoles(c.tono);
  const acordes = [...new Set(core.acordesDeCancion(c))];
  const raro = acordes.filter(a => {
    if ((PERMITIDOS[c.id] || []).includes(a)) return false;
    const r = /^([A-G][#b]?)/.exec(a)[1];
    const fuera = !escala.includes(core.notaAIndice(r));
    const ortografia = bemoles ? /#/.test(a) : /[A-G]b/.test(a);
    return fuera || ortografia;
  });
  if (raro.length) {
    problemas++;
    console.log(`✖ ${c.id} (${c.tono}): ${raro.join(' ')}   ← no pertenecen a la tonalidad`);
  }
}
console.log(problemas ? `\n${problemas} canción(es) con acordes sospechosos.` : 'Todas las alabanzas tienen sus acordes en la tonalidad correcta.');
if (problemas) process.exitCode = 1;

