#!/usr/bin/env python3
"""Turn docs/lessons/day-NNN/script.txt into audio, timings and an ElevenReader text file.

Usage: build_lesson.py day-001 --model kokoro-v1.0.onnx --voices voices-v1.0.bin --quran quran.json
Needs: pip install kokoro-onnx soundfile, and ffmpeg.

script.txt:  "## Heading", "A: line", "B: line", "AR: surah:ayah", [pause]
An AR line is shown, not spoken. Add @-4 for its last 4 words, @8 for its first 8, or " @play" to put
Shaykh al-Husary's recitation of the whole ayah into the lecture (kept in --sounds).
"""
import argparse, json, re, subprocess, tempfile, os, urllib.request
from concurrent.futures import ProcessPoolExecutor
import numpy as np

SR = 24000
VOICE = {"A": ("bm_george", 0.95), "B": ("bf_emma", 0.97)}
PAUSE = 5.0
# Spellings the English voice reads correctly. Only the audio uses these.
SAY = {"Qur'an": "Kur-aan", "Seerah": "Seera", "Bukhari": "Bookhaaree", "Jibreel": "Jibreel",
       "Al-Israa": "al Israa", "Surah": "Soora", "Allah": "Allaah", "hadith": "hadeeth", "Hadith": "Hadeeth",
       "LAW": "lau", "nun": "noon", "Nun": "Noon", "lam": "laam", "Lam": "Laam", "ya": "yaa", "Ya": "Yaa", "ba": "baa", "Ba": "Baa", "ikhfa": "ikh-faa", "izhar": "iz-haar", "Izhar": "Iz-haar", "idgham": "id-ghaam", "Idgham": "Id-ghaam", "iqlab": "iq-laab", "ghunnah": "ghoonna", "laysa": "lay-sa", "Laysa": "Lay-sa", "Zayd": "Zaid", "Hanafi": "Hanafee", "Roediger": "Roadigger", "Karpicke": "Karpicky", "Ameen": "Ah-meen"}

# Names no spelling gets right, given as sounds instead. MARK is a made-up word that holds the place.
MARK = "zorb"
SOUND = {"IDHA": "ˈɪðaː", "Al-Anbiyaa": "alambijˈaː", "Al-Hujurat": "alhʊdʒʊɹˈaːt", "Al-Ghazali": "alɡazˈaːli",
         "Al-Zamakhshari": "azzamaxʃˈaɹi", "Al-Qurtubi": "alqˈʊɹtʊbi", "Al-Jurjani": "aldʒʊrdʒˈaːni", "Sibawayh": "siːbawˈajh", "Al-Jamzuri": "aldʒamzˈuːɹi", "dhal": "ðˈaːl", "Hayyan": "hajjˈaːn", "Al-Jassas": "aldʒasˈaːs", "Musa": "mˈuːsaː"}
RECITER = "https://everyayah.com/data/Husary_128kbps/"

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
    names = re.findall("|".join(rf"\b{re.escape(k)}\b" for k in SOUND), text)
    for k in names: text = re.sub(rf"\b{re.escape(k)}\b", MARK, text)
    text = spoken(text)
    if names:                                                 # turn the line into sounds, then put each name in its place
        sounds = _k.tokenizer.phonemize(text, "en-gb"); places = r"[ˈˌ]?z[ˈˌ]?ɔːb"
        assert len(re.findall(places, sounds)) == len(names), (text, sounds)
        for k in names: sounds = re.sub(places, SOUND[k], sounds, count=1)
        a, _ = _k.create(sounds, voice=voice, speed=speed, lang="en-gb", is_phonemes=True)
    else: a, _ = _k.create(text, voice=voice, speed=speed, lang="en-gb")
    loud = np.where(np.abs(a) > 0.01)[0]
    return a[max(0, loud[0] - 480): loud[-1] + 1200] if len(loud) else a

def recitation(ref, keep):
    s, v = map(int, ref.split(":")); name = f"{s:03d}{v:03d}.mp3"; path = os.path.join(keep, name)
    if not os.path.exists(path):
        os.makedirs(keep, exist_ok=True); urllib.request.urlretrieve(RECITER + name, path)
    raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", path, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], check=True, capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32)

def plain_arabic(x):
    """Vowel signs a listening app can read: the same steps as plainArabic in app.js."""
    x = re.sub("([\u064e-\u0650])[\u06e2\u06ed]", lambda m: chr(ord(m[1]) - 3), x.replace("\u0652", ""))
    x = x.translate({0x657: 0x64b, 0x65e: 0x64c, 0x656: 0x64d, 0x6e1: 0x652})
    return " ".join(re.sub("[\u06d6-\u06ed\u0640]", "", x).split())

def write(d, transcript):
    """transcript.json for the page, lecture.txt for a listening app. One voice needs no labels."""
    turns = transcript["turns"]; two = any(t.get("w") == "B" for t in turns)
    json.dump(transcript, open(os.path.join(d, "transcript.json"), "w", encoding="utf8"), ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(d, "lecture.txt"), "w", encoding="utf8") as f:
        for t in turns:
            if "h" in t: f.write(t["h"] + ".\n\n")
            elif "ar" in t: f.write(plain_arabic(t["ar"]) + "\n\n")
            else: f.write(({"A": "Teacher: ", "B": "Student: "}[t["w"]] if two else "") + " ".join("... ... ..." if "p" in s else s["x"] for s in t["s"]) + "\n\n")

def main():
    p = argparse.ArgumentParser()
    p.add_argument("day"); p.add_argument("--text", action="store_true", help="no audio: the reader listens in an app of their own"); p.add_argument("--model")
    p.add_argument("--voices"); p.add_argument("--quran", required=True)
    p.add_argument("--sounds", default="sounds", help="folder for downloaded recitations")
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
            play = text.endswith(" @play"); text = text.removesuffix(" @play")
            ref, _, part = text.partition("@")                # "20:114@-4" shows only the last 4 words, "@4" the first 4
            s, v = map(int, ref.split(":"))
            words = quran[s]["verses"][v - 1]["text"].split()
            if part: words = words[int(part):] if part[0] == "-" else words[:int(part)]
            assert not (part and play), "a recitation is always the whole ayah"
            turns.append({"ar": " ".join(words), "ref": ref, **({"play": 1} if play else {})}); continue
        t = {"w": who, "s": []}
        for piece in re.split(r"(\[pause\])", text):
            if piece == "[pause]": t["s"].append({"p": 1})
            else:
                for s in sentences(piece):
                    t["s"].append({"x": s, "j": len(jobs)}); jobs.append((who, s))
        turns.append(t)
    if a.text:
        for t in turns:
            t.pop("play", 0)
            for s in t.get("s", []): s.pop("j", 0)
        write(d, {"turns": turns}); print(f"{a.day}: {sum(len(s.split()) for _, s in jobs)} words, text only"); return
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
        if "ar" in t:
            if t.pop("play", 0): gap(0.5); t["t"] = round(pos, 2); push(recitation(t["ref"], a.sounds)); gap(0.7)
            continue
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
                        "-ar", "24000", "-ac", "1", "-b:a", "48k", os.path.join(d, "lecture.mp3")], check=True)
    write(d, {"duration": round(pos, 2), "turns": turns})
    print(f"{a.day}: {pos/60:.1f} min, {len(jobs)} sentences")

if __name__ == "__main__": main()
