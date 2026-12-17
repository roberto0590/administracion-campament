/*
 * musica-core.js — Utilidades musicales compartidas (navegador y Node).
 *  - Teoría: notas, tonalidades, análisis y transposición de acordes.
 *  - Parser de líneas estilo ChordPro: "[G]Santo por [D]siempre".
 *  - Análisis de audio: cromagrama (FFT) + detección de tonalidad
 *    (perfiles Krumhansl-Kessler / Temperley) y comparación contra los
 *    acordes de la hoja para validar el tono de una grabación.
 */

export const NOTAS_SOSTENIDOS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const NOTAS_BEMOLES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const NOMBRES_LATINOS = { C: 'Do', D: 'Re', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };

/** Tonalidades mayores tal como las escribe un músico (como en las hojas). */
export const TONALIDADES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const TONOS_CON_BEMOLES = new Set(['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Cb', 'Dm', 'Gm', 'Cm', 'Fm', 'Bbm', 'Ebm']);

const VALOR_NOTA = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** Convierte "Bb", "C#", "Eb" en clase de altura 0..11 (o null). */
export function notaAIndice(nota) {
  if (!nota) return null;
  const m = /^([A-Ga-g])([#b♯♭]*)$/.exec(nota.trim());
  if (!m) return null;
  let v = VALOR_NOTA[m[1].toUpperCase()];
  for (const ch of m[2]) v += (ch === '#' || ch === '♯') ? 1 : -1;
  return ((v % 12) + 12) % 12;
}

export function usaBemoles(tono) {
  if (!tono) return false;
  const t = tono.replace('♭', 'b').replace('♯', '#');
  if (TONOS_CON_BEMOLES.has(t)) return true;
  return /^[A-G]b/.test(t);
}

export function indiceANota(i, bemoles) {
  const n = ((i % 12) + 12) % 12;
  return (bemoles ? NOTAS_BEMOLES : NOTAS_SOSTENIDOS)[n];
}

/** Nombre de tonalidad "bonito" para un índice (usa la ortografía habitual). */
export function nombreTonalidad(i, menor = false) {
  const n = ((i % 12) + 12) % 12;
  if (menor) {
    const m = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'][n];
    return m + 'm';
  }
  return TONALIDADES[n];
}

export function nombreLatino(tono) {
  if (!tono) return '';
  const m = /^([A-G])([#b]?)(m?)$/.exec(tono);
  if (!m) return tono;
  const alt = m[2] === '#' ? '♯' : m[2] === 'b' ? '♭' : '';
  return NOMBRES_LATINOS[m[1]] + alt + (m[3] ? ' menor' : ' mayor');
}

export function bonito(acorde) {
  return String(acorde).replace(/([A-G])b/g, '$1♭').replace(/([A-G])#/g, '$1♯');
}

/** Distancia en semitonos (−5..+6) para ir de un tono a otro por el camino más corto. */
export function semitonosEntre(tonoOrigen, tonoDestino) {
  const a = notaAIndice(raizDeTono(tonoOrigen));
  const b = notaAIndice(raizDeTono(tonoDestino));
  if (a == null || b == null) return 0;
  let d = ((b - a) % 12 + 12) % 12;
  if (d > 6) d -= 12;
  return d;
}

export function raizDeTono(tono) {
  const m = /^([A-G][#b]?)/.exec(tono || '');
  return m ? m[1] : null;
}

export function transponerTono(tono, semitonos) {
  const r = raizDeTono(tono);
  const i = notaAIndice(r);
  if (i == null) return tono;
  const menor = /m$/.test(tono);
  return nombreTonalidad(i + semitonos, menor);
}

const RE_ACORDE = /^([A-G](?:#|b)?)([^/\s]*)(?:\/([A-G](?:#|b)?))?$/;

export function esAcorde(token) {
  return RE_ACORDE.test(token);
}

/** Transpone un acorde ("F#m7", "Bb/D", "Ebadd4", "Gsus2/B"). */
export function transponerAcorde(acorde, semitonos, bemoles) {
  const m = RE_ACORDE.exec(acorde);
  if (!m) return acorde;
  const raiz = indiceANota(notaAIndice(m[1]) + semitonos, bemoles);
  const bajo = m[3] ? '/' + indiceANota(notaAIndice(m[3]) + semitonos, bemoles) : '';
  return raiz + m[2] + bajo;
}

/** Notas (clases de altura) que componen un acorde, para análisis armónico. */
export function notasDelAcorde(acorde) {
  const m = RE_ACORDE.exec(acorde);
  if (!m) return [];
  const r = notaAIndice(m[1]);
  const q = m[2] || '';
  const out = new Set([r]);
  const menor = /^m(?!aj)/.test(q);
  const sus2 = /sus2|^2$|^5$/.test(q) && !/sus4/.test(q);
  const sus4 = /sus4|sus(?!2)/.test(q);
  if (/^5$/.test(q)) { out.add(r + 7); }
  else {
    if (sus2) out.add(r + 2); else if (sus4) out.add(r + 5); else out.add(r + (menor ? 3 : 4));
    out.add(r + (/dim|°/.test(q) ? 6 : 7));
  }
  if (/maj7|maj9|ma7/.test(q)) out.add(r + 11);
  else if (/7|9|11|13/.test(q)) out.add(r + 10);
  if (/(add)?9|maj9|(?<!sus)2/.test(q)) out.add(r + 2);
  if (/add4/.test(q)) out.add(r + 5);
  if (/6/.test(q)) out.add(r + 9);
  if (m[3]) out.add(notaAIndice(m[3]));
  return [...out].map(v => ((v % 12) + 12) % 12);
}

/** Separa "[G]Santo por [D]siempre" en segmentos {acorde, texto}. */
export function parsearLinea(linea) {
  const segs = [];
  const re = /\[([^\]]+)\]/g;
  let ultimo = 0, acordeActual = null, m;
  while ((m = re.exec(linea)) !== null) {
    const texto = linea.slice(ultimo, m.index);
    if (texto.length || acordeActual !== null) segs.push({ acorde: acordeActual, texto });
    acordeActual = m[1];
    ultimo = re.lastIndex;
  }
  segs.push({ acorde: acordeActual, texto: linea.slice(ultimo) });
  return segs.filter((s, i) => !(i === 0 && s.acorde === null && s.texto === ''));
}

/** Una línea es "instrumental" si fuera de los acordes sólo hay barras, guiones, % o repeticiones. */
export function esLineaInstrumental(linea) {
  const resto = linea.replace(/\[[^\]]+\]/g, '').replace(/[|:\-–%()\s]|x\d+/gi, '');
  return resto.length === 0;
}

export function acordesDeCancion(cancion) {
  const lista = [];
  for (const s of cancion.secciones || []) for (const l of s.lineas || []) {
    const re = /\[([^\]]+)\]/g; let m;
    while ((m = re.exec(l)) !== null) if (esAcorde(m[1])) lista.push(m[1]);
  }
  return lista;
}

/** Perfil de clases de altura (12) ponderado según los acordes de la hoja. */
export function perfilArmonicoDeCancion(cancion) {
  const p = new Array(12).fill(0);
  for (const a of acordesDeCancion(cancion)) {
    const notas = notasDelAcorde(a);
    const raiz = notaAIndice(RE_ACORDE.exec(a)[1]);
    for (const n of notas) p[n] += n === raiz ? 1.5 : 1;
  }
  return normalizar(p);
}

/* ───────────────────────── Análisis de audio ───────────────────────── */

function normalizar(v) {
  const s = Math.sqrt(v.reduce((a, b) => a + b * b, 0)) || 1;
  return v.map(x => x / s);
}

function correlacion(a, b) {
  const n = a.length;
  const ma = a.reduce((x, y) => x + y, 0) / n, mb = b.reduce((x, y) => x + y, 0) / n;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; num += x * y; da += x * x; db += y * y; }
  return num / (Math.sqrt(da * db) || 1);
}

function rotar(perfil, k) {
  const out = new Array(12);
  for (let i = 0; i < 12; i++) out[(i + k) % 12] = perfil[i];
  return out;
}

// Perfiles de tonalidad (Krumhansl-Kessler y Temperley-Kostka-Payne), se promedian.
const KK_MAYOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const KK_MENOR = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
const TKP_MAYOR = [0.748, 0.060, 0.488, 0.082, 0.670, 0.460, 0.096, 0.715, 0.104, 0.366, 0.057, 0.400];
const TKP_MENOR = [0.712, 0.084, 0.474, 0.618, 0.049, 0.460, 0.105, 0.747, 0.404, 0.067, 0.133, 0.330];

/** FFT radix-2 in-place (re, im: Float64Array de tamaño potencia de 2). */
export function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        const ncr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = ncr;
      }
    }
  }
}

/**
 * Cromagrama global de una señal mono.
 * Usa FFT de 8192 muestras, rango 60 Hz–2.5 kHz, compresión logarítmica
 * y estimación de afinación (por si la grabación no está en A=440).
 */
export function cromagrama(muestras, sampleRate, onProgreso) {
  const N = 8192, hop = 4096;
  const ventana = new Float64Array(N);
  for (let i = 0; i < N; i++) ventana[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (N - 1));
  const re = new Float64Array(N), im = new Float64Array(N);
  const kMin = Math.ceil(60 * N / sampleRate), kMax = Math.floor(2500 * N / sampleRate);
  // Primer paso: histograma de desafinación en centésimas (bins de 10 cents).
  const histCents = new Float64Array(10);
  const espectros = [];
  const totalFrames = Math.max(1, Math.floor((muestras.length - N) / hop));
  const paso = Math.max(1, Math.floor(totalFrames / 1500)); // máximo ~1500 cuadros analizados
  for (let f = 0; f < totalFrames; f += paso) {
    const off = f * hop;
    for (let i = 0; i < N; i++) { re[i] = (muestras[off + i] || 0) * ventana[i]; im[i] = 0; }
    fft(re, im);
    const mag = new Float32Array(kMax + 2);
    let energia = 0;
    for (let k = kMin; k <= kMax + 1; k++) { mag[k] = Math.sqrt(re[k] * re[k] + im[k] * im[k]); energia += mag[k]; }
    if (energia < 1e-3) continue;
    for (let k = kMin + 1; k < kMax; k++) {
      if (mag[k] > mag[k - 1] && mag[k] >= mag[k + 1] && mag[k] > energia / (kMax - kMin) * 4) {
        const a = mag[k - 1], b = mag[k], c = mag[k + 1];
        const delta = 0.5 * (a - c) / (a - 2 * b + c || 1);
        const freq = (k + delta) * sampleRate / N;
        const midi = 69 + 12 * Math.log2(freq / 440);
        const cents = (midi - Math.round(midi)) * 100; // -50..50
        histCents[Math.min(9, Math.floor((cents + 50) / 10))] += Math.log1p(b);
      }
    }
    espectros.push(mag);
    if (onProgreso && espectros.length % 100 === 0) onProgreso(0.5 * f / totalFrames);
  }
  let mejor = 0;
  for (let i = 1; i < 10; i++) if (histCents[i] > histCents[mejor]) mejor = i;
  const afinacionCents = (mejor * 10 + 5) - 50;
  // Segundo paso: acumular croma corrigiendo la afinación.
  const croma = new Float64Array(12);
  const refHz = 440 * Math.pow(2, afinacionCents / 1200);
  espectros.forEach((mag, idx) => {
    const c = new Float64Array(12);
    for (let k = kMin; k <= kMax; k++) {
      if (!mag[k]) continue;
      const freq = k * sampleRate / N;
      const midi = 69 + 12 * Math.log2(freq / refHz);
      const pc = ((Math.round(midi) % 12) + 12) % 12;
      const peso = 1 - Math.min(1, Math.abs(midi - Math.round(midi)) * 2); // favorece bins centrados
      c[pc] += Math.log1p(mag[k] * 10) * peso;
    }
    const s = c.reduce((a, b) => a + b, 0) || 1;
    for (let i = 0; i < 12; i++) croma[i] += c[i] / s;
    if (onProgreso && idx % 100 === 0) onProgreso(0.5 + 0.5 * idx / espectros.length);
  });
  return { croma: normalizar([...croma]), afinacionCents };
}

/** Tonalidad más probable de un cromagrama. */
export function detectarTonalidad(croma) {
  const candidatos = [];
  for (let k = 0; k < 12; k++) {
    const may = (correlacion(croma, rotar(KK_MAYOR, k)) + correlacion(croma, rotar(TKP_MAYOR, k))) / 2;
    const men = (correlacion(croma, rotar(KK_MENOR, k)) + correlacion(croma, rotar(TKP_MENOR, k))) / 2;
    candidatos.push({ tono: nombreTonalidad(k), indice: k, menor: false, score: may });
    candidatos.push({ tono: nombreTonalidad(k, true), indice: k, menor: true, score: men });
  }
  candidatos.sort((a, b) => b.score - a.score);
  const top = candidatos[0];
  // Para alabanza se trabaja con la tonalidad mayor relativa.
  const mayorRelativa = top.menor ? nombreTonalidad(top.indice + 3) : top.tono;
  return { ...top, mayorRelativa, candidatos: candidatos.slice(0, 5) };
}

/**
 * Compara el audio contra la armonía de la hoja: prueba las 12 transposiciones
 * del perfil de acordes y devuelve cuántos semitonos está la grabación respecto
 * a la hoja (0 = mismo tono).
 */
export function compararConHoja(croma, cancion) {
  const perfil = perfilArmonicoDeCancion(cancion);
  const res = [];
  for (let k = 0; k < 12; k++) res.push({ semitonos: k > 6 ? k - 12 : k, score: correlacion(croma, rotar(perfil, k)) });
  res.sort((a, b) => b.score - a.score);
  const mejor = res[0];
  return {
    semitonos: mejor.semitonos,
    confianza: +(mejor.score - res[1].score).toFixed(3),
    score: +mejor.score.toFixed(3),
    tonoGrabacion: transponerTono(cancion.tono, mejor.semitonos),
    ranking: res.slice(0, 3)
  };
}

