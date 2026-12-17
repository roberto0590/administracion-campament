/*
 * decidir-tonos.mjs — Decide el tono real de cada grabación combinando:
 *   1) Correlación con la armonía de la hoja (analisis.json → tonoGrabacion)
 *   2) Perfil de tonalidad (Krumhansl/Temperley)
 *   3) Ajuste de escala diatónica: energía del cromagrama en las 7 notas de la
 *      escala vs. fuera de ella. Resuelve la ambigüedad IV/V (p. ej. C vs G se
 *      distinguen sólo por F vs F♯).
 * Exporta decidirTono() para analizar-tonos.mjs y, ejecutado solo, imprime la tabla.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const raiz = path.resolve(aqui, '..', '..');
const staticDir = path.join(raiz, 'src', 'main', 'resources', 'static', 'musica');
const core = await import(pathToFileURL(path.join(staticDir, 'musica-core.js')).href);

const MAYOR = [0, 2, 4, 5, 7, 9, 11];

/** Proporción de energía del cromagrama dentro de la escala mayor de `tono`. */
export function ajusteEscala(croma, tono) {
  const k = core.notaAIndice(core.raizDeTono(tono));
  const tot = croma.reduce((a, b) => a + b, 0) || 1;
  return MAYOR.reduce((a, i) => a + croma[(k + i) % 12], 0) / tot;
}

/** Mayor relativa (Am → C). */
function mayorDe(tono) {
  return /m$/.test(tono) ? core.transponerTono(tono.replace(/m$/, ''), 3) : tono;
}

/**
 * @returns {{tono:string, estado:'coincide'|'diferente'|'revisar', motivo:string, ajustes:object}}
 */
export function decidirTono(hoja, analisis) {
  const croma = analisis.croma;
  const candidatos = [...new Set([hoja, analisis.tonoGrabacion, mayorDe(analisis.mayorRelativa || analisis.tonoDetectadoPerfil)])].filter(Boolean);
  const ajustes = Object.fromEntries(candidatos.map(t => [t, +ajusteEscala(croma, t).toFixed(4)]));
  const orden = [...candidatos].sort((a, b) => ajustes[b] - ajustes[a]);
  let mejor = orden[0];
  // Empate IV/V entre escalas: prevalece la correlación con la progresión de acordes.
  const tg = analisis.tonoGrabacion;
  if (tg && tg !== mejor && Math.abs(core.semitonosEntre(tg, mejor)) === 5 && ajustes[mejor] - ajustes[tg] < 0.01) mejor = tg;
  const margen = ajustes[mejor] - ajustes[hoja];
  if (core.semitonosEntre(hoja, mejor) === 0 || margen < 0.01) {
    return { tono: hoja, estado: 'coincide', motivo: 'La escala de la hoja explica el audio igual o mejor', ajustes };
  }
  // Votos a favor del mejor candidato
  const votos = [analisis.tonoGrabacion, mayorDe(analisis.mayorRelativa || '')]
    .filter(t => t && core.semitonosEntre(t, mejor) === 0).length;
  if (margen >= 0.03 && votos >= 1) {
    return { tono: mejor, estado: 'diferente', motivo: `La escala de ${mejor} explica mejor el audio (+${(margen * 100).toFixed(1)}%)`, ajustes };
  }
  return { tono: hoja, estado: 'revisar', motivo: `Indicios de ${mejor} pero sin suficiente certeza (+${(margen * 100).toFixed(1)}%)`, ajustes };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const mediaDir = process.env.MUSICA_MEDIA_DIR || path.join(raiz, 'musica-media');
  const cat = JSON.parse(fs.readFileSync(path.join(staticDir, 'canciones.json'), 'utf8'));
  for (const c of cat.canciones) {
    const f = path.join(mediaDir, c.id, 'analisis.json');
    if (!fs.existsSync(f)) continue;
    const a = JSON.parse(fs.readFileSync(f, 'utf8'));
    const d = decidirTono(c.tono, a);
    console.log(`${c.id.padEnd(32)} hoja ${c.tono.padEnd(3)} → ${d.tono.padEnd(3)} [${d.estado}] ${d.motivo} ${JSON.stringify(d.ajustes)}`);
  }
}

