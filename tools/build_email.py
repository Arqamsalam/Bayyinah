#!/usr/bin/env python3
"""Write the evening email for a lesson: the whole lecture to read, with the audio to attach.

    python3 tools/build_email.py day-009 OUT_DIR --site https://...

Makes OUT_DIR/email.html and the two files to attach, and prints how to name them in the Gmail tool.
That tool carries about 7.5 MB of files in one email, so a long lecture is attached in the clearest copy that fits.
The site keeps the full one.
The date comes from `dates` in docs/course.json. --site is where the reader does the practice and the quiz: it is
passed in, never written here, because that page is private.

    python3 tools/build_email.py day-009 OUT_DIR --sent CHAT.jsonl

checks that the last draft or email made in that chat holds exactly email.html.
"""
import argparse, datetime, hashlib, html, json, pathlib, shutil, subprocess, sys, unicodedata

DOCS = pathlib.Path(__file__).resolve().parent.parent / 'docs'
long = lambda d: f'{d:%A}, {d:%B} {d.day}'
e = lambda t: html.escape(t, quote=False)
ROOM = 7.22e6                                                     # bytes of audio that fit beside the text

def audio(src, dst, seconds):
    if src.stat().st_size <= ROOM: return shutil.copy(src, dst)
    rate = next((k for k in (48, 40, 32) if seconds * k * 125 <= ROOM), None)
    if not rate: sys.exit(f'{seconds / 60:.1f} minutes does not fit in an email: 30 is the most')
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(src), '-ar', '24000', '-ac', '1', '-b:a', f'{rate}k', '-compression_level', '0', str(dst)], check=True)
    if dst.stat().st_size > ROOM + 2e4: sys.exit(f'{dst.name} came out too big')
    print(f'email copy at {rate}k')

def main():
    a = argparse.ArgumentParser(); a.add_argument('day'); a.add_argument('out'); a.add_argument('--site'); a.add_argument('--sent')
    o = a.parse_args(); out = pathlib.Path(o.out); n = int(o.day[-3:])
    if o.sent: return check(out, o.sent)
    course = json.loads((DOCS / 'course.json').read_text()); L = DOCS / 'lessons' / o.day
    day, t = json.loads((L / 'day.json').read_text()), json.loads((L / 'transcript.json').read_text())
    date = datetime.date.fromisoformat(course['dates'][str(n)]); after = date + datetime.timedelta(days=1)
    w, d = divmod(n - 1, 7); title = lambda k: course['titles'][(k - 1) // 7 - 1][(k - 1) % 7]
    mins, rest = round(t['duration'] / 60), sum(day['minutes'][1:])
    top = f'Day {n} | Week {w} D{d + 1} | {day["title"]} | Lecture for {long(date)}, {date.year} | about {mins} minutes of audio'
    names = [f'Day {n} lecture.mp3', f'Day {n} lecture.txt']
    listen = f'Play “{names[0]}”, attached to this email, or read the lecture below. About {mins} minutes.'
    then = f'Open the website and tap “I heard it in my email”. Then come the Arabic, practice, quiz and recall. About {rest} minutes.'
    foot = [f'Next: Day {n + 1}, “{title(n + 1)}”, for {long(after)}. It comes on {date:%A} evening.',
            'If you fall more than a day behind, the next lecture waits for you and the dates move along.',
            f'For ElevenReader, open the attached “{names[1]}”.']
    H = [f'<div style="font:17px/1.6 Georgia,serif;max-width:620px;margin:0 auto">', f'<p style="font-size:14px">{e(top)}</p>',
         f'<h1 style="font-size:28px;line-height:1.2;margin:0">{e(day["title"])}</h1>', f'<p>{e(day["sub"])}</p>',
         f'<h2 style="font-size:20px">For {long(date)}</h2>', f'<p><b>1. Listen.</b> {e(listen)}</p>', f'<p><b>2. Practice and quiz.</b> {e(then)}</p>',
         f'<p><a href="{html.escape(o.site)}" style="display:inline-block;background:#141f55;color:#fff;padding:13px 22px;border-radius:10px;text-decoration:none"><b>Open the practice and quiz</b></a></p>',
         '<p style="font-size:15px"><b>Chapters</b><br>' + '<br>'.join(f'{int(x["t"] // 60)}:{int(x["t"] % 60):02d} {e(x["h"])}' for x in t['turns'] if 'h' in x) + '</p>', '<hr>']
    for x in t['turns']:
        if 'h' in x: H.append(f'<h2 style="font-size:20px">{e(x["h"])}</h2>')
        elif 'ar' in x:
            H.append(f'<p dir="rtl" lang="ar" style="font-size:25px;line-height:2;text-align:right">{x["ar"]}</p><p style="font-size:14px">Qur’an {x["ref"]}</p>')
        else:
            who = 'Teacher' if x['w'] == 'A' else 'Student'; parts = ['(Your turn: answer aloud.)' if s.get('p') else s['x'] for s in x['s']]
            H.append(f'<p><b>{who}:</b> {e(" ".join(parts))}</p>')
    H.append('<hr><p style="font-size:14px"><b>Sources</b><br>' + '<br>'.join(f'<a href="{html.escape(u)}">{e(s)}</a>' for s, u in day['sources']) + '</p>')
    H.append('<p style="font-size:14px">' + '<br>'.join(map(e, foot)) + '</p></div>')
    out.mkdir(parents=True, exist_ok=True)
    (out / 'email.html').write_text('\n'.join(H))
    for src, name in zip(('lecture.mp3', 'lecture.txt'), names):
        f = out / name; audio(L / src, f, t['duration'])
        print(name, f'sha256:{hashlib.sha256(f.read_bytes()).hexdigest()}:{f.resolve()}')
    print(top); print(len('\n'.join(H)), 'characters of html')

def check(out, chat):
    last = None
    for line in open(chat):
        if 'mcp__Gmail__' not in line: continue
        c = json.loads(line).get('message', {}).get('content')
        for x in c if isinstance(c, list) else []:
            if x.get('type') == 'tool_use' and x['name'] in ('mcp__Gmail__create_draft', 'mcp__Gmail__send_message') and 'htmlBody' in x['input']: last = x['input']
    if not last: sys.exit('no email found in that chat')
    same = lambda t: unicodedata.normalize('NFC', t).strip().split('\n')   # one letter with its mark can be stored in two equal ways
    got, want = same(last['htmlBody']), same((out / 'email.html').read_text())
    diff = [(i, g, w) for i, (g, w) in enumerate(zip(got, want), 1) if g != w]
    for i, g, w in diff[:5]: print(f'line {i}\n  got  {g[:300]}\n  want {w[:300]}')
    if diff or len(got) != len(want): sys.exit(f'not the same: {len(diff)} lines differ, {len(got)} lines for {len(want)}')
    print('exact:', last['subject'], last['to'], [f['filename'] for f in last.get('attachments', [])])
main()
