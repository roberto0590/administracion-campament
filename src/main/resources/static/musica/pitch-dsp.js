/*
 * pitch-dsp.js — Núcleo DSP del cambio de tono (compartido por el AudioWorklet
 * y por la alternativa ScriptProcessor cuando la página no está en HTTPS).
 * Phase vocoder con bloqueo de fase por picos (Laroche & Dolson).
 */
(function (g) {
const N = 4096, HOP = 1024, LAT = N - HOP;
const TWO_PI = Math.PI * 2;

function crearFFT(n) {
  const rev = new Uint32Array(n);
  const bits = Math.log2(n);
  for (let i = 0; i < n; i++) {
    let r = 0;
    for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
    rev[i] = r;
  }
  const cos = new Float64Array(n / 2), sin = new Float64Array(n / 2);
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(TWO_PI * i / n); sin[i] = Math.sin(TWO_PI * i / n); }
  return function fft(re, im, inversa) {
    for (let i = 0; i < n; i++) {
      const j = rev[i];
      if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
    }
    const s = inversa ? 1 : -1;
    for (let len = 2; len <= n; len <<= 1) {
      const half = len >> 1, paso = n / len;
      for (let i = 0; i < n; i += len) {
        for (let k = 0; k < half; k++) {
          const wr = cos[k * paso], wi = s * sin[k * paso];
          const a = i + k, b = a + half;
          const tr = re[b] * wr - im[b] * wi, ti = re[b] * wi + im[b] * wr;
          re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        }
      }
    }
  };
}

const fft = crearFFT(N);
const VENTANA = new Float64Array(N);
for (let i = 0; i < N; i++) VENTANA[i] = 0.5 - 0.5 * Math.cos(TWO_PI * i / N);
// Hann² con solapamiento 4 suma 1.5 → normalización de salida.
const ESCALA_OLA = 1 / (1.5 * N);
const BINS = N / 2 + 1;
const AVANCE = TWO_PI * HOP / N; // avance de fase esperado por bin

class Canal {
  constructor() {
    this.inFifo = new Float64Array(N);
    this.outFifo = new Float64Array(N);
    this.acum = new Float64Array(2 * N);
    this.re = new Float64Array(N);
    this.im = new Float64Array(N);
    this.mag = new Float64Array(BINS);
    this.fase = new Float64Array(BINS);
    this.faseAnt = new Float64Array(BINS);
    this.faseSint = new Float64Array(BINS);
    this.yRe = new Float64Array(BINS);
    this.yIm = new Float64Array(BINS);
    this.picos = new Int32Array(BINS);
    this.rover = LAT;
  }

  reset() {
    this.inFifo.fill(0); this.outFifo.fill(0); this.acum.fill(0);
    this.faseAnt.fill(0); this.faseSint.fill(0); this.rover = LAT;
  }

  procesar(entrada, salida, ratio) {
    for (let i = 0; i < entrada.length; i++) {
      this.inFifo[this.rover] = entrada[i];
      salida[i] = this.outFifo[this.rover - LAT];
      this.rover++;
      if (this.rover >= N) {
        this.rover = LAT;
        this.cuadro(ratio);
      }
    }
  }

  cuadro(ratio) {
    const { re, im, mag, fase, faseAnt, faseSint, yRe, yIm, picos } = this;
    for (let i = 0; i < N; i++) { re[i] = this.inFifo[i] * VENTANA[i]; im[i] = 0; }
    fft(re, im, false);
    for (let k = 0; k < BINS; k++) {
      mag[k] = Math.hypot(re[k], im[k]);
      fase[k] = Math.atan2(im[k], re[k]);
      yRe[k] = 0; yIm[k] = 0;
    }
    // 1) Detección de picos (máximo local en ±2 bins).
    let np = 0;
    for (let k = 2; k < BINS - 2; k++) {
      const m = mag[k];
      if (m > 1e-9 && m > mag[k - 1] && m >= mag[k + 1] && m > mag[k - 2] && m >= mag[k + 2]) picos[np++] = k;
    }
    // 2) Para cada pico: frecuencia verdadera, nuevo bin y fase sintetizada;
    //    se mueve toda su región de influencia con la misma rotación de fase.
    for (let p = 0; p < np; p++) {
      const k = picos[p];
      const ini = p === 0 ? 0 : ((picos[p - 1] + k) >> 1) + 1;
      const fin = p === np - 1 ? BINS - 1 : (k + picos[p + 1]) >> 1;
      let d = fase[k] - faseAnt[k] - k * AVANCE;
      d -= TWO_PI * Math.round(d / TWO_PI);
      const frecVerdadera = k + d / AVANCE; // en bins
      const destino = Math.round(k * ratio);
      if (destino <= 0 || destino >= BINS) continue;
      const fasePico = faseSint[destino] + frecVerdadera * ratio * AVANCE;
      const rot = fasePico - fase[k];
      for (let j = ini; j <= fin; j++) {
        const t = j + destino - k;
        if (t < 0 || t >= BINS) continue;
        const f = fase[j] + rot;
        yRe[t] += mag[j] * Math.cos(f);
        yIm[t] += mag[j] * Math.sin(f);
      }
      faseSint[destino] = fasePico;
    }
    // Las fases sintetizadas de bins sin pico se mantienen con el avance nominal.
    for (let k = 0; k < BINS; k++) {
      faseAnt[k] = fase[k];
      if (yRe[k] === 0 && yIm[k] === 0) faseSint[k] += k * AVANCE;
      else faseSint[k] = Math.atan2(yIm[k], yRe[k]);
    }
    // 3) Espectro hermítico + IFFT + ventana de síntesis + solapamiento.
    for (let k = 0; k < BINS; k++) { re[k] = yRe[k]; im[k] = yIm[k]; }
    for (let k = BINS; k < N; k++) { re[k] = yRe[N - k]; im[k] = -yIm[N - k]; }
    fft(re, im, true);
    const acum = this.acum;
    for (let i = 0; i < N; i++) acum[i] += re[i] * VENTANA[i] * ESCALA_OLA;
    for (let i = 0; i < HOP; i++) this.outFifo[i] = acum[i];
    acum.copyWithin(0, HOP, 2 * N);
    acum.fill(0, 2 * N - HOP);
    this.inFifo.copyWithin(0, HOP, N);
  }
}

g.PitchDSP = { Canal, N, HOP };
})(typeof globalThis !== 'undefined' ? globalThis : self);
