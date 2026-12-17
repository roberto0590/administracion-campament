"""
separar_instrumentos.py — Separa cada alabanza en 6 pistas con Demucs (htdemucs_6s):
    vocals, drums, bass, guitar, piano, other
y las guarda en  <media>/<id>/stems/<pista>.mp3  (320 kbps, 44.1 kHz estéreo).

La lectura/escritura de audio se hace con ffmpeg (sin torchaudio) para máxima
compatibilidad. Se usa GPU (CUDA) si está disponible.

Uso:
    python separar_instrumentos.py --media ../../musica-media --ffmpeg C:/ruta/ffmpeg.exe [--solo id1,id2] [--forzar]
"""
import argparse
import json
import pathlib
import subprocess
import sys
import time

import numpy as np
import torch
from demucs.apply import apply_model
from demucs.pretrained import get_model

SR = 44100
PISTAS = ["vocals", "drums", "bass", "guitar", "piano", "other"]


def leer_audio(ffmpeg: str, archivo: pathlib.Path) -> np.ndarray:
    proc = subprocess.run(
        [ffmpeg, "-v", "error", "-i", str(archivo), "-ac", "2", "-ar", str(SR), "-f", "f32le", "pipe:1"],
        stdout=subprocess.PIPE, check=True)
    datos = np.frombuffer(proc.stdout, dtype=np.float32)
    return datos.reshape(-1, 2).T.copy()  # (2, muestras)


def escribir_mp3(ffmpeg: str, audio: np.ndarray, destino: pathlib.Path) -> None:
    destino.parent.mkdir(parents=True, exist_ok=True)
    tmp = destino.with_suffix(".tmp.mp3")
    entrelazado = np.ascontiguousarray(audio.T.astype(np.float32))
    subprocess.run(
        [ffmpeg, "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "pipe:0",
         "-codec:a", "libmp3lame", "-b:a", "320k", str(tmp)],
        input=entrelazado.tobytes(), check=True)
    tmp.replace(destino)


def main() -> int:
    for flujo in (sys.stdout, sys.stderr):
        try:
            flujo.reconfigure(encoding="utf-8", errors="replace")
        except AttributeError:
            pass
    ap = argparse.ArgumentParser()
    ap.add_argument("--media", required=True)
    ap.add_argument("--ffmpeg", default="ffmpeg")
    ap.add_argument("--catalogo", default=None)
    ap.add_argument("--solo", default="")
    ap.add_argument("--forzar", action="store_true")
    ap.add_argument("--modelo", default="htdemucs_6s")
    ap.add_argument("--shifts", type=int, default=1, help="Más shifts = algo más de calidad, más lento")
    args = ap.parse_args()

    media = pathlib.Path(args.media).resolve()
    solo = {s for s in args.solo.split(",") if s}
    ids = []
    if args.catalogo:
        ids = [c["id"] for c in json.loads(pathlib.Path(args.catalogo).read_text(encoding="utf-8"))["canciones"]]
    else:
        ids = sorted(p.name for p in media.iterdir() if p.is_dir())

    dispositivo = "cuda" if torch.cuda.is_available() else "cpu"
    print(f"Cargando modelo {args.modelo} en {dispositivo}…", flush=True)
    modelo = get_model(args.modelo)
    modelo.to(dispositivo).eval()
    nombres = list(modelo.sources)

    for cid in ids:
        if solo and cid not in solo:
            continue
        original = media / cid / "original.mp3"
        if not original.exists():
            continue
        stems_dir = media / cid / "stems"
        if not args.forzar and all((stems_dir / f"{p}.mp3").exists() for p in PISTAS):
            print(f"✔ {cid}: ya separado", flush=True)
            continue
        t0 = time.time()
        print(f"▶ {cid}: separando…", flush=True)
        wav = torch.from_numpy(leer_audio(args.ffmpeg, original))
        ref = wav.mean(0)
        media_ref, desv = ref.mean(), ref.std() + 1e-8
        entrada = ((wav - media_ref) / desv)[None].to(dispositivo)
        with torch.no_grad():
            salida = apply_model(modelo, entrada, shifts=args.shifts, split=True, overlap=0.25,
                                 progress=True, device=dispositivo)[0]
        salida = (salida * desv + media_ref).cpu().numpy()
        for i, nombre in enumerate(nombres):
            escribir_mp3(args.ffmpeg, np.clip(salida[i], -1, 1), stems_dir / f"{nombre}.mp3")
        print(f"  ✔ {cid}: {len(nombres)} pistas en {time.time() - t0:.0f}s", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())

