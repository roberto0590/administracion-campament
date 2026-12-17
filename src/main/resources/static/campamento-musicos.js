/*
 * campamento-musicos.js — Sección pública para músicos (sin autenticación).
 * Letra + acordes, transposición profesional, capo, notación latina,
 * reproducción en el tono elegido y pistas por instrumento.
 */
import {
  TONALIDADES, notaAIndice, usaBemoles, semitonosEntre, raizDeTono, transponerTono,
  transponerAcorde, esAcorde, parsearLinea, esLineaInstrumental, nombreTonalidad, nombreLatino
} from './musica/musica-core.js';
import { MotorAudio } from './musica/motor-audio.js';

const $ = (id) => document.getElementById(id);
const baseUrl = () => window.location.href.replace(/\/campamento-[^/?#]*\.html.*$/, '');
const API = () => baseUrl() + '/v1/campamento/public/musica';

const INSTRUMENTOS = {
  vocals: { nombre: 'Voces', icono: '🎤' },
  drums: { nombre: 'Batería', icono: '🥁' },
  bass: { nombre: 'Bajo', icono: '🎸' },
  guitar: { nombre: 'Guitarra', icono: '🎸' },
  piano: { nombre: 'Piano / Teclado', icono: '🎹' },
  other: { nombre: 'Otros (pads, cuerdas)', icono: '🎻' },
  original: { nombre: 'Mezcla completa', icono: '🎧' }
};
const ORDEN_STEMS = ['vocals', 'drums', 'bass', 'guitar', 'piano', 'other'];
const LATINO = { C: 'Do', D: 'Re', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };

const estado = {
  catalogo: { servicios: [], canciones: [] },
  manifest: { canciones: {} },
  actual: null,
  destino: null,
  capo: 0,
  notacion: localStorage.getItem('mus.notacion') || 'americana',
  vista: 'todo',
  fs: +(localStorage.getItem('mus.fs') || 16),
  columnas: localStorage.getItem('mus.cols') || '1',
  modoAudio: localStorage.getItem('mus.modoAudio') || 'pistas'
};

const motor = new MotorAudio(onAudio);

/* ───────── Utilidades ───────── */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const fmtTiempo = (s) => !isFinite(s) ? '0:00' : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const esMenor = (t) => /m$/.test(t || '');

function nombreNota(n) {
  const b = n.replace(/b/g, '♭').replace(/#/g, '♯');
  if (estado.notacion !== 'latina') return b;
  return b.replace(/^([A-G])/, (m) => LATINO[m]);
}

/** Formatea un acorde según la notación elegida ("F#m7/C#" → "Fa♯m7/Do♯"). */
function fmtAcorde(a) {
  const m = /^([A-G](?:#|b)?)([^/]*)(?:\/([A-G](?:#|b)?))?$/.exec(a);
  if (!m) return a;
  return nombreNota(m[1]) + m[2] + (m[3] ? '/' + nombreNota(m[3]) : '');
}

function fmtTono(t) {
  if (!t) return '';
  const r = raizDeTono(t);
  return nombreNota(r) + (esMenor(t) ? 'm' : '');
}

/* ───────── Carga de datos ───────── */
async function iniciar() {
  try {
    estado.catalogo = await fetch('musica/canciones.json', { cache: 'no-cache' }).then(r => r.json());
  } catch (e) {
    $('listaCanciones').innerHTML = '<div class="empty">No se pudo cargar el catálogo de alabanzas.</div>';
    return;
  }
  try {
    const r = await fetch(API() + '/manifest', { cache: 'no-cache' });
    if (r.ok) estado.manifest = await r.json();
  } catch (_) { /* sin audios disponibles */ }

  const sel = $('filtroServicio');
  sel.innerHTML = '<option value="">Todos los servicios</option>' +
    estado.catalogo.servicios.map(s => `<option value="${esc(s.id)}">${esc(s.nombre)}</option>`).join('');
  $('capo').innerHTML = Array.from({ length: 10 }, (_, i) => `<option value="${i}">${i === 0 ? 'Sin capo' : 'Capo ' + i}</option>`).join('');
  $('notacion').value = estado.notacion;
  $('columnas').value = estado.columnas;
  aplicarFuente();
  enlazarEventos();
  renderLista();
  const id = decodeURIComponent(location.hash.slice(1));
  if (id && estado.catalogo.canciones.some(c => c.id === id)) seleccionar(id);
}

/* ───────── Lista ───────── */
function textoBusqueda(c) {
  if (!c._busq) {
    const letra = (c.secciones || []).flatMap(s => s.lineas || []).join(' ').replace(/\[[^\]]+\]/g, '');
    c._busq = norm([c.titulo, c.artista, letra].join(' '));
  }
  return c._busq;
}

function renderLista() {
  const q = norm($('buscar').value.trim());
  const filtro = $('filtroServicio').value;
  const canciones = estado.catalogo.canciones.filter(c =>
    (!filtro || (c.servicios || []).includes(filtro)) && (!q || textoBusqueda(c).includes(q)));
  $('totalCanciones').textContent = canciones.length;
  const grupos = estado.catalogo.servicios
    .filter(s => !filtro || s.id === filtro)
    .map(s => ({ s, items: canciones.filter(c => (filtro ? c.servicios.includes(s.id) : c.servicios?.[0] === s.id)) }))
    .filter(g => g.items.length);
  const sinServicio = canciones.filter(c => !(c.servicios || []).length);
  if (sinServicio.length) grupos.push({ s: { nombre: 'Otras' }, items: sinServicio });
  $('listaCanciones').innerHTML = grupos.length ? grupos.map(g => `
    <div class="grp-title">${esc(g.s.nombre)}</div>
    ${g.items.map(c => {
      const m = estado.manifest.canciones?.[c.id];
      const n = Object.keys(m?.stems || {}).length;
      const audio = m ? (n ? ` · 🎚 ${n} instrumentos` : ' · 🎧 audio') : '';
      const hoja = m?.acordes ? ` · 📄 ${m.acordes.formato === 'pdf' ? 'PDF' : 'imagen'}` : '';
      return `<div class="song-item ${estado.actual?.id === c.id ? 'active' : ''}" data-id="${esc(c.id)}">
        <div class="song-key">${esc(fmtTono(c.tono))}</div>
        <div class="song-info"><div class="song-name">${esc(c.titulo)}</div>
        <div class="song-meta">${esc(c.artista || '')}${audio}${hoja}</div></div></div>`;
    }).join('')}`).join('') : '<div class="empty">Sin resultados</div>';
}

/* ───────── Selección ───────── */
function seleccionar(id) {
  const c = estado.catalogo.canciones.find(x => x.id === id);
  if (!c) return;
  estado.actual = c;
  estado.destino = localStorage.getItem('mus.tono.' + c.id) || c.tono;
  estado.capo = 0;
  $('capo').value = '0';
  history.replaceState(null, '', '#' + encodeURIComponent(id));
  $('vacio').style.display = 'none';
  $('detalle').style.display = '';
  renderLista();
  renderEncabezado();
  renderTeclas();
  renderHoja();
  cargarAudio();
  if (window.innerWidth < 900) $('detalle').scrollIntoView({ behavior: 'smooth' });
}

function tonoGrabacion(c) {
  return estado.manifest.canciones?.[c.id]?.tonoGrabacion || null;
}

function renderEncabezado() {
  const c = estado.actual;
  const m = estado.manifest.canciones?.[c.id];
  $('titulo').textContent = c.titulo;
  $('artista').textContent = c.artista || '';
  const chips = [`<span class="badge badge-navy">Tono hoja: ${esc(fmtTono(c.tono))} · ${esc(nombreLatino(c.tono))}</span>`];
  if (c.bpm) chips.push(`<span class="badge badge-blue">${c.bpm} BPM</span>`);
  if (c.tonoHojaOriginal) {
    chips.push(`<span class="badge badge-gold" title="${esc(c.tonoVerificado || '')}">Corregido: la hoja original estaba en ${esc(fmtTono(c.tonoHojaOriginal))}</span>`);
  }
  if (c.compas) chips.push(`<span class="badge badge-blue">${esc(c.compas)}</span>`);
  if (m?.tonoGrabacion) {
    chips.push(m.verificacion === 'revisar'
      ? `<span class="badge badge-gold" title="El análisis de audio no fue concluyente">⚠ Tono por confirmar con la grabación</span>`
      : m.semitonosVsHoja === 0
      ? `<span class="badge badge-ok">✓ Coincide con la grabación</span>`
      : `<span class="badge badge-gold" title="Detectado por análisis de audio">Grabación en ${esc(fmtTono(m.tonoGrabacion))}</span>`);
  }
  (c.servicios || []).forEach(sid => {
    const s = estado.catalogo.servicios.find(x => x.id === sid);
    if (s) chips.push(`<span class="badge badge-muted">${esc(s.nombre)}</span>`);
  });
  $('chips').innerHTML = chips.join('');
  $('orden').innerHTML = c.orden ? `<b>Orden:</b> ${esc(c.orden)}` : '';
  $('orden').style.display = c.orden ? '' : 'none';
  const yt = $('lnkYoutube');
  yt.style.display = c.youtube ? '' : 'none';
  if (c.youtube) yt.href = c.youtube;
}

function renderTeclas() {
  const c = estado.actual;
  const menor = esMenor(c.tono);
  const iHoja = notaAIndice(raizDeTono(c.tono));
  const rec = tonoGrabacion(c);
  const iRec = rec ? notaAIndice(raizDeTono(rec)) : null;
  const iSel = notaAIndice(raizDeTono(estado.destino));
  const nombres = Array.from({ length: 12 }, (_, i) => menor ? nombreTonalidad(i, true) : TONALIDADES[i]);
  $('teclas').innerHTML = nombres.map((t, i) => `
    <button class="key-btn ${i === iHoja ? 'orig' : ''} ${i === iRec ? 'rec' : ''} ${i === iSel ? 'sel' : ''}" data-tono="${t}"
      title="${esc(nombreLatino(t))}">${esc(fmtTono(t))}</button>`).join('');
  const st = semitonosEntre(c.tono, estado.destino);
  $('valSemitonos').textContent = (st > 0 ? '+' : '') + st;
}

function cambiarTono(tono) {
  estado.destino = tono;
  localStorage.setItem('mus.tono.' + estado.actual.id, tono);
  renderTeclas();
  renderHoja();
  actualizarTonoAudio();
}

/* ───────── Hoja de acordes ───────── */
function renderHoja() {
  const c = estado.actual;
  const capo = estado.capo;
  const tonoForma = capo ? transponerTono(estado.destino, -capo) : estado.destino;
  const st = semitonosEntre(c.tono, tonoForma);
  const bemoles = usaBemoles(tonoForma);
  const tr = (a) => esAcorde(a) ? fmtAcorde(transponerAcorde(a, st, bemoles)) : a;

  let html = '';
  if (capo) {
    html += `<div class="alert alert-warn" style="margin:0 0 14px">Capo en traste ${capo}: toca las formas de <b>${esc(fmtTono(tonoForma))}</b> y sonará en <b>${esc(fmtTono(estado.destino))}</b>.</div>`;
  }
  for (const s of c.secciones || []) {
    html += `<div class="sec"><div class="sec-name">${esc(s.nombre)}${s.nota ? ` <span class="sec-note" style="color:#c7d2fe">${esc(s.nota)}</span>` : ''}</div>`;
    for (const l of s.lineas || []) html += esLineaInstrumental(l) ? lineaInstrumental(l, tr) : lineaLetra(l, tr);
    html += '</div>';
  }
  const hoja = $('hoja');
  hoja.innerHTML = html;
  hoja.classList.toggle('cols', estado.columnas === '2');
  hoja.classList.toggle('no-chords', estado.vista === 'letra');
  hoja.classList.toggle('no-lyrics', estado.vista === 'acordes');
  renderDocumento(tonoForma);
}

/* ───────── Documento original (PDF / imagen) transpuesto ───────── */
const urlMedia = (ruta) => API() + '/media/' + ruta.split('/').map(encodeURIComponent).join('/')
  + (estado.manifest.generado ? '?v=' + encodeURIComponent(estado.manifest.generado) : '');

/** URL que fuerza la descarga con el nombre y la extensión correctos (.pdf, .jpg, .mp3). */
const urlDescarga = (ruta, nombre) => {
  const u = urlMedia(ruta);
  return u + (u.includes('?') ? '&' : '?') + 'descargar=true&nombre=' + encodeURIComponent(nombre);
};

/** Tonalidad en la que está escrito el documento original (puede diferir del catálogo). */
function tonoDocumento(c) {
  return estado.manifest.canciones?.[c.id]?.acordes?.tonoDocumento || c.tonoHojaOriginal || c.tono;
}

function archivoDocumento(acordes, tono) {
  const i = notaAIndice(raizDeTono(tono));
  const clave = Object.keys(acordes.archivos || {}).find(k => notaAIndice(raizDeTono(k)) === i);
  return clave ? { tono: clave, ruta: acordes.archivos[clave] } : null;
}

function renderDocumento(tonoForma) {
  const c = estado.actual;
  const acordes = estado.manifest.canciones?.[c.id]?.acordes;
  const card = $('cardDocumento');
  const doc = acordes && archivoDocumento(acordes, tonoForma);
  card.style.display = doc ? '' : 'none';
  $('lnkAcordesHeader').style.display = doc ? '' : 'none';
  if (!doc) return;
  const url = urlMedia(doc.ruta);
  const tDoc = tonoDocumento(c);
  const st = semitonosEntre(tDoc, doc.tono);
  const ext = acordes.formato === 'pdf' ? 'PDF' : 'imagen';
  const nombreTono = (t) => t.replace('#', 's');
  $('docTono').textContent = 'En ' + fmtTono(doc.tono);
  $('lnkDocAbrir').href = url;
  for (const [id, texto] of [['lnkDocDescargar', `⬇ Descargar ${ext} en ${fmtTono(doc.tono)}`], ['lnkAcordesHeader', `⬇ Acordes ${ext} (${fmtTono(doc.tono)})`]]) {
    const a = $(id);
    const nombre = `${c.titulo} - acordes ${nombreTono(doc.tono)}.${acordes.formato}`;
    a.href = urlDescarga(doc.ruta, nombre);
    a.download = nombre;
    a.textContent = texto;
  }
  const orig = archivoDocumento(acordes, tDoc);
  const lo = $('lnkDocOriginal');
  lo.style.display = orig && st !== 0 ? '' : 'none';
  if (orig) {
    const nombre = acordes.documento || `${c.titulo}.${acordes.formato}`;
    lo.href = urlDescarga(orig.ruta, nombre);
    lo.download = nombre;
    lo.textContent = `⬇ Original (${fmtTono(tDoc)})`;
  }
  $('docInfo').innerHTML = st === 0
    ? `Documento original <b>${esc(acordes.documento || '')}</b>, escrito en <b>${esc(fmtTono(tDoc))}</b> (sin cambios).`
    : `Documento original <b>${esc(acordes.documento || '')}</b> escrito en <b>${esc(fmtTono(tDoc))}</b>; se muestra transpuesto ${st > 0 ? '+' : ''}${st} semitono${Math.abs(st) === 1 ? '' : 's'} a <b>${esc(fmtTono(doc.tono))}</b>${estado.capo ? ` (formas para capo ${estado.capo})` : ''}. Solo cambian los acordes; el resto del documento se conserva.`;
  if ($('docCuerpo').style.display !== 'none') pintarDocumento(url, acordes.formato);
}

function pintarDocumento(url, formato) {
  const vista = $('docVista');
  if (vista.dataset.url === url) return;
  vista.dataset.url = url;
  vista.innerHTML = formato === 'pdf'
    ? `<iframe src="${esc(url)}#view=FitH" title="Hoja de acordes"></iframe>`
    : `<img src="${esc(url)}" alt="Hoja de acordes" loading="lazy" />`;
}

function alternarDocumento() {
  const cuerpo = $('docCuerpo');
  const visible = cuerpo.style.display === 'none';
  cuerpo.style.display = visible ? '' : 'none';
  $('btnDocVer').textContent = visible ? 'Ocultar vista' : 'Ver aquí';
  localStorage.setItem('mus.doc', visible ? '1' : '0');
  if (visible) renderHoja();
}

function lineaInstrumental(l, tr) {
  const partes = l.split(/(\[[^\]]+\]|\|)/).filter(p => p.trim());
  return `<div class="ln inst">${partes.map(p => {
    if (p === '|') return '<span class="bar">|</span>';
    const m = /^\[([^\]]+)\]$/.exec(p);
    return m ? `<span class="chip">${esc(tr(m[1]))}</span>` : `<span class="rep">${esc(p.trim())}</span>`;
  }).join('')}</div>`;
}

function lineaLetra(l, tr) {
  const segs = parsearLinea(l);
  return `<div class="ln">${segs.map(s =>
    `<span class="seg"><span class="ch">${s.acorde ? esc(tr(s.acorde)) : ''}</span><span class="tx">${esc(s.texto || ' ')}</span></span>`
  ).join('')}</div>`;
}

function aplicarFuente() {
  document.documentElement.style.setProperty('--fs', estado.fs + 'px');
  $('valFs').textContent = estado.fs;
}

/* ───────── Audio ───────── */
function stemsDe(c) {
  const m = estado.manifest.canciones?.[c.id];
  return ORDEN_STEMS.filter(s => m?.stems?.[s]);
}

function pistasDe(c) {
  const m = estado.manifest.canciones?.[c.id];
  if (!m) return [];
  const stems = stemsDe(c);
  const mezcla = m.original ? [{ id: 'original', ...INSTRUMENTOS.original, ruta: m.original, url: urlMedia(m.original) }] : [];
  if (stems.length && (estado.modoAudio !== 'mezcla' || !mezcla.length)) {
    return stems.map(s => ({ id: s, ...INSTRUMENTOS[s], ruta: m.stems[s], url: urlMedia(m.stems[s]) }));
  }
  return mezcla;
}

function renderModoAudio() {
  const c = estado.actual;
  const m = estado.manifest.canciones?.[c.id];
  const ambos = stemsDe(c).length && m?.original;
  const sel = $('modoAudio');
  sel.style.display = ambos ? '' : 'none';
  sel.querySelectorAll('[data-modo]').forEach(b => b.classList.toggle('on', b.dataset.modo === estado.modoAudio));
}

async function cambiarModoAudio(modo) {
  if (modo === estado.modoAudio) return;
  const t = motor.tiempo, sonaba = motor.reproduciendo;
  estado.modoAudio = modo;
  localStorage.setItem('mus.modoAudio', modo);
  await cargarAudio();
  if (t) motor.irA(t);
  if (sonaba) motor.reproducir();
}

async function cargarAudio() {
  const c = estado.actual;
  renderModoAudio();
  const pistas = pistasDe(c);
  $('btnPlay').textContent = '▶';
  $('seek').value = 0;
  $('tiempo').textContent = '0:00 / 0:00';
  if (!pistas.length) {
    motor.detener();
    $('btnPlay').disabled = true;
    $('seek').disabled = true;
    $('mezclador').innerHTML = '';
    setEstadoAudio('Sin audio', 'badge-muted');
    mostrarInfo(c.youtube
      ? 'Aún no hay audio descargado para esta alabanza. Puedes escucharla en YouTube (en su tono original).'
      : 'No hay audio disponible para esta alabanza.');
    return;
  }
  setEstadoAudio('Cargando…', 'badge-gold');
  await motor.cargar(pistas);
  $('btnPlay').disabled = false;
  $('seek').disabled = false;
  renderMezclador(pistas);
  actualizarTonoAudio();
}

function renderMezclador(pistas) {
  const unica = pistas.length === 1;
  const id = estado.actual.id;
  $('mezclador').innerHTML = pistas.map(p => `
    <div class="track" data-pista="${p.id}">
      <div class="track-name">${p.icono} ${esc(p.nombre)}
        <a class="track-dl" href="${esc(urlDescarga(p.ruta, `${estado.actual.titulo} - ${p.nombre}.mp3`))}" download="${esc(id + '-' + p.id)}.mp3" title="Descargar pista (tono original de la grabación)">⬇</a></div>
      ${unica ? '' : `<div class="track-btns">
        <button class="btn btn-secondary btn-sm" data-accion="mute" title="Silenciar">Silenciar</button>
        <button class="btn btn-secondary btn-sm" data-accion="solo" title="Escuchar solo este instrumento">Solo</button>
      </div>`}
      <input type="range" min="0" max="150" value="100" data-accion="vol" title="Volumen de la pista" />
    </div>`).join('');
  if (unica && !stemsDe(estado.actual).length) {
    $('mezclador').insertAdjacentHTML('beforeend', `<div class="track" style="grid-column:span 2;background:#fff;border-style:dashed">
      <div class="track-name">🎚 Pistas por instrumento</div>
      <div style="font-size:12px;color:var(--muted)">Esta alabanza aún no tiene los instrumentos separados. Ejecuta <code>tools/musica/separar-instrumentos.ps1</code> para generarlos.</div></div>`);
  }
}

function actualizarMezclador() {
  for (const p of motor.pistas) {
    const el = document.querySelector(`.track[data-pista="${p.id}"]`);
    if (!el) continue;
    el.classList.toggle('muted', p.mute);
    el.classList.toggle('solo', p.solo);
    el.querySelector('[data-accion="mute"]')?.classList.toggle('on', p.mute);
    el.querySelector('[data-accion="solo"]')?.classList.toggle('on', p.solo);
  }
}

function actualizarTonoAudio() {
  const c = estado.actual;
  if (!motor.pistas.length) return;
  const rec = tonoGrabacion(c) || c.tono;
  const st = semitonosEntre(rec, estado.destino);
  motor.setSemitonos(st);
  const desc = st === 0
    ? `Escuchas la grabación en su tono original (<b>${esc(fmtTono(rec))}</b>).`
    : `La grabación está en <b>${esc(fmtTono(rec))}</b>; se reproduce ${st > 0 ? 'subida' : 'bajada'} <b>${Math.abs(st)}</b> semitono${Math.abs(st) === 1 ? '' : 's'} para sonar en <b>${esc(fmtTono(estado.destino))}</b> (sin cambiar la velocidad).`;
  const aviso = tonoGrabacion(c) && semitonosEntre(c.tono, rec) !== 0
    ? ` <br>⚠️ El análisis indica que la grabación no está en el tono de la hoja (${esc(fmtTono(c.tono))}); el audio se ajusta automáticamente.` : '';
  const modo = motor.modo === 'script' ? '<br><small>Modo compatible (HTTP). En HTTPS se usa el procesador de audio de alto rendimiento.</small>' : '';
  mostrarInfo(desc + aviso + modo);
}

function mostrarInfo(html) {
  const el = $('infoAudio');
  el.innerHTML = html;
  el.style.display = html ? '' : 'none';
}

function setEstadoAudio(txt, cls) {
  const el = $('estadoAudio');
  el.textContent = txt;
  el.className = 'badge ' + cls;
}

function onAudio(evento) {
  if (evento === 'tiempo' || evento === 'meta') {
    const d = motor.duracion, t = motor.tiempo;
    $('tiempo').textContent = `${fmtTiempo(t)} / ${fmtTiempo(d)}`;
    if (!estado.arrastrando && d) $('seek').value = Math.round(1000 * t / d);
    if (evento === 'meta') setEstadoAudio('Listo', 'badge-ok');
  } else if (evento === 'reproduciendo') {
    $('btnPlay').textContent = '❚❚';
    setEstadoAudio('Reproduciendo', 'badge-blue');
  } else if (evento === 'pausa' || evento === 'fin') {
    $('btnPlay').textContent = '▶';
    setEstadoAudio(evento === 'fin' ? 'Finalizado' : 'En pausa', 'badge-muted');
  } else if (evento === 'cargando') {
    setEstadoAudio('Cargando…', 'badge-gold');
  } else if (evento === 'error') {
    setEstadoAudio('Error de audio', 'badge-gold');
  }
}

/* ───────── Eventos ───────── */
function enlazarEventos() {
  $('buscar').addEventListener('input', renderLista);
  $('filtroServicio').addEventListener('change', renderLista);
  $('listaCanciones').addEventListener('click', (e) => {
    const it = e.target.closest('.song-item');
    if (it) seleccionar(it.dataset.id);
  });
  $('teclas').addEventListener('click', (e) => {
    const b = e.target.closest('.key-btn');
    if (b) cambiarTono(b.dataset.tono);
  });
  $('btnMenos').addEventListener('click', () => cambiarTono(transponerTono(estado.destino, -1)));
  $('btnMas').addEventListener('click', () => cambiarTono(transponerTono(estado.destino, 1)));
  $('capo').addEventListener('change', (e) => { estado.capo = +e.target.value; renderHoja(); });
  $('notacion').addEventListener('change', (e) => {
    estado.notacion = e.target.value;
    localStorage.setItem('mus.notacion', estado.notacion);
    renderLista(); renderEncabezado(); renderTeclas(); renderHoja(); actualizarTonoAudio();
  });
  $('vista').addEventListener('change', (e) => { estado.vista = e.target.value; renderHoja(); });
  $('columnas').addEventListener('change', (e) => { estado.columnas = e.target.value; localStorage.setItem('mus.cols', estado.columnas); renderHoja(); });
  $('btnFsMenos').addEventListener('click', () => { estado.fs = Math.max(11, estado.fs - 1); localStorage.setItem('mus.fs', estado.fs); aplicarFuente(); });
  $('btnFsMas').addEventListener('click', () => { estado.fs = Math.min(30, estado.fs + 1); localStorage.setItem('mus.fs', estado.fs); aplicarFuente(); });
  $('btnImprimir').addEventListener('click', () => window.print());
  $('btnDocVer').addEventListener('click', alternarDocumento);
  if (localStorage.getItem('mus.doc') === '0') {
    $('docCuerpo').style.display = 'none';
    $('btnDocVer').textContent = 'Ver aquí';
  }

  $('btnPlay').addEventListener('click', () => motor.reproduciendo ? motor.pausar() : motor.reproducir());
  $('modoAudio').addEventListener('click', (e) => {
    const b = e.target.closest('[data-modo]');
    if (b) cambiarModoAudio(b.dataset.modo);
  });
  const seek = $('seek');
  seek.addEventListener('input', () => {
    estado.arrastrando = true;
    $('tiempo').textContent = `${fmtTiempo(motor.duracion * seek.value / 1000)} / ${fmtTiempo(motor.duracion)}`;
  });
  seek.addEventListener('change', () => { motor.irA(motor.duracion * seek.value / 1000); estado.arrastrando = false; });
  $('velocidad').addEventListener('change', (e) => motor.setVelocidad(+e.target.value));
  $('volumen').addEventListener('input', (e) => motor.setVolumen(e.target.value / 100));
  $('mezclador').addEventListener('click', (e) => {
    const b = e.target.closest('[data-accion]');
    const id = e.target.closest('.track')?.dataset.pista;
    if (!b || !id) return;
    const p = motor.pistas.find(x => x.id === id);
    if (b.dataset.accion === 'mute') motor.setPista(id, { mute: !p.mute });
    if (b.dataset.accion === 'solo') motor.alternarSolo(id);
    actualizarMezclador();
  });
  $('mezclador').addEventListener('input', (e) => {
    if (e.target.dataset.accion !== 'vol') return;
    motor.setPista(e.target.closest('.track').dataset.pista, { vol: e.target.value / 100 });
  });
  document.addEventListener('keydown', (e) => {
    if (e.target.matches('input,select,textarea')) return;
    if (e.code === 'Space' && !$('btnPlay').disabled) { e.preventDefault(); $('btnPlay').click(); }
  });
  window.addEventListener('hashchange', () => {
    const id = decodeURIComponent(location.hash.slice(1));
    if (id && id !== estado.actual?.id) seleccionar(id);
  });
}

iniciar();

