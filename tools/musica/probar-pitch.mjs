/*
 * Prueba rápida del núcleo de cambio de tono: genera una señal de 440 Hz,
 * la desplaza N semitonos y mide la frecuencia dominante resultante.
 * Uso: node tools/musica/probar-pitch.mjs
 */
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { fileURLToPath } from 'url';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const dspSrc = fs.readFileSync(path.join(aqui, '..', '..', 'src', 'main', 'resources', 'static', 'musica', 'pitch-dsp.js'), 'utf8');
const ctx = { Math, Float64Array, Int32Array, Uint32Array };
ctx.globalThis = ctx;
vm.runInNewContext(dspSrc, ctx);
const { Canal } = ctx.PitchDSP;

const SR = 44100, DUR = 2;
function frecuenciaDominante(x) {
  // DFT por búsqueda de 100..2000 Hz en pasos de 1 Hz sobre el último segundo.
  const seg = x.subarray(x.length - SR);
  let mejor = 0, fMejor = 0;
  for (let f = 100; f <= 2000; f++) {
    let re = 0, im = 0;
    for (let i = 0; i < seg.length; i += 2) { const a = 2 * Math.PI * f * i / SR; re += seg[i] * Math.cos(a); im += seg[i] * Math.sin(a); }
    const m = re * re + im * im;
    if (m > mejor) { mejor = m; fMejor = f; }
  }
  return fMejor;
}

let ok = true;
for (const st of [-5, -2, 0, 3, 7, 12]) {
  const entrada = new Float32Array(SR * DUR), salida = new Float32Array(SR * DUR);
  for (let i = 0; i < entrada.length; i++) entrada[i] = 0.5 * Math.sin(2 * Math.PI * 440 * i / SR) + 0.25 * Math.sin(2 * Math.PI * 660 * i / SR);
  const c = new Canal();
  const ratio = Math.pow(2, st / 12);
  for (let i = 0; i < entrada.length; i += 128) c.procesar(entrada.subarray(i, i + 128), salida.subarray(i, i + 128), ratio);
  const f = frecuenciaDominante(salida), esperado = 440 * ratio;
  const errCents = Math.abs(1200 * Math.log2(f / esperado));
  let pico = 0; for (const v of salida.subarray(SR)) pico = Math.max(pico, Math.abs(v));
  const bien = errCents < 15 && pico > 0.3 && pico < 1.2;
  ok &&= bien;
  console.log(`${st >= 0 ? '+' : ''}${st} st → ${f} Hz (esperado ${esperado.toFixed(1)}), error ${errCents.toFixed(1)} cents, pico ${pico.toFixed(2)} ${bien ? 'OK' : 'FALLA'}`);
}
process.exit(ok ? 0 : 1);

