/*
 * corregir-tonos.mjs — Corrige en canciones.json las alabanzas cuyo tono no
 * coincide con la grabación (estado "diferente" según decidir-tonos.mjs):
 * transpone TODOS los acordes de la canción al tono real y deja constancia en
 * "tonoHojaOriginal". Edita el texto en sitio para conservar el formato.
 *
 * Uso: node tools/musica/corregir-tonos.mjs            (aplica)
 *      node tools/musica/corregir-tonos.mjs --simular  (solo muestra)
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { decidirTono } from './decidir-tonos.mjs';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const raiz = path.resolve(aqui, '..', '..');
const staticDir = path.join(raiz, 'src', 'main', 'resources', 'static', 'musica');
const mediaDir = process.env.MUSICA_MEDIA_DIR || path.join(raiz, 'musica-media');
const core = await import(pathToFileURL(path.join(staticDir, 'musica-core.js')).href);
const simular = process.argv.includes('--simular');

const archivo = path.join(staticDir, 'canciones.json');
let texto = fs.readFileSync(archivo, 'utf8');
const catalogo = JSON.parse(texto);
let cambios = 0;

for (const c of catalogo.canciones) {
  const fa = path.join(mediaDir, c.id, 'analisis.json');
  if (!fs.existsSync(fa)) continue;
  const analisis = JSON.parse(fs.readFileSync(fa, 'utf8'));
  const d = decidirTono(c.tono, analisis);
  if (d.estado !== 'diferente') continue;

  const st = core.semitonosEntre(c.tono, d.tono);
  const bemoles = core.usaBemoles(d.tono);
  // Delimitar el bloque de la canción dentro del texto.
  const ini = texto.indexOf(`"id": "${c.id}"`);
  const sig = texto.indexOf('"id": "', ini + 10);
  const fin = sig < 0 ? texto.length : sig;
  let bloque = texto.slice(ini, fin);
  const ejemplos = [];
  // El acorde no puede contener "[", comillas ni saltos de línea: si no, el "[" que abre
  // "lineas": [ ... ] se tomaría como inicio de acorde y el primer acorde quedaría sin transponer.
  bloque = bloque.replace(/\[([^\[\]"\r\n]+)\]/g, (m, a) => {
    if (!core.esAcorde(a)) return m;
    const n = core.transponerAcorde(a, st, bemoles);
    if (ejemplos.length < 6 && !ejemplos.some(e => e.startsWith(a + '→'))) ejemplos.push(`${a}→${n}`);
    return `[${n}]`;
  });
  bloque = bloque.replace(/"tono": "[^"]*",/, `"tono": "${d.tono}",\n      "tonoHojaOriginal": "${c.tono}",\n      "tonoVerificado": "${d.motivo.replace(/"/g, "'")}",`);
  texto = texto.slice(0, ini) + bloque + texto.slice(fin);
  cambios++;
  console.log(`${c.titulo}: ${c.tono} → ${d.tono} (${st > 0 ? '+' : ''}${st}) ${ejemplos.join(', ')}`);

  if (!simular) {
    analisis.tonoHoja = d.tono;
    analisis.semitonosVsHoja = core.semitonosEntre(d.tono, analisis.tonoGrabacion);
    analisis.tonoGrabacion = d.tono;
    analisis.correccion = { desde: c.tono, hacia: d.tono, fecha: new Date().toISOString() };
    fs.writeFileSync(fa, JSON.stringify(analisis, null, 2));
  }
}

if (!simular && cambios) {
  JSON.parse(texto); // valida que el JSON siga siendo correcto
  fs.writeFileSync(archivo, texto);
}
console.log(cambios ? `${cambios} canción(es) ${simular ? 'por corregir' : 'corregidas'}.` : 'Todas las hojas coinciden con su grabación.');

