"""comprobar_hojas.py — Comprueba las hojas de PDF con texto generadas por generar_hojas.py.

Para cada canción y tonalidad:
  1. Todo carácter que NO es acorde sigue en el mismo lugar (letra, títulos, notas intactos).
  2. En la posición de cada acorde aparece exactamente el acorde transpuesto esperado.
  3. Lista palabras con forma de acorde que no se marcaron (posibles omisiones) para revisar.

Uso: python comprobar_hojas.py [id ...]
"""
import json
import sys
import tempfile
from pathlib import Path

import pymupdf

sys.path.insert(0, str(Path(__file__).resolve().parent))
import generar_hojas as g  # noqa: E402

sys.stdout.reconfigure(encoding="utf-8")


def chars_de(page):
    out = []
    raw = page.get_text("rawdict", flags=pymupdf.TEXTFLAGS_TEXT)
    for b in raw["blocks"]:
        for l in b.get("lines", []):
            for s in l["spans"]:
                for ch in s["chars"]:
                    if not ch["c"].isspace():
                        out.append((ch["c"], ch["origin"][0], ch["origin"][1], (ch["bbox"][1] + ch["bbox"][3]) / 2))
    return out


catalogo = json.loads(g.CATALOGO.read_text(encoding="utf-8"))
solo = sys.argv[1:]
total_err = 0
tmp = Path(tempfile.gettempdir()) / "verif-hoja.pdf"
for c in catalogo["canciones"]:
    if solo and c["id"] not in solo:
        continue
    fuente = g.buscar_fuente(c["fuente"])
    if not fuente or fuente.suffix.lower() != ".pdf":
        continue
    doc = pymupdf.open(fuente)
    if sum(len(p.get_text().strip()) for p in doc) < 50:
        continue
    det, omis = {}, []
    for page in doc:
        acordes, todas = g.detectar_acordes_texto(page)
        det[page.number] = {"acordes": acordes, "palabras": todas}
        marc = {id(p) for p in acordes}
        for w in todas:
            if id(w) not in marc and g.es_acorde(g.separar_puntuacion(w.texto)[1]):
                omis.append(f"p{page.number + 1}:{w.texto}@{round(w.x0)},{round(w.y0)}")
    errores, comprimidos = [], 0
    g.preparar_pdf_texto(fuente, det)
    tapadas = [n + 1 for n, i in det.items() if i.get("tapar")]
    for t in g.tonalidades_de(c):
        st = g.semitonos_entre(g.tono_de_hoja(c), t)
        if st == 0:
            continue
        col = g.transponer_pdf_texto(fuente, tmp, det, st, g.usa_bemoles(t))
        comprimidos += sum(1 for x in col if x[6] < 0.999)
        out = pymupdf.open(tmp)
        for page in out:
            pn = page.number
            nuevos = chars_de(page)
            usados = [False] * len(nuevos)
            acorde_chars = {id(ch) for p in det[pn]["acordes"] for ch in p.chars}
            if det.get(pn, {}).get("tapar"):
                # el texto original del acorde sigue debajo del parche de color: no cuenta como sobrante
                for p in det[pn]["acordes"]:
                    for ch in p.chars:
                        for i, (cc, x, y, _) in enumerate(nuevos):
                            if not usados[i] and cc == ch["c"] and abs(x - ch["origin"][0]) < 0.3 and abs(y - ch["origin"][1]) < 0.3:
                                usados[i] = True
                                break
            # 1. texto no-acorde intacto
            for p in det[pn]["palabras"]:
                for ch in p.chars:
                    if id(ch) in acorde_chars:
                        continue
                    ok = False
                    for i, (cc, x, y, _) in enumerate(nuevos):
                        if not usados[i] and cc == ch["c"] and abs(x - ch["origin"][0]) < 0.3 and abs(y - ch["origin"][1]) < 0.3:
                            usados[i] = ok = True
                            break
                    if not ok:
                        errores.append(f"{t} p{pn + 1}: falta '{ch['c']}' de '{p.texto}'")
            # 2. acordes nuevos en su lugar
            for (pg, x0, x1, y0, y1, esperado, sx) in [x for x in col if x[0] == pn]:
                encontrados = [(x, cc, i) for i, (cc, x, y, cy) in enumerate(nuevos)
                               if not usados[i] and x0 - 0.3 <= x <= x1 + 0.3 and y0 - 1 <= cy <= y1 + 1]
                encontrados.sort()
                texto = "".join(cc for _, cc, _ in encontrados)
                for _, _, i in encontrados:
                    usados[i] = True
                if texto != esperado:
                    errores.append(f"{t} p{pn + 1}: esperado '{esperado}' encontrado '{texto}'")
            sobran = [nuevos[i][0] for i in range(len(nuevos)) if not usados[i]]
            if sobran:
                errores.append(f"{t} p{pn + 1}: caracteres sobrantes {''.join(sobran)[:40]}")
        out.close()
    total_err += len(errores)
    n = sum(len(v["acordes"]) for v in det.values())
    print(f"{c['id']}: {n} acordes | comprimidos (todas las tonalidades): {comprimidos} | "
          f"págs tapadas: {tapadas} | errores: {len(errores)}")
    if omis:
        print(f"    palabras con forma de acorde NO marcadas ({len(omis)}): {omis[:25]}")
    for e in errores[:6]:
        print("    ✖", e)
print("TOTAL errores:", total_err)

