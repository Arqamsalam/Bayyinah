#!/usr/bin/env python3
"""Turn docs/lessons/day-NNN/script.txt into audio, timings and an ElevenReader text file.

Usage: build_lesson.py day-001 --model kokoro-v1.0.onnx --voices voices-v1.0.bin --quran quran.json
Needs: pip install kokoro-onnx soundfile, and ffmpeg.

script.txt:  "## Heading", "A: line", "B: line", "AR: surah:ayah" (shown, not spoken; add @-4 for its last 4 words), [pause]
"""
import argparse, json, re, subprocess, tempfile, os
from concurrent.futures import ProcessPoolExecutor
import numpy as np

SR = 24000
VOICE = {"A": ("bm_george", 0.95), "B": ("bf_emma", 0.97)}
PAUSE = 5.0
# Spellings the English voice reads correctly. Only the audio uses these.
SAY = {"Qur'an": "Kur-aan", "Seerah": "Seera", "Bukhari": "Bookhaaree", "Jibreel": "Jibreel",
       "Al-Israa": "al Israa", "Surah": "Soora", "Allah": "Allaah", "hadith": "hadeeth", "Hadith": "Hadeeth",
       "Roediger": "Roadigger", "Karpicke": "Karpicky", "Ameen": "Ah-meen"}

def spoken(t):
    for k, v in SAY.items():
        t = re.sub(rf"\b{re.escape(k)}\b", v, t)
    t = re.sub(r"\b[A-Z]{2,}\b", lambda m: m[0].lower(), t)   # CAPS is emphasis, not an acronym
    return t.replace("...", ",")

def sentences(t):
    return [s for s in re.split(r"(?<=[.!?])\s+(?=[A-Z])", t.strip()) if s]

_k = None
def _init(m, v):
    global _k
    import onnxruntime as ort
    from kokoro_onnx import Kokoro
    o = ort.SessionOptions(); o.intra_op_num_threads = 1
    _k = Kokoro.from_session(ort.InferenceSession(m, o, providers=["CPUExecutionProvider"]), v)

def _tts(job):
    who, text = job
    voice, speed = VOICE[who]
    a, _ = _k.create(spoken(text), voice=voice, speed=speed, lang="en-gb")
    loud = np.where(np.abs(a) > 0.01)[0]
    return a[max(0, loud[0] - 480): loud[-1] + 1200] if len(loud) else a

def main():
    p = argparse.ArgumentParser()
    p.add_argument("day"); p.add_argument("--model", required=True)
    p.add_argument("--voices", required=True); p.add_argument("--quran", required=True)
    a = p.parse_args()
    d = os.path.join(os.path.dirname(__file__), "..", "docs", "lessons", a.day)
    quran = {c["id"]: c for c in json.load(open(a.quran, encoding="utf8"))}
    turns, jobs, section = [], [], None
    for line in open(os.path.join(d, "script.txt"), encoding="utf8"):
        line = line.strip()
        if not line: continue
        if line.startswith("## "): section = line[3:]; turns.append({"h": section}); continue
        who, text = line.split(": ", 1)
        if who == "AR":
            ref, _, last = text.partition("@-")               # "20:114@-4" shows only the last 4 words
            s, v = map(int, ref.split(":"))
            words = quran[s]["verses"][v - 1]["text"].split()
            turns.append({"ar": " ".join(words[-int(last):] if last else words), "ref": ref}); continue
        t = {"w": who, "s": []}
        for piece in re.split(r"(\[pause\])", text):
            if piece == "[pause]": t["s"].append({"p": 1})
            else:
                for s in sentences(piece):
                    t["s"].append({"x": s, "j": len(jobs)}); jobs.append((who, s))
        turns.append(t)
    with ProcessPoolExecutor(os.cpu_count(), initializer=_init, initargs=(a.model, a.voices)) as ex:
        clips = list(ex.map(_tts, jobs))
    out, pos = [], 0.0
    def push(x):
        nonlocal pos
        out.append(x); pos += len(x) / SR
    gap = lambda s: push(np.zeros(int(s * SR), dtype=np.float32))
    gap(0.4)
    for t in turns:
        if "h" in t: gap(0.9); t["t"] = round(pos, 2); continue
        if "ar" in t: continue
        for s in t["s"]:
            s["t"] = round(pos, 2)
            if "p" in s: gap(PAUSE)
            else: push(clips[s.pop("j")]); gap(0.28)
        gap(0.3)
    gap(0.8)
    import soundfile as sf
    with tempfile.NamedTemporaryFile(suffix=".wav") as f:
        sf.write(f.name, np.concatenate(out), SR)
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", f.name, "-af", "loudnorm=I=-17:TP=-1.5:LRA=11",
                        "-ar", "44100", "-ac", "1", "-b:a", "64k", os.path.join(d, "lecture.mp3")], check=True)
    json.dump({"duration": round(pos, 2), "turns": turns}, open(os.path.join(d, "transcript.json"), "w", encoding="utf8"),
              ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(d, "lecture.txt"), "w", encoding="utf8") as f:
        for t in turns:
            if "w" in t:
                f.write(f"Host {t['w']}: " + " ".join("[pause]" if "p" in s else s["x"] for s in t["s"]) + "\n\n")
            elif "ar" in t: f.write(f"Host A: {t['ar']}\n\n")
    print(f"{a.day}: {pos/60:.1f} min, {len(jobs)} sentences")

if __name__ == "__main__": main()
