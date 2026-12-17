/*
 * motor-audio.js — Reproductor multipista para músicos.
 *  - Cada pista (voces, batería, bajo, guitarra, piano, otros) es un <audio>
 *    conectado a un GainNode; todas se mezclan y pasan por UN solo
 *    procesador de cambio de tono (phase vocoder), así el tempo no cambia.
 *  - Usa AudioWorklet cuando la página está en contexto seguro (HTTPS/localhost)
 *    y ScriptProcessor como alternativa en HTTP.
 *  - Mantiene las pistas sincronizadas contra la pista maestra.
 */
export class MotorAudio {
  constructor(onEstado) {
    this.onEstado = onEstado || (() => {});
    this.ctx = null;
    this.shifter = null;
    this.modo = null;
    this.semitonos = 0;
    this.velocidad = 1;
    this.pistas = [];
    this.timerSync = null;
  }

  async _asegurarContexto() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC({ latencyHint: 'playback' });
    this.mezcla = this.ctx.createGain();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.volumen ?? 0.9;
    if (this.ctx.audioWorklet && window.isSecureContext) {
      try {
        await this.ctx.audioWorklet.addModule('musica/pitch-dsp.js');
        await this.ctx.audioWorklet.addModule('musica/pitch-shifter-worklet.js');
        this.shifter = new AudioWorkletNode(this.ctx, 'pitch-shifter', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] });
        this.modo = 'worklet';
      } catch (e) {
        console.warn('AudioWorklet no disponible, se usa ScriptProcessor', e);
      }
    }
    if (!this.shifter) {
      const { Canal } = window.PitchDSP;
      const canales = [new Canal(), new Canal()];
      const sp = this.ctx.createScriptProcessor(2048, 2, 2);
      sp.onaudioprocess = (ev) => {
        const ratio = Math.pow(2, this.semitonos / 12);
        for (let c = 0; c < 2; c++) {
          const ent = ev.inputBuffer.getChannelData(Math.min(c, ev.inputBuffer.numberOfChannels - 1));
          const sal = ev.outputBuffer.getChannelData(c);
          if (ratio === 1) sal.set(ent); else canales[c].procesar(ent, sal, ratio);
        }
      };
      sp._reset = () => canales.forEach(c => c.reset());
      this.shifter = sp;
      this.modo = 'script';
    }
    this.mezcla.connect(this.shifter);
    this.shifter.connect(this.master);
    this.master.connect(this.ctx.destination);
    this._enviarSemitonos();
  }

  /** pistas: [{ id, nombre, url }] — la primera es la maestra. */
  async cargar(pistas) {
    this.detener();
    await this._asegurarContexto();
    this.pistas = pistas.map(p => {
      const el = new Audio();
      el.preload = 'auto';
      el.src = p.url;
      if ('preservesPitch' in el) el.preservesPitch = true;
      el.playbackRate = this.velocidad;
      const fuente = this.ctx.createMediaElementSource(el);
      const gain = this.ctx.createGain();
      fuente.connect(gain).connect(this.mezcla);
      return { ...p, el, fuente, gain, vol: 1, mute: false, solo: false };
    });
    const maestra = this.pistas[0]?.el;
    if (!maestra) return;
    maestra.addEventListener('loadedmetadata', () => this.onEstado('meta'));
    maestra.addEventListener('timeupdate', () => this.onEstado('tiempo'));
    maestra.addEventListener('ended', () => { this.pausar(); this.onEstado('fin'); });
    maestra.addEventListener('waiting', () => this.onEstado('cargando'));
    maestra.addEventListener('playing', () => this.onEstado('reproduciendo'));
    maestra.addEventListener('error', () => this.onEstado('error'));
    this.pistas.forEach(p => p.el.addEventListener('error', () => this.onEstado('error', p)));
    this._aplicarGanancias();
  }

  get reproduciendo() { return !!this.pistas[0] && !this.pistas[0].el.paused; }
  get duracion() { return this.pistas[0]?.el.duration || 0; }
  get tiempo() { return this.pistas[0]?.el.currentTime || 0; }

  async reproducir() {
    if (!this.pistas.length) return;
    await this.ctx.resume();
    const t = this.tiempo;
    this.pistas.forEach(p => { p.el.currentTime = t; });
    await Promise.all(this.pistas.map(p => p.el.play().catch(e => console.warn(e))));
    clearInterval(this.timerSync);
    this.timerSync = setInterval(() => this._sincronizar(), 300);
    this.onEstado('reproduciendo');
  }

  pausar() {
    this.pistas.forEach(p => p.el.pause());
    clearInterval(this.timerSync);
    this.onEstado('pausa');
  }

  irA(seg) {
    this.pistas.forEach(p => { p.el.currentTime = seg; });
    this._resetDsp();
  }

  _sincronizar() {
    const m = this.pistas[0]?.el;
    if (!m || m.paused) return;
    for (let i = 1; i < this.pistas.length; i++) {
      const el = this.pistas[i].el;
      if (Math.abs(el.currentTime - m.currentTime) > 0.06) el.currentTime = m.currentTime;
      if (el.paused) el.play().catch(() => {});
    }
  }

  setSemitonos(n) {
    if (n === this.semitonos) return;
    this.semitonos = n;
    this._enviarSemitonos();
  }

  _enviarSemitonos() {
    if (this.modo === 'worklet') this.shifter.port.postMessage({ semitonos: this.semitonos });
    else this._resetDsp();
  }

  _resetDsp() {
    if (this.modo === 'script' && this.shifter?._reset) this.shifter._reset();
  }

  setVelocidad(v) {
    this.velocidad = v;
    this.pistas.forEach(p => { p.el.playbackRate = v; });
  }

  setVolumen(v) {
    this.volumen = v;
    if (this.master) this.master.gain.value = v;
  }

  setPista(id, cambios) {
    const p = this.pistas.find(x => x.id === id);
    if (!p) return;
    Object.assign(p, cambios);
    this._aplicarGanancias();
  }

  /** Activa/desactiva "solo" de una pista (exclusivo con clic normal). */
  alternarSolo(id) {
    const p = this.pistas.find(x => x.id === id);
    if (!p) return;
    p.solo = !p.solo;
    this._aplicarGanancias();
  }

  _aplicarGanancias() {
    const haySolo = this.pistas.some(p => p.solo);
    const t = this.ctx ? this.ctx.currentTime : 0;
    for (const p of this.pistas) {
      const g = haySolo ? (p.solo ? p.vol : 0) : (p.mute ? 0 : p.vol);
      p.gain.gain.setTargetAtTime(g, t, 0.02);
    }
  }

  detener() {
    clearInterval(this.timerSync);
    for (const p of this.pistas) {
      p.el.pause();
      p.el.removeAttribute('src');
      p.el.load();
      try { p.fuente.disconnect(); p.gain.disconnect(); } catch (_) { /* ya desconectado */ }
    }
    this.pistas = [];
    this._resetDsp();
  }
}

