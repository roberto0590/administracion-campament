"""
generar_hojas.py — Hojas de acordes descargables en el FORMATO ORIGINAL de cada canción.

Toma el documento de las carpetas VIERNES MAÑANA / VIERNES NOCHE / SABADO MAÑANA (campo
"fuente" de canciones.json) y genera una copia por cada tonalidad en la que SOLO cambian los
acordes; título, letra, diseño, colores, logos y demás contenido quedan intactos.

  * PDF con texto (vectorial): se elimina el texto de cada acorde (redacción sin relleno) y se
    escribe el acorde transpuesto en la misma posición, con la misma fuente (la embebida si
    tiene los glifos; si no, la equivalente de Windows), tamaño y color.
  * PDF escaneado o imagen (JPEG/PNG): OCR (RapidOCR) para ubicar cada acorde; el texto leído
    se corrige contra los acordes conocidos de la canción (canciones.json). Se tapa el acorde con
    el color de fondo y se escribe el nuevo con la misma altura y color de tinta.

Salida:
  musica-media/<id>/acordes/<tono>.pdf|.jpg   (12 tonalidades; la del documento = copia exacta)
  musica-media/<id>/acordes/indice.json       (lo lee analizar-tonos.mjs → manifest.json)
  tools/musica/revision-hojas/<id>-pN.png     (acordes detectados marcados, para revisar)
  tools/musica/reporte-hojas.md               (resumen y palabras dudosas)

Uso:
  python generar_hojas.py                      # todas las canciones
  python generar_hojas.py --solo digno quien-mas
"""
from __future__ import annotations

import argparse
import io
import json
import os
import re
import shutil
import sys
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
import pymupdf
from PIL import Image, ImageDraw, ImageFont

sys.stdout.reconfigure(encoding="utf-8")

AQUI = Path(__file__).resolve().parent
RAIZ = AQUI.parent.parent
CATALOGO = RAIZ / "src" / "main" / "resources" / "static" / "musica" / "canciones.json"
CARPETAS_FUENTE = [RAIZ / ".github", RAIZ]          # donde están VIERNES MAÑANA, etc.
MEDIA = Path(os.environ.get("MUSICA_MEDIA_DIR", RAIZ / "musica-media"))
REVISION = AQUI / "revision-hojas"
FUENTES_WIN = Path(os.environ.get("WINDIR", r"C:\Windows")) / "Fonts"
FUENTES_PROPIAS = AQUI / "fuentes"                 # OpenSans (OFL), usada por varias hojas

# ───────────────────────── Teoría musical (igual que musica-core.js) ─────────────────────────
NOTAS_S = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
NOTAS_B = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"]
TONALIDADES = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"]
MENORES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "G#", "A", "Bb", "B"]
TONOS_BEMOLES = {"F", "Bb", "Eb", "Ab", "Db", "Gb", "Cb", "Dm", "Gm", "Cm", "Fm", "Bbm", "Ebm"}
VALOR = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}

RE_ACORDE = re.compile(r"^([A-G](?:#|b)?)([^/\s]*)(?:/([A-G](?:#|b)?))?$")
# Versión estricta para decidir si una palabra del documento ES un acorde.
RE_ESTRICTO = re.compile(
    r"^([A-G](?:#|b)?)((?:maj|min|m|M|dim|aug|sus|add|no|alt|°|º|ø|\+|\d|\(|\)|#|b|-)*)(?:/([A-G](?:#|b)?))?$")
RE_IGNORAR = re.compile(r"^(\|+:?|:?\|+|[-–—/%.:,·•]+|\(?[xX]\s?\d+\)?|\d+[xX]|N\.?C\.?|\(|\))$")
RE_ETIQUETA_TONO = re.compile(r"^(tono|key|tonalidad|tonality)\s*:?$", re.I)


def indice(nota: str) -> int | None:
    m = re.match(r"^([A-G])([#b]*)$", nota or "")
    if not m:
        return None
    v = VALOR[m.group(1)]
    for ch in m.group(2):
        v += 1 if ch == "#" else -1
    return v % 12


def raiz(tono: str) -> str:
    m = re.match(r"^([A-G][#b]?)", tono or "")
    return m.group(1) if m else ""


def usa_bemoles(tono: str) -> bool:
    return tono in TONOS_BEMOLES or bool(re.match(r"^[A-G]b", tono or ""))


def semitonos_entre(a: str, b: str) -> int:
    ia, ib = indice(raiz(a)), indice(raiz(b))
    if ia is None or ib is None:
        return 0
    d = (ib - ia) % 12
    return d - 12 if d > 6 else d


def nota(i: int, bemoles: bool) -> str:
    return (NOTAS_B if bemoles else NOTAS_S)[i % 12]


def transponer(acorde: str, st: int, bemoles: bool) -> str:
    m = RE_ACORDE.match(acorde)
    if not m:
        return acorde
    r = nota(indice(m.group(1)) + st, bemoles)
    bajo = "/" + nota(indice(m.group(3)) + st, bemoles) if m.group(3) else ""
    return r + m.group(2) + bajo


def slug_tono(t: str) -> str:
    return t.lower().replace("#", "s")


def separar_puntuacion(txt: str):
    """'(Bb)' → ('(', 'Bb', ')')."""
    m = re.match(r"^([(\[]*)(.*?)([)\],.;:]*)$", txt)
    return (m.group(1), m.group(2), m.group(3)) if m else ("", txt, "")


def es_acorde(txt: str) -> bool:
    return bool(RE_ESTRICTO.match(txt)) and bool(RE_ACORDE.match(txt))


# ───────────────────────── Fuentes ─────────────────────────
def fuente_windows(nombre: str, negrita: bool, cursiva: bool) -> Path:
    n = (nombre or "").lower()
    candidatos = []
    if "calibri" in n:
        candidatos.append({(0, 0): "calibri.ttf", (1, 0): "calibrib.ttf", (0, 1): "calibrii.ttf", (1, 1): "calibriz.ttf"}[(negrita, cursiva)])
    if "opensans" in n or "open sans" in n:
        candidatos.append({(0, 0): "OpenSans-Regular.ttf", (1, 0): "OpenSans-Bold.ttf",
                           (0, 1): "OpenSans-Italic.ttf", (1, 1): "OpenSans-BoldItalic.ttf"}[(negrita, cursiva)])
    if "times" in n:
        candidatos.append({(0, 0): "times.ttf", (1, 0): "timesbd.ttf", (0, 1): "timesi.ttf", (1, 1): "timesbi.ttf"}[(negrita, cursiva)])
    candidatos.append({(0, 0): "arial.ttf", (1, 0): "arialbd.ttf", (0, 1): "ariali.ttf", (1, 1): "arialbi.ttf"}[(negrita, cursiva)])
    for c in candidatos:
        for carpeta in (FUENTES_PROPIAS, FUENTES_WIN):
            p = carpeta / c
            if p.exists():
                return p
    return FUENTES_WIN / "arial.ttf"


