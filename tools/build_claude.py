#!/usr/bin/env python3
"""Package the site in docs/ for hosting as a private page on Claude, where progress is saved to the reader's account.

    python3 tools/build_claude.py OUT_DIR [--sounds CACHE_DIR]

It copies the site, writes a hosted index.html, and downloads the recitations the lessons use (a hosted page
cannot play sound from another website). Publish every file in OUT_DIR. The page needs these capabilities:
    {"db": {}, "user": {}, "downloads": true, "ui": {"claims": "all"}}
"""
import argparse, json, pathlib, shutil, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent / 'docs'
RECITER = 'https://everyayah.com/data/Husary_128kbps/'
INDEX = '''<!DOCTYPE html>
<html lang="en" data-host="claude">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Bayyinah course and placement</title>
<meta name="claude:search" content="A daily course in Seerah, Arabic, Qur'an, hadith and clear thinking, with a placement test. Each part opens when the one before it is finished: an audio lecture with its words lighting up, Arabic words, practice, a quiz and written recall. Night-sky design with seven lattice doors that open to dawn. Also: online course, learning app, study tracker, placement exam.">
<link rel="stylesheet" href="assets/app.css">
</head>
<body>
<a class="skip" href="#main">Skip to the lesson</a>
<main id="main" tabindex="-1"><p class="boot">Opening the door…</p></main>
<div id="player" hidden></div>
<div id="toast" role="status" aria-live="polite"></div>
<script src="assets/app.js" type="module"></script>
</body>
</html>
'''


def refs():
    """Every ayah that some lesson or paper plays."""
    found = set()
    for f in ROOT.glob('lessons/*/*.json'):
        d = json.loads(f.read_text())
        if f.name == 'day.json':
            found |= {w['ref'] for w in d['arabic']['words']}
            sh = d['arabic']['shadow']
            found |= {f"{sh['surah']}:{i + 1}" for i in range(len(sh['ayat']))}
        elif f.name == 'paper.json':
            found |= {q['play'] for t in d['topics'] for q in t['items'] if q.get('play')}
        elif f.name == 'open.json':
            found |= {r for t in d['tasks'] for r in t.get('play', [])}
    return sorted(found)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('out', type=pathlib.Path)
    ap.add_argument('--sounds', type=pathlib.Path, help='keep downloaded recitations here')
    a = ap.parse_args()
    if a.out.exists() and any(a.out.iterdir()):
        ap.error(f'{a.out} is not empty')
    keep = a.sounds or a.out / 'recite'
    skip = shutil.ignore_patterns('index.html', 'manifest.webmanifest', '.nojekyll', 'script.txt', 'icon.svg', 'icon-180.png')
    shutil.copytree(ROOT, a.out, ignore=skip, dirs_exist_ok=True)
    (a.out / 'index.html').write_text(INDEX)
    (a.out / 'recite').mkdir(exist_ok=True)
    keep.mkdir(parents=True, exist_ok=True)
    for ref in refs():
        s, v = map(int, ref.split(':'))
        name = f'{s:03d}{v:03d}.mp3'
        if not (keep / name).exists():
            with urllib.request.urlopen(RECITER + name) as r:
                data = r.read()
            if len(data) < 5000 or not (data[:3] == b'ID3' or data[0] == 0xff):
                raise SystemExit(f'{name} is not a sound file')
            (keep / name).write_bytes(data)
        if keep != a.out / 'recite':
            shutil.copy(keep / name, a.out / 'recite' / name)
    files = [f for f in a.out.rglob('*') if f.is_file()]
    print(f'{len(files)} files, {sum(f.stat().st_size for f in files) / 1e6:.1f} MB, {len(refs())} recitations')


if __name__ == '__main__':
    main()
