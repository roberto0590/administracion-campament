/*
 * pitch-shifter-worklet.js — AudioWorklet de cambio de tono sin alterar el tempo.
 * Requiere cargar antes pitch-dsp.js en el mismo AudioWorkletGlobalScope.
 * Mensajes: port.postMessage({ semitonos: -6..6 })
 */
const { Canal } = globalThis.PitchDSP;

class PitchShifter extends AudioWorkletProcessor {
  constructor() {
    super();
    this.ratio = 1;
    this.canales = [new Canal(), new Canal()];
    this.port.onmessage = (e) => {
      if (typeof e.data?.semitonos === 'number') {
        const r = Math.pow(2, e.data.semitonos / 12);
        if (r !== this.ratio) { this.ratio = r; this.canales.forEach(c => c.reset()); }
      }
    };
  }

  process(inputs, outputs) {
    const entrada = inputs[0], salida = outputs[0];
    if (!entrada || entrada.length === 0) return true;
    for (let c = 0; c < salida.length; c++) {
      const src = entrada[Math.min(c, entrada.length - 1)];
      if (this.ratio === 1) salida[c].set(src);
      else this.canales[c % 2].procesar(src, salida[c], this.ratio);
    }
    return true;
  }
}

registerProcessor('pitch-shifter', PitchShifter);