def es_negrita(nombre: str, flags: int = 0) -> bool:
    return bool(flags & 16) or bool(re.search(r"bold|black|heavy|semibold|demi", nombre or "", re.I))


def es_cursiva(nombre: str, flags: int = 0) -> bool:
    return bool(flags & 2) or bool(re.search(r"italic|oblique", nombre or "", re.I))


# ───────────────────────── Estructuras ─────────────────────────
@dataclass
class Palabra:
    texto: str
    x0: float
    y0: float
    x1: float
    y1: float
    # PDF con texto
    chars: list = field(default_factory=list)
    origen: tuple | None = None
    fuente: str = ""
    tam: float = 0
    color: int = 0
    flags: int = 0
    # OCR
    score: float = 1.0
    acorde: str | None = None        # acorde reconocido (núcleo, sin paréntesis)
    pre: str = ""
    post: str = ""
    duda: str = ""

    @property
    def cy(self):
        return (self.y0 + self.y1) / 2

    @property
    def h(self):
        return self.y1 - self.y0


def canal_columnas(palabras: list[Palabra], ancho: float):
    """Detecta el canal vertical entre dos columnas (x donde casi ninguna palabra cruza)."""
    if len(palabras) < 30:
        return None
    n = int(ancho) + 2
    cobertura = np.zeros(n)
    for p in palabras:
        cobertura[max(0, int(p.x0)):min(n, int(p.x1) + 1)] += 1
    lo, hi = int(0.3 * ancho), int(0.7 * ancho)
    zona = cobertura[lo:hi]
    minimo = zona.min()
    if minimo > max(3, 0.03 * len(palabras)):
        return None
    # tolera unas pocas palabras que cruzan (encabezados, pie de página)
    libres = np.where(zona <= minimo + max(1, 0.006 * len(palabras)))[0]
    # el tramo libre más ancho
    mejor, ini = (0, 0, 0), libres[0]
    for a, b in zip(libres, list(libres[1:]) + [None]):
        if b is None or b != a + 1:
            if a - ini > mejor[0]:
                mejor = (a - ini, ini, a)
            if b is not None:
                ini = b
    if mejor[0] < 0.015 * ancho:
        return None
    return lo + (mejor[1] + mejor[2]) / 2


