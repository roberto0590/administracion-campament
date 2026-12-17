/*
 * Analiza el tono real de cada grabación descargada y lo compara con la hoja de acordes.
 * También genera musica-media/manifest.json (audio original + pistas separadas disponibles).
 *
 * Uso:  node tools/musica/analizar-tonos.mjs [--ffmpeg C:\ruta\ffmpeg.exe] [--solo id1,id2]
 */
import fs from 'fs';
import path from 'path';
import os from 'os';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { decidirTono } from './decidir-tonos.mjs';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const raiz = path.resolve(aqui, '..', '..');
const staticDir = path.join(raiz, 'src', 'main', 'resources', 'static', 'musica');
const mediaDir = process.env.MUSICA_MEDIA_DIR || path.join(raiz, 'musica-media');

const argv = process.argv.slice(2);
const opt = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
const ffmpeg = opt('--ffmpeg') || [path.join(os.homedir(), 'tools', 'musica', 'ffmpeg.exe'), 'ffmpeg'].find(p => p === 'ffmpeg' || fs.existsSync(p));
const solo = (opt('--solo') || '').split(',').filter(Boolean);

const coreSrc = fs.readFileSync(path.join(staticDir, 'musica-core.js'), 'utf8');
const core = await import('data:text/javascript;base64,' + Buffer.from(coreSrc).toString('base64'));
const catalogo = JSON.parse(fs.readFileSync(path.join(staticDir, 'canciones.json'), 'utf8'));

const SR = 11025;
function decodificar(archivo) {
  return new Promise((resolve, reject) => {
    const p = spawn(ffmpeg, ['-v', 'error', '-i', archivo, '-ac', '1', '-ar', String(SR), '-f', 'f32le', 'pipe:1']);
    const partes = [];
    p.stdout.on('data', d => partes.push(d));
    p.stderr.on('data', d => process.stderr.write(d));
    p.on('error', reject);
    p.on('close', code => {
      if (code !== 0) return reject(new Error('ffmpeg salió con código ' + code));
      const buf = Buffer.concat(partes);
      resolve(new Float32Array(buf.buffer, buf.byteOffset, Math.floor(buf.length / 4)));
    });
  });
}

const STEMS = ['vocals', 'drums', 'bass', 'guitar', 'piano', 'other'];
const manifest = { generado: new Date().toISOString(), canciones: {} };
const filas = [];

for (const c of catalogo.canciones) {
  const dir = path.join(mediaDir, c.id);
  const original = path.join(dir, 'original.mp3');
  if (!fs.existsSync(original)) continue;
  const entrada = { original: `${c.id}/original.mp3`, stems: {} };
  for (const s of STEMS) if (fs.existsSync(path.join(dir, 'stems', s + '.mp3'))) entrada.stems[s] = `${c.id}/stems/${s}.mp3`;
  // Hojas de acordes descargables (formato original, una por tonalidad) — ver generar-hojas.py
  const indiceHojas = path.join(dir, 'acordes', 'indice.json');
  if (fs.existsSync(indiceHojas)) entrada.acordes = JSON.parse(fs.readFileSync(indiceHojas, 'utf8'));

  const archivoAnalisis = path.join(dir, 'analisis.json');
  let analisis = fs.existsSync(archivoAnalisis) ? JSON.parse(fs.readFileSync(archivoAnalisis, 'utf8')) : null;
  if (!analisis || solo.includes(c.id) || analisis.tonoHoja !== c.tono) {
    process.stdout.write(`Analizando ${c.id}… `);
    const muestras = await decodificar(original);
    const { croma, afinacionCents } = core.cromagrama(muestras, SR);
    const det = core.detectarTonalidad(croma);
    const hoja = core.compararConHoja(croma, c);
    analisis = {
      tonoHoja: c.tono,
      tonoDetectadoPerfil: det.tono,
      mayorRelativa: det.mayorRelativa,
      tonoGrabacion: hoja.tonoGrabacion,
      semitonosVsHoja: hoja.semitonos,
      confianza: hoja.confianza,
      afinacionCents,
      duracionSeg: Math.round(muestras.length / SR),
      croma: croma.map(v => +v.toFixed(4)),
      fecha: new Date().toISOString()
    };
    fs.writeFileSync(archivoAnalisis, JSON.stringify(analisis, null, 2));
    console.log(`hoja ${c.tono} → grabación ${analisis.tonoGrabacion} (perfil: ${det.tono}, Δ ${hoja.semitonos}, conf ${hoja.confianza})`);
  }
  const decision = decidirTono(c.tono, analisis);
  entrada.tonoGrabacion = decision.tono;
  entrada.semitonosVsHoja = core.semitonosEntre(c.tono, decision.tono);
  entrada.verificacion = decision.estado;
  entrada.afinacionCents = analisis.afinacionCents;
  entrada.duracionSeg = analisis.duracionSeg;
  manifest.canciones[c.id] = entrada;
  const icono = { coincide: '✅ Coincide', diferente: '❌ Diferente', revisar: '⚠️ Revisar' }[decision.estado];
  filas.push(`| ${c.titulo} | ${c.tono} | ${decision.tono} | ${analisis.tonoGrabacion} | ${analisis.tonoDetectadoPerfil} | ${analisis.confianza} | ${icono} | ${decision.motivo} |`);
}

fs.mkdirSync(mediaDir, { recursive: true });
fs.writeFileSync(path.join(mediaDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
const reporte = `# Verificación de tonos (hoja vs. grabación de YouTube)\n\nGenerado: ${manifest.generado}\n\n` +
  `| Canción | Tono hoja | Tono decidido | Armonía | Perfil | Confianza | Estado | Motivo |\n|---|---|---|---|---|---|---|---|\n` +
  filas.join('\n') + '\n';
fs.writeFileSync(path.join(aqui, 'reporte-tonos.md'), reporte);
console.log('\n' + reporte);

