/*
 * Valida el catálogo de alabanzas: sintaxis de acordes, tonos y transposición.
 * Uso: node tools/musica/validar-catalogo.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const dir = path.join(aqui, '..', '..', 'src', 'main', 'resources', 'static', 'musica');
const c = await import(pathToFileURL(path.join(dir, 'musica-core.js')).href);
const cat = JSON.parse(fs.readFileSync(path.join(dir, 'canciones.json'), 'utf8'));

let total = 0;
const malos = [];
for (const s of cat.canciones) {
  if (c.notaAIndice(c.raizDeTono(s.tono)) == null) malos.push(`${s.id}: tono inválido "${s.tono}"`);
  for (const sec of s.secciones || []) for (const l of sec.lineas || []) {
    const re = /\[([^\]]+)\]/g; let m;
    while ((m = re.exec(l))) { total++; if (!c.esAcorde(m[1])) malos.push(`${s.id}: "${m[1]}"`); }
  }
}
console.log(`${cat.canciones.length} canciones, ${total} acordes.`);
const pruebas = [
  [c.transponerAcorde('C#m7', -1, true), 'Cm7'],
  [c.transponerAcorde('Bb/D', 2, false), 'C/E'],
  [c.transponerAcorde('Gsus2/B', 5, false), 'Csus2/E'],
  [c.semitonosEntre('A', 'D'), 5],
  [c.transponerTono('E', -1), 'Eb']
];
pruebas.forEach(([r, e]) => { if (r !== e) malos.push(`prueba: ${r} ≠ ${e}`); });
console.log(malos.length ? 'Problemas:\n  ' + malos.join('\n  ') : 'Todo correcto ✔');
process.exit(malos.length ? 1 : 0);