def filas_y_segmentos(palabras: list[Palabra], ancho: float):
    """Agrupa en filas (misma altura) y luego en segmentos (columnas separadas por un hueco grande)."""
    canal = canal_columnas(palabras, ancho)
    palabras = sorted(palabras, key=lambda p: p.cy)
    filas: list[list[Palabra]] = []
    for p in palabras:
        if filas:
            f = filas[-1]
            cy = sum(q.cy for q in f) / len(f)
            hm = sorted(q.h for q in f)[len(f) // 2]
            if abs(p.cy - cy) < 0.45 * max(hm, p.h):
                f.append(p)
                continue
        filas.append([p])
    segmentos = []
    for f in filas:
        f.sort(key=lambda p: p.x0)
        seg = [f[0]]
        for p in f[1:]:
            cruza_canal = canal is not None and (seg[-1].x0 + seg[-1].x1) / 2 < canal < (p.x0 + p.x1) / 2
            if p.x0 - seg[-1].x1 > 0.22 * ancho or cruza_canal:
                segmentos.append(seg)
                seg = []
            seg.append(p)
        segmentos.append(seg)
    return filas, segmentos


def marcar_etiquetas_tono(filas, reconocer):
    """'Tono: D' → la palabra siguiente a la etiqueta es un acorde (la tonalidad)."""
    for f in filas:
        for i, p in enumerate(f[:-1]):
            if RE_ETIQUETA_TONO.match(p.texto.strip()):
                sig = f[i + 1]
                if sig.acorde is None:
                    reconocer(sig, forzar=True)
            elif re.match(r"^(tono|key)\s*:\s*\S+$", p.texto.strip(), re.I) and p.acorde is None:
                # OCR a veces une "Tono: Eb" en una sola palabra
                reconocer(p, forzar=True, etiqueta=True)


# ───────────────────────── Reconocimiento de acordes (OCR) ─────────────────────────
PARECIDOS_BEMOL = set("}>'’`°P6þ♭D)Bbo")
CONFUSIONES = {("5", "S"), ("S", "5"), ("0", "O"), ("O", "0"), ("1", "l"), ("l", "1"), ("1", "I"), ("I", "1"),
               ("#", "H"), ("H", "#"), ("#", "4"), ("2", "Z"), ("Z", "2"), ("m", "n"), ("n", "m"), ("7", "T"),
               ("9", "g"), ("g", "9"), ("4", "A"), ("s", "5"), ("5", "s")}


def costo_edicion(a: str, b: str) -> float:
    """Distancia de edición ponderada para errores típicos de OCR en acordes."""
    n, m = len(a), len(b)
    d = [[0.0] * (m + 1) for _ in range(n + 1)]
    for i in range(1, n + 1):
        d[i][0] = d[i - 1][0] + (0.5 if a[i - 1] in "'`.,°’" else 1)
    for j in range(1, m + 1):
        d[0][j] = d[0][j - 1] + (0.4 if b[j - 1] == "b" else 1)
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            ca, cb = a[i - 1], b[j - 1]
            if ca == cb:
                sub = 0
            elif cb == "b" and ca in PARECIDOS_BEMOL and j >= 2 and b[j - 2] in "ABCDEFG":
                sub = 0.25
            elif (ca, cb) in CONFUSIONES:
                sub = 0.5
            else:
                sub = 1
            d[i][j] = min(d[i - 1][j - 1] + sub,
                          d[i - 1][j] + (0.5 if ca in "'`.,°’" else 1),
                          d[i][j - 1] + (0.4 if cb == "b" else 1))
    return d[n][m]


def ajustar_a_vocabulario(texto: str, vocab: list[str]):
    """Devuelve (acorde, costo) más parecido del vocabulario de la canción."""
    t = texto.replace("♭", "b").replace("♯", "#").replace("＃", "#").strip()
    if not t or t[0].upper() not in "ABCDEFG":
        return None, 99
    t = t[0].upper() + t[1:]
    mejor, costo = None, 99.0
    for v in vocab:
        if v[0] != t[0]:
            continue
        c = costo_edicion(t, v)
        if c < costo:
            mejor, costo = v, c
    if mejor is not None and costo <= 0.34 * len(mejor) + 0.3:
        return mejor, costo
    if es_acorde(t):                                   # acorde válido aunque no esté en canciones.json
        return t, 0.5
    return None, costo


def es_letra(txt: str) -> bool:
    """Palabra que claramente es letra de la canción (no acorde)."""
    t = re.sub(r"[^\wáéíóúñü]", "", txt, flags=re.I)
    return len(t) >= 3 and sum(ch.islower() for ch in t) >= 2 and not es_acorde(t)


# ───────────────────────── Documento con texto (vectorial) ─────────────────────────
def palabras_pdf(page) -> list[Palabra]:
    raw = page.get_text("rawdict", flags=pymupdf.TEXTFLAGS_TEXT)
    # Algunos editores dibujan ♯/♭ como gráfico vectorial y dejan un espacio en el texto.
    pequenos = []
    for d in page.get_drawings():
        r = d["rect"]
        if d.get("fill") is not None and 0 < r.width < 8 and 0 < r.height < 12:
            pequenos.append(r)
    chars = []
    for b in raw["blocks"]:
        for l in b.get("lines", []):
            if abs(l["dir"][1]) > 0.01:
                continue
            for s in l["spans"]:
                for ch in s["chars"]:
                    ch["_s"] = s                       # estilo del carácter (fuente, tamaño, color)
                    chars.append((ch, s))
    # cada ♯/♭ dibujado se asigna al espacio más cercano a su centro
    for r in pequenos:
        cx, cy = (r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2
        mejor, dist = None, 1e9
        for ch, s in chars:
            if not ch["c"].isspace() or r.width >= 0.6 * s["size"]:
                continue
            bx = ch["bbox"]
            if bx[0] - 0.5 <= cx <= bx[2] + 0.5 and bx[1] <= cy <= bx[3]:
                d = abs((bx[0] + bx[2]) / 2 - cx)
                if d < dist:
                    mejor, dist = ch, d
        if mejor is not None:
            mejor["c"] = "#" if r.width / max(r.height, 0.1) > 0.5 else "b"
            mejor["_dibujo"] = r
    # agrupar por línea base
    chars.sort(key=lambda cs: (round(cs[0]["origin"][1], 1), cs[0]["origin"][0]))
    lineas: list[list] = []
    for ch, s in chars:
        if lineas and abs(lineas[-1][0][0]["origin"][1] - ch["origin"][1]) < 0.25 * s["size"]:
            lineas[-1].append((ch, s))
        else:
            lineas.append([(ch, s)])
    palabras = []
    for ln in lineas:
        ln.sort(key=lambda cs: cs[0]["origin"][0])
        actual: list = []

        def cerrar():
            if not actual:
                return
            texto = "".join(c["c"] for c, _ in actual)
            x0 = min(c["bbox"][0] for c, _ in actual)
            x1 = max(c["bbox"][2] for c, _ in actual)
            y0 = min(c["bbox"][1] for c, _ in actual)
            y1 = max(c["bbox"][3] for c, _ in actual)
            s0 = actual[0][1]
            palabras.append(Palabra(texto, x0, y0, x1, y1, chars=[c for c, _ in actual], origen=tuple(actual[0][0]["origin"]),
                                    fuente=s0["font"], tam=s0["size"], color=s0["color"], flags=s0["flags"]))

        for ch, s in ln:
            if ch["c"].isspace() or ch["c"] == "\u200b":
                cerrar()
                actual = []
                continue
            if actual:
                prev, ps = actual[-1]
                hueco = ch["bbox"][0] - prev["bbox"][2]
                # un superíndice pegado ("Em⁷", "G²") sigue siendo parte de la misma palabra
                cambio_tam = abs(s["size"] - ps["size"]) > 0.5 and hueco > 0.12 * s["size"]
                if hueco > 0.3 * s["size"] or cambio_tam:
                    cerrar()
                    actual = []
            actual.append((ch, s))
        cerrar()
    # superíndices con línea base elevada ("Em" + "7" pequeño) → una sola palabra "Em7"
    palabras.sort(key=lambda p: (p.x0, p.y0))
    unidas = []
    for t in palabras:
        base = None
        for u in unidas:
            if (t.tam < 0.9 * u.tam and 0 <= t.x0 - u.x1 < 0.15 * u.tam and u.y0 - 0.2 * u.h <= t.cy <= u.y1):
                base = u
                break
        if base is not None:
            base.texto += t.texto
            base.chars += t.chars
            base.x1 = max(base.x1, t.x1)
            base.y0 = min(base.y0, t.y0)
        else:
            unidas.append(t)
    return unidas


def sub_palabra(p: Palabra, chars: list) -> Palabra:
    return Palabra("".join(c["c"] for c in chars), min(c["bbox"][0] for c in chars), min(c["bbox"][1] for c in chars),
                   max(c["bbox"][2] for c in chars), max(c["bbox"][3] for c in chars), chars=chars,
                   origen=tuple(chars[0]["origin"]), fuente=chars[0]["_s"]["font"], tam=chars[0]["_s"]["size"],
                   color=chars[0]["_s"]["color"], flags=chars[0]["_s"]["flags"])


def dividir_acordes_pegados(p: Palabra) -> list[Palabra]:
    """'EF#m7' (dos acordes sin espacio) → ['E', 'F#m7'] si TODAS las partes son acordes."""
    t = p.texto
    if es_acorde(t) or len(t) < 2 or t[0] not in "ABCDEFG" or not re.search(r"[#b0-9m/]", t):
        return [p]

    def partir(i0):
        if es_acorde(t[i0:]):
            return [(i0, len(t))]
        for i in range(len(t) - 1, i0, -1):
            if t[i] in "ABCDEFG" and t[i - 1] != "/" and es_acorde(t[i0:i]):
                resto = partir(i)
                if resto:
                    return [(i0, i)] + resto
        return None

    cortes = partir(0)
    if not cortes or len(cortes) < 2:
        return [p]
    return [sub_palabra(p, p.chars[a:b]) for a, b in cortes]


def detectar_acordes_texto(page) -> tuple[list[Palabra], list[Palabra]]:
    palabras = [q for p in palabras_pdf(page) for q in dividir_acordes_pegados(p)]
    filas, segmentos = filas_y_segmentos(palabras, page.rect.width)

    def reconocer(p: Palabra, forzar=False, etiqueta=False):
        pre, nucleo, post = separar_puntuacion(p.texto)
        if es_acorde(nucleo):
            p.acorde, p.pre, p.post = nucleo, pre, post

    for seg in segmentos:
        utiles = [p for p in seg if not RE_IGNORAR.match(p.texto)]
        if utiles and all(es_acorde(separar_puntuacion(p.texto)[1]) for p in utiles):
            for p in utiles:
                reconocer(p)
        else:
            for p in utiles:                        # "(Bb)" en un título
                pre, nucleo, post = separar_puntuacion(p.texto)
                if pre == "(" and post.startswith(")") and es_acorde(nucleo):
                    reconocer(p)
    marcar_etiquetas_tono(filas, reconocer)
    return [p for p in palabras if p.acorde], palabras


_FUENTES_OBJ: dict = {}


def fuente_para(nombre: str, flags: int):
    """(alias, kwargs de insert_font, pymupdf.Font) con la fuente equivalente instalada/descargada.
    No se reutiliza la fuente embebida: suele ser un subconjunto sin los glifos nuevos (p. ej. '#', 'b')."""
    ruta = fuente_windows(nombre, es_negrita(nombre, flags), es_cursiva(nombre, flags))
    if ruta not in _FUENTES_OBJ:
        _FUENTES_OBJ[ruta] = pymupdf.Font(fontfile=str(ruta))
    return "W" + re.sub(r"\W", "", ruta.stem), {"fontfile": str(ruta)}, _FUENTES_OBJ[ruta]


def _color(c: int):
    return ((c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255)


def piezas_acorde(p: Palabra, st: int, bemoles: bool):
    """Partes a dibujar [(texto, carácter_de_estilo)]: cambian raíz y bajo; calidad/extensiones
    ('m', '7' en superíndice, 'sus4'…) y paréntesis conservan su estilo y posición relativa."""
    chars = p.chars
    pre = chars[:len(p.pre)]
    nucleo = chars[len(p.pre): len(chars) - len(p.post)]
    post = chars[len(chars) - len(p.post):] if p.post else []
    m = RE_ACORDE.match(p.acorde)
    raiz_v, cal, bajo_v = m.group(1), m.group(2) or "", m.group(3)
    piezas = [(ch["c"], ch) for ch in pre]
    piezas.append((nota(indice(raiz_v) + st, bemoles), nucleo[0]))
    i = len(raiz_v)
    piezas += [(ch["c"], ch) for ch in nucleo[i:i + len(cal)]]
    i += len(cal)
    if bajo_v:
        piezas.append(("/", nucleo[i]))
        piezas.append((nota(indice(bajo_v) + st, bemoles), nucleo[i + 1]))
    piezas += [(ch["c"], ch) for ch in post]
    return piezas


def _redactar(page, marcados: list[Palabra]):
    """Elimina del texto los caracteres de los acordes (sin relleno: el fondo queda intacto)."""
    hay_dibujos = False
    for p in marcados:
        for ch in p.chars:
            s, oy, b = ch["_s"]["size"], ch["origin"][1], ch["bbox"]
            if "_dibujo" in ch:                    # ♯/♭ vectorial: se borra el gráfico completo
                page.add_redact_annot(pymupdf.Rect(ch["_dibujo"]) + (-0.3, -0.3, 0.3, 0.3), fill=False)
                hay_dibujos = True
                continue
            # franja central de cada glifo: no toca líneas vecinas
            page.add_redact_annot(pymupdf.Rect(b[0] + 0.3, oy - 0.55 * s, b[2] - 0.3, oy - 0.15 * s), fill=False)
    page.apply_redactions(images=pymupdf.PDF_REDACT_IMAGE_NONE,
                          graphics=(pymupdf.PDF_REDACT_LINE_ART_REMOVE_IF_COVERED if hay_dibujos
                                    else pymupdf.PDF_REDACT_LINE_ART_NONE),
                          text=pymupdf.PDF_REDACT_TEXT_REMOVE)


def _caja_tapar(p: Palabra) -> pymupdf.Rect:
    arriba = min(ch["origin"][1] - 0.80 * ch["_s"]["size"] for ch in p.chars)
    abajo = max(ch["origin"][1] + 0.24 * ch["_s"]["size"] for ch in p.chars)
    x0 = min([ch["bbox"][0] for ch in p.chars] + [ch["_dibujo"].x0 for ch in p.chars if "_dibujo" in ch])
    x1 = max([ch["bbox"][2] for ch in p.chars] + [ch["_dibujo"].x1 for ch in p.chars if "_dibujo" in ch])
    return pymupdf.Rect(x0 - 0.4, arriba, x1 + 0.4, abajo)


def preparar_pdf_texto(origen: Path, deteccion: dict):
    """Decide por página si se puede eliminar el texto del acorde sin mover el resto de la línea.
    Algunas fuentes (p. ej. Type1 con MacRoman) hacen que el motor PDF desplace los glifos
    siguientes; en ese caso se tapa el acorde con el color de fondo del documento."""
    doc = pymupdf.open(origen)
    for page in doc:
        info = deteccion.get(page.number)
        if not info or not info["acordes"]:
            continue
        marcados = info["acordes"]
        ids = {id(ch) for p in marcados for ch in p.chars}
        antes = [(ch["c"], ch["origin"]) for w in info["palabras"] for ch in w.chars if id(ch) not in ids]
        prueba = pymupdf.open(origen)
        pg = prueba[page.number]
        _redactar(pg, marcados)
        despues = []
        for b in pg.get_text("rawdict", flags=pymupdf.TEXTFLAGS_TEXT)["blocks"]:
            for l in b.get("lines", []):
                for s in l["spans"]:
                    despues += [(ch["c"], ch["origin"]) for ch in s["chars"]]
        movidos = sum(1 for c, (x, y) in antes if not c.isspace() and c != "#" and not any(
            c2 == c and abs(x2 - x) < 0.3 and abs(y2 - y) < 0.3 for c2, (x2, y2) in despues))
        prueba.close()
        info["tapar"] = movidos > 0
        if info["tapar"]:
            zoom = 4
            pix = page.get_pixmap(matrix=pymupdf.Matrix(zoom, zoom), alpha=False)
            img = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.h, pix.w, pix.n)[:, :, :3]
            for p in marcados:
                r = _caja_tapar(p) * zoom
                rec = img[max(0, int(r.y0)):int(r.y1) + 1, max(0, int(r.x0)):int(r.x1) + 1].reshape(-1, 3).astype(float)
                gris = rec.mean(axis=1)
                claros = rec[gris >= np.percentile(gris, 60)]
                p.fondo = tuple(float(v) / 255 for v in np.median(claros if len(claros) else rec, axis=0))
    doc.close()


def transponer_pdf_texto(origen: Path, destino: Path, deteccion: dict, st: int, bemoles: bool):
    """Devuelve las colocaciones [(pág, x0, x1, y0, y1, texto, sx)] para verificación."""
    doc = pymupdf.open(origen)
    colocaciones = []
    for page in doc:
        info = deteccion.get(page.number)
        if not info or not info["acordes"]:
            continue
        marcados, todas = info["acordes"], info["palabras"]
        if info.get("tapar"):
            for p in marcados:
                page.draw_rect(_caja_tapar(p), color=None, fill=p.fondo, width=0, overlay=True)
        else:
            _redactar(page, marcados)
        registradas = set()
        ocupados = []                                          # (y0, y1, fin_x) de acordes ya dibujados
        ids_acordes = {id(q) for q in marcados}
        for p in sorted(marcados, key=lambda q: q.x0):
            tramos = []                                        # texto agrupado por estilo
            for texto, ch in piezas_acorde(p, st, bemoles):
                s = ch["_s"]
                clave = (s["font"], round(s["size"], 2), s["color"], s["flags"], round(ch["origin"][1], 2))
                if tramos and tramos[-1][0] == clave:
                    tramos[-1][1] += texto
                else:
                    tramos.append([clave, texto])
            medidos, ancho = [], 0.0
            for clave, texto in tramos:
                alias, kw, f = fuente_para(clave[0], clave[3])
                w = f.text_length(texto, fontsize=clave[1])
                medidos.append((alias, kw, texto, clave, w))
                ancho += w
            x_orig, oy0 = p.chars[0]["origin"]
            # si el acorde anterior de la misma línea creció, este se corre lo mínimo para no encimarse
            fin_prev = max([fin for (y0, y1, fin) in ocupados if y1 > p.y0 + 0.3 * p.h and y0 < p.y1 - 0.3 * p.h
                            and fin > x_orig - 0.3 * p.tam] or [None]) if ocupados else None
            x_ini = max(x_orig, fin_prev + 0.25 * p.tam) if fin_prev is not None else x_orig
            # espacio libre hasta la siguiente palabra (que no sea acorde) → comprimir sólo si no cabe
            vecinos = [q.x0 for q in todas if q is not p and id(q) not in ids_acordes and q.x0 > p.x0 + 0.5
                       and q.y1 > p.y0 + 0.3 * p.h and q.y0 < p.y1 - 0.3 * p.h]
            limite = (min(vecinos) - 0.22 * p.tam) if vecinos else page.rect.x1 - 4
            sx = 1.0
            if ancho > 0 and x_ini + ancho > limite:
                sx = max(0.7, (limite - x_ini) / ancho)
            morph = (pymupdf.Point(x_ini, oy0), pymupdf.Matrix(sx, 1)) if sx < 0.999 else None
            x = x_ini
            for alias, kw, texto, clave, w in medidos:
                if alias not in registradas:
                    page.insert_font(fontname=alias, **kw)
                    registradas.add(alias)
                page.insert_text((x, clave[4]), texto, fontsize=clave[1], fontname=alias,
                                 color=_color(clave[2]), morph=morph)
                x += w
            ocupados.append((p.y0, p.y1, x_ini + ancho * sx))
            colocaciones.append((page.number, x_ini, x_ini + ancho * sx, p.y0, p.y1,
                                 "".join(t for _, t in tramos), sx))
    doc.save(destino, garbage=3, deflate=True)
    doc.close()
    return colocaciones


# ───────────────────────── Documento escaneado / imagen (OCR) ─────────────────────────
_OCR = None


def ocr():
    global _OCR
    if _OCR is None:
        from rapidocr import RapidOCR
        _OCR = RapidOCR()
    return _OCR


def leer_recorte(img: np.ndarray, p: Palabra) -> tuple[str, float]:
    """Vuelve a leer una palabra ampliada ×3 (mejora acordes cortos o con ♭)."""
    pad = int(0.25 * p.h) + 2
    y0, y1 = max(0, int(p.y0) - pad), min(img.shape[0], int(p.y1) + pad)
    x0, x1 = max(0, int(p.x0) - pad), min(img.shape[1], int(p.x1) + pad)
    rec = img[y0:y1, x0:x1]
    if rec.size == 0:
        return "", 0
    rec = np.array(Image.fromarray(rec).resize((rec.shape[1] * 3, rec.shape[0] * 3), Image.LANCZOS))
    try:
        r = ocr()(rec, use_det=False, use_cls=False, use_rec=True, return_word_box=False)
        if r.txts:
            return r.txts[0].strip(), float(r.scores[0])
    except Exception:
        pass
    return "", 0


def _palabras_de_linea(img: np.ndarray, caja: np.ndarray, texto: str, score: float) -> list[Palabra]:
    """Separa una línea OCR en palabras usando los huecos de tinta (si cuadran con el texto)
    o, si no, en proporción al número de caracteres."""
    x0, y0 = int(max(0, caja[:, 0].min())), int(max(0, caja[:, 1].min()))
    x1, y1 = int(min(img.shape[1], caja[:, 0].max())), int(min(img.shape[0], caja[:, 1].max()))
    trozos = texto.split()
    if not trozos or x1 <= x0 or y1 <= y0:
        return []
    gris = img[y0:y1, x0:x1].mean(axis=2)
    fondo = np.median(gris)
    tinta = (np.abs(gris - fondo) > 60).any(axis=0)
    cols = np.where(tinta)[0]
    bloques = []
    if len(cols):
        hueco_min = max(3, 0.3 * (y1 - y0))
        ini = prev = cols[0]
        for c in cols[1:]:
            if c - prev > hueco_min:
                bloques.append((ini, prev + 1))
                ini = c
            prev = c
        bloques.append((ini, prev + 1))
    if len(bloques) == len(trozos):
        rangos = [(x0 + a, x0 + b) for a, b in bloques]
    else:
        total = sum(len(t) for t in trozos) + len(trozos) - 1
        ancho, pos, rangos = (x1 - x0) / max(1, total), 0, []
        for t in trozos:
            rangos.append((x0 + pos * ancho, x0 + (pos + len(t)) * ancho))
            pos += len(t) + 1
    return [Palabra(t, float(a), float(y0), float(b), float(y1), score=score) for t, (a, b) in zip(trozos, rangos)]


def palabras_ocr(img: np.ndarray) -> list[Palabra]:
    # parámetros explícitos: RapidOCR recuerda los de la llamada anterior (p. ej. use_det=False)
    r = ocr()(img, use_det=True, use_cls=True, use_rec=True, return_word_box=True)
    palabras = []
    wr = getattr(r, "word_results", None) or ()
    calculadas = bool(wr) and all(isinstance(l, (tuple, list)) for l in wr)
    if calculadas:
        for linea in wr:
            for w in linea:
                texto, score, caja = w[0], float(w[1]), np.array(w[2])
                if not str(texto).strip():
                    continue
                palabras.append(Palabra(str(texto).strip(), float(caja[:, 0].min()), float(caja[:, 1].min()),
                                        float(caja[:, 0].max()), float(caja[:, 1].max()), score=score))
    elif getattr(r, "boxes", None) is not None and r.txts:
        for caja, texto, score in zip(r.boxes, r.txts, r.scores):
            palabras += _palabras_de_linea(img, np.array(caja), str(texto), float(score))
    return palabras


def detectar_acordes_imagen(img: np.ndarray, vocab: list[str]):
    palabras = palabras_ocr(img)
    filas, segmentos = filas_y_segmentos(palabras, img.shape[1])
    dudosas = []

    def reconocer(p: Palabra, forzar=False, etiqueta=False):
        texto = p.texto
        if etiqueta:
            texto = re.sub(r"^(tono|key)\s*:\s*", "", texto, flags=re.I)
        pre, nucleo, post = separar_puntuacion(texto)
        acorde, costo = ajustar_a_vocabulario(nucleo, vocab)
        if acorde is None or costo > 0 or p.score < 0.9:
            t2, s2 = leer_recorte(img, p)
            if etiqueta:
                t2 = re.sub(r"^(tono|key)\s*:\s*", "", t2, flags=re.I)
            pre2, n2, post2 = separar_puntuacion(t2)
            a2, c2 = ajustar_a_vocabulario(n2, vocab)
            if a2 is not None and (acorde is None or c2 < costo):
                acorde, costo, pre, post = a2, c2, pre2, post2
        if acorde is not None:
            p.acorde, p.pre, p.post = acorde, pre, post
            if etiqueta:
                p.pre = p.texto[: len(p.texto) - len(texto)] + pre
            if costo > 0.6:
                p.duda = f"leído '{p.texto}' → {acorde}"
        elif forzar:
            p.duda = f"no reconocido '{p.texto}'"

    for seg in segmentos:
        utiles = [p for p in seg if not RE_IGNORAR.match(p.texto)]
        if not utiles or any(es_letra(p.texto) for p in utiles):
            continue
        candidatos = []
        for p in utiles:
            # palabras con varios acordes pegados ("Eb/Bb Bb") → OCR las separa casi siempre; si no, se dividen
            reconocer(p)
            candidatos.append(p)
        ok = [p for p in candidatos if p.acorde]
        if ok and len(ok) >= 0.6 * len(candidatos):
            for p in candidatos:
                if not p.acorde:
                    p.duda = p.duda or f"no reconocido '{p.texto}' (en línea de acordes)"
                    dudosas.append(p)
        else:
            for p in candidatos:
                p.acorde = None
                p.duda = ""
    marcar_etiquetas_tono(filas, reconocer)
    acordes = [p for p in palabras if p.acorde]
    dudosas += [p for p in acordes if p.duda]
    return acordes, dudosas


def caja_tinta(img: np.ndarray, p: Palabra):
    """Caja ajustada a la tinta del acorde + color de fondo y de tinta."""
    x0, y0 = max(0, int(p.x0)), max(0, int(p.y0))
    x1, y1 = min(img.shape[1], int(np.ceil(p.x1))), min(img.shape[0], int(np.ceil(p.y1)))
    rec = img[y0:y1, x0:x1].astype(np.float32)
    gris = rec.mean(axis=2)
    fondo_v = np.percentile(gris, 90)
    umbral = fondo_v - max(40, 0.35 * (fondo_v - gris.min()))
    tinta = gris < umbral
    if tinta.sum() < 3:
        return None
    filas = np.where(tinta.any(axis=1))[0]
    cols = np.where(tinta.any(axis=0))[0]
    tx0, tx1 = x0 + cols[0], x0 + cols[-1] + 1
    ty0, ty1 = y0 + filas[0], y0 + filas[-1] + 1
    fondo = np.median(rec[~tinta], axis=0) if (~tinta).any() else np.array([255, 255, 255])
    oscuros = rec[gris < np.percentile(gris[tinta], 40)] if tinta.any() else rec.reshape(-1, 3)
    color = np.median(oscuros, axis=0)
    densidad = tinta[filas[0]:filas[-1] + 1, cols[0]:cols[-1] + 1].mean()
    return dict(x0=tx0, y0=ty0, x1=tx1, y1=ty1, fondo=tuple(int(v) for v in fondo),
                color=tuple(int(v) for v in color), densidad=float(densidad))


def elegir_fuente_imagen(texto: str, alto_px: float, densidad: float, ancho_px: float | None = None):
    """Elige la fuente cuyo trazo (grosor y proporción) más se parece al acorde original."""
    tam = max(6, alto_px / 0.72)
    candidatas = [FUENTES_PROPIAS / "OpenSans-Bold.ttf", FUENTES_WIN / "arialbd.ttf",
                  FUENTES_WIN / "arial.ttf", FUENTES_PROPIAS / "OpenSans-Regular.ttf"]
    mejor, dif = candidatas[1], 1e9
    for ruta in candidatas:
        if not ruta.exists():
            continue
        f = ImageFont.truetype(str(ruta), int(round(tam)))
        caja = f.getbbox(texto)
        im = Image.new("L", (caja[2] + 4, caja[3] + 4), 255)
        ImageDraw.Draw(im).text((2, 2), texto, font=f, fill=0)
        a = np.array(im) < 128
        fil, col = np.where(a.any(axis=1))[0], np.where(a.any(axis=0))[0]
        if not len(fil):
            continue
        d = a[fil[0]:fil[-1] + 1, col[0]:col[-1] + 1].mean()
        # escala para que la altura de tinta coincida, luego comparar ancho
        escala = alto_px / max(1, fil[-1] - fil[0] + 1)
        ancho = (col[-1] - col[0] + 1) * escala
        err = abs(d - densidad) * 3 + (abs(ancho / ancho_px - 1) if ancho_px else 0)
        if err < dif:
            mejor, dif = ruta, err
    # ajustar tamaño para que la altura de tinta sea exactamente la original
    f = ImageFont.truetype(str(mejor), int(round(tam)))
    caja = f.getbbox(texto)
    im = Image.new("L", (caja[2] + 4, caja[3] + 4), 255)
    ImageDraw.Draw(im).text((2, 2), texto, font=f, fill=0)
    fil = np.where((np.array(im) < 128).any(axis=1))[0]
    if len(fil):
        tam = tam * alto_px / max(1, fil[-1] - fil[0] + 1)
    return mejor, tam


def asignar_fuentes(items: list):
    """Una sola fuente por documento (la más votada) y tamaño por acorde según su altura de tinta."""
    from collections import Counter
    votos = Counter()
    for p, t in items:
        if t:
            ruta, _ = elegir_fuente_imagen(p.pre + p.acorde + p.post, t["y1"] - t["y0"], t["densidad"], t["x1"] - t["x0"])
            votos[ruta] += 1
    if not votos:
        return None
    fuente = votos.most_common(1)[0][0]
    for p, t in items:
        if t:
            texto = p.pre + p.acorde + p.post
            f = ImageFont.truetype(str(fuente), 100)
            caja = f.getbbox(texto)
            im = Image.new("L", (caja[2] + 4, caja[3] + 4), 255)
            ImageDraw.Draw(im).text((2, 2), texto, font=f, fill=0)
            fil = np.where((np.array(im) < 128).any(axis=1))[0]
            t["fuente"] = fuente
            t["tam"] = 100 * (t["y1"] - t["y0"]) / max(1, fil[-1] - fil[0] + 1) if len(fil) else (t["y1"] - t["y0"]) / 0.72
    return fuente


def texto_reemplazo(p: Palabra, st: int, bemoles: bool) -> str:
    return p.pre + transponer(p.acorde, st, bemoles) + p.post


def renderizar(page, ancho_px=1650):
    zoom = ancho_px / page.rect.width
    pix = page.get_pixmap(matrix=pymupdf.Matrix(zoom, zoom), alpha=False)
    img = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.h, pix.w, pix.n)[:, :, :3].copy()
    return img, zoom


def transponer_pdf_imagen(origen: Path, destino: Path, deteccion: dict, st: int, bemoles: bool):
    doc = pymupdf.open(origen)
    for page in doc:
        items = deteccion.get(page.number)
        if not items:
            continue
        zoom = items["zoom"]
        for p, t in items["acordes"]:
            if not t:
                continue
            nuevo = texto_reemplazo(p, st, bemoles)
            r = pymupdf.Rect((t["x0"] - 2) / zoom, (t["y0"] - 2) / zoom, (t["x1"] + 2) / zoom, (t["y1"] + 2) / zoom)
            page.draw_rect(r, color=None, fill=[v / 255 for v in t["fondo"]], width=0, overlay=True)
            fuente, tam_px = t["fuente"], t["tam"]
            page.insert_text((t["x0"] / zoom, t["y1"] / zoom), nuevo, fontsize=tam_px / zoom,
                             fontname="W" + fuente.stem, fontfile=str(fuente), color=[v / 255 for v in t["color"]])
    doc.save(destino, garbage=3, deflate=True)
    doc.close()


def transponer_imagen(origen: Path, destino: Path, items: list, st: int, bemoles: bool):
    im = Image.open(origen).convert("RGB")
    dr = ImageDraw.Draw(im)
    for p, t in items:
        if not t:
            continue
        nuevo = texto_reemplazo(p, st, bemoles)
        dr.rectangle([t["x0"] - 2, t["y0"] - 2, t["x1"] + 2, t["y1"] + 2], fill=t["fondo"])
        fuente, tam = t["fuente"], t["tam"]
        dr.text((t["x0"], t["y1"]), nuevo, font=ImageFont.truetype(str(fuente), int(round(tam))), fill=t["color"], anchor="ls")
    im.save(destino, quality=95, subsampling=0)


# ───────────────────────── Revisión visual ─────────────────────────
def guardar_revision(img: np.ndarray, acordes: list[Palabra], dudosas: list[Palabra], nombre: str):
    REVISION.mkdir(parents=True, exist_ok=True)
    im = Image.fromarray(img).convert("RGB")
    dr = ImageDraw.Draw(im)
    f = ImageFont.truetype(str(FUENTES_WIN / "arialbd.ttf"), 14)
    for p in acordes:
        dr.rectangle([p.x0, p.y0, p.x1, p.y1], outline=(220, 30, 30), width=2)
        dr.text((p.x0, p.y0 - 15), p.acorde, font=f, fill=(220, 30, 30))
    for p in dudosas:
        if not p.acorde:
            dr.rectangle([p.x0, p.y0, p.x1, p.y1], outline=(240, 160, 0), width=3)
    im.save(REVISION / nombre)


# ───────────────────────── Proceso por canción ─────────────────────────
def buscar_fuente(rel: str) -> Path | None:
    for base in CARPETAS_FUENTE:
        p = base / rel
        if p.exists():
            return p
    return None


def tono_de_hoja(c: dict) -> str:
    """Tonalidad en la que está escrito el documento original (puede diferir de la del catálogo)."""
    return c.get("tonoHojaOriginal") or c["tono"]


def vocabulario(c: dict) -> list[str]:
    """Acordes del catálogo, llevados a la tonalidad del documento original."""
    st = semitonos_entre(c["tono"], tono_de_hoja(c))
    bem = usa_bemoles(tono_de_hoja(c))
    v = set()
    for s in c.get("secciones", []):
        for l in s.get("lineas", []):
            for a in re.findall(r"\[([^\]]+)\]", l):
                if RE_ACORDE.match(a):
                    v.add(transponer(a, st, bem) if st else a)
    v.add(raiz(tono_de_hoja(c)))
    return sorted(v, key=len, reverse=True)


def tonalidades_de(c: dict) -> list[str]:
    menor = c["tono"].endswith("m") and not c["tono"].endswith("maj")
    return [MENORES[i] + "m" for i in range(12)] if menor else TONALIDADES


def procesar(c: dict) -> dict:
    fuente = buscar_fuente(c.get("fuente", ""))
    if not fuente:
        return {"id": c["id"], "error": f"no se encontró '{c.get('fuente')}'"}
    ext = fuente.suffix.lower()
    salida = MEDIA / c["id"] / "acordes"
    if salida.exists():
        shutil.rmtree(salida)
    salida.mkdir(parents=True)
    vocab = vocabulario(c)
    tono_doc = tono_de_hoja(c)
    resumen = {"id": c["id"], "fuente": str(fuente.relative_to(fuente.parents[1])), "acordes": 0, "dudosas": [], "tipo": ""}

    if ext == ".pdf":
        doc = pymupdf.open(fuente)
        con_texto = sum(len(pg.get_text().strip()) for pg in doc) > 50
        deteccion = {}
        for page in doc:
            if con_texto:
                acordes, todas = detectar_acordes_texto(page)
                dudosas = []
                deteccion[page.number] = {"acordes": acordes, "palabras": todas}
                img, zoom = renderizar(page)
                vis = [Palabra(p.acorde, p.x0 * zoom, p.y0 * zoom, p.x1 * zoom, p.y1 * zoom, acorde=p.acorde) for p in acordes]
                guardar_revision(img, vis, [], f"{c['id']}-p{page.number + 1}.png")
            else:
                img, zoom = renderizar(page)
                acordes, dudosas = detectar_acordes_imagen(img, vocab)
                deteccion[page.number] = {"zoom": zoom, "acordes": [(p, caja_tinta(img, p)) for p in acordes]}
                guardar_revision(img, acordes, dudosas, f"{c['id']}-p{page.number + 1}.png")
            resumen["acordes"] += len(acordes)
            resumen["dudosas"] += [f"pág {page.number + 1}: {p.duda}" for p in dudosas if p.duda]
        doc.close()
        if not con_texto:
            f = asignar_fuentes([it for i in deteccion.values() for it in i["acordes"]])
            resumen["fuente_acordes"] = f.stem if f else None
        if con_texto:
            preparar_pdf_texto(fuente, deteccion)
            tapadas = [str(n + 1) for n, i in deteccion.items() if i.get("tapar")]
            if tapadas:
                resumen["dudosas"].append(f"págs {', '.join(tapadas)}: acordes tapados con color de fondo "
                                          "(la fuente del PDF no permite quitarlos sin mover el texto vecino)")
        resumen["tipo"] = "PDF con texto" if con_texto else "PDF escaneado (OCR)"
        archivos = {}
        for t in tonalidades_de(c):
            nombre = slug_tono(t) + ".pdf"
            st = semitonos_entre(tono_doc, t)
            if st == 0:
                shutil.copyfile(fuente, salida / nombre)
            elif con_texto:
                transponer_pdf_texto(fuente, salida / nombre, deteccion, st, usa_bemoles(t))
            else:
                transponer_pdf_imagen(fuente, salida / nombre, deteccion, st, usa_bemoles(t))
            archivos[t] = f"{c['id']}/acordes/{nombre}"
        formato = "pdf"
    elif ext in (".jpg", ".jpeg", ".png"):
        img = np.array(Image.open(fuente).convert("RGB"))
        acordes, dudosas = detectar_acordes_imagen(img, vocab)
        items = [(p, caja_tinta(img, p)) for p in acordes]
        f = asignar_fuentes(items)
        resumen["fuente_acordes"] = f.stem if f else None
        guardar_revision(img, acordes, dudosas, f"{c['id']}-p1.png")
        resumen["acordes"] = len(acordes)
        resumen["dudosas"] = [p.duda for p in dudosas if p.duda]
        resumen["tipo"] = "Imagen (OCR)"
        formato = "jpg" if ext in (".jpg", ".jpeg") else "png"
        archivos = {}
        for t in tonalidades_de(c):
            nombre = f"{slug_tono(t)}.{formato}"
            st = semitonos_entre(tono_doc, t)
            if st == 0:
                shutil.copyfile(fuente, salida / nombre)
            else:
                transponer_imagen(fuente, salida / nombre, items, st, usa_bemoles(t))
            archivos[t] = f"{c['id']}/acordes/{nombre}"
    else:
        return {"id": c["id"], "error": f"formato no soportado: {ext}"}

    indice_json = {"formato": formato, "tonoDocumento": tono_doc, "documento": fuente.name,
                   "acordesDetectados": resumen["acordes"], "archivos": archivos}
    (salida / "indice.json").write_text(json.dumps(indice_json, ensure_ascii=False, indent=2), encoding="utf-8")
    resumen["indice"] = indice_json
    return resumen


def actualizar_manifest(resultados: list[dict]):
    ruta = MEDIA / "manifest.json"
    manifest = json.loads(ruta.read_text(encoding="utf-8")) if ruta.exists() else {"canciones": {}}
    for r in resultados:
        if "indice" in r:
            manifest.setdefault("canciones", {}).setdefault(r["id"], {})["acordes"] = r["indice"]
    ruta.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--solo", nargs="*", default=[])
    a = ap.parse_args()
    catalogo = json.loads(CATALOGO.read_text(encoding="utf-8"))
    resultados = []
    for c in catalogo["canciones"]:
        if a.solo and c["id"] not in a.solo:
            continue
        print(f"▶ {c['id']}…", flush=True)
        try:
            r = procesar(c)
        except Exception as e:  # noqa: BLE001
            import traceback
            traceback.print_exc()
            r = {"id": c["id"], "error": str(e)}
        resultados.append(r)
        if "error" in r:
            print(f"   ✖ {r['error']}")
        else:
            print(f"   ✔ {r['tipo']}: {r['acordes']} acordes, {len(r['dudosas'])} dudosos")
    actualizar_manifest(resultados)

    lineas = ["# Hojas de acordes en formato original\n",
              "Cada documento se transpone cambiando solo los acordes. Revisa las imágenes de "
              "`tools/musica/revision-hojas/` (rojo = acorde detectado, naranja = palabra dudosa).\n",
              "| Canción | Tipo | Acordes detectados | Dudosos |", "|---|---|---|---|"]
    for r in resultados:
        if "error" in r:
            lineas.append(f"| {r['id']} | ✖ {r['error']} | | |")
        else:
            lineas.append(f"| {r['id']} | {r['tipo']} | {r['acordes']} | {len(r['dudosas'])} |")
    for r in resultados:
        if r.get("dudosas"):
            lineas.append(f"\n## {r['id']}\n")
            lineas += [f"- {d}" for d in r["dudosas"]]
    if not a.solo:
        (AQUI / "reporte-hojas.md").write_text("\n".join(lineas) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()


