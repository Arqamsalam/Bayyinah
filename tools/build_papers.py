#!/usr/bin/env python3
"""Turn course/papers/NNN-name.txt into docs/lessons/day-NNN/paper.json.

Usage: build_papers.py --quran quran.json

# id | title | what to teach if it is new | what to teach if it is known
?3 question (the number is the level, 1 to 5)     ~3 an ordering question
a: Arabic shown under it                          p: 18:10 (ayah to play)
* right answer   - wrong answer                   1 first event, 2 second...
! why
{12:4@7-10} is replaced by words 7 to 10 of that ayah, {12:4} by all of it.
"""
import argparse, glob, json, os, re, sys
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")

def main():
    p = argparse.ArgumentParser(); p.add_argument("--quran", required=True)
    quran = {c["id"]: c for c in json.load(open(p.parse_args().quran, encoding="utf8"))}
    def ayah(m):
        w = quran[int(m[1])]["verses"][int(m[2]) - 1]["text"].replace("۞", "").split()
        return " ".join(w[int(m[3]) - 1:int(m[4])] if m[3] else w)
    fill = lambda t: re.sub(r"\{(\d+):(\d+)(?:@(\d+)-(\d+))?\}", ayah, t)
    bad = longest = total = 0
    for path in sorted(glob.glob(os.path.join(ROOT, "course/papers/*.txt"))):
        topics, q = [], None
        for n, line in enumerate(open(path, encoding="utf8"), 1):
            line = line.strip()
            if not line: continue
            k, rest = line[0], line[1:].strip()
            if k == "#":
                i, title, new, known = [x.strip() for x in rest.split("|")]
                topics.append({"id": i, "title": title, "new": new, "known": known, "items": []})
            elif k in "?~":
                t = topics[-1]
                q = {"id": f"{t['id']}{len(t['items']) + 1}", "l": int(line[1]), "q": fill(line[2:].strip()), "o": []}
                if k == "~": q["order"] = 1
                t["items"].append(q)
            elif line.startswith("a:"): q["ar"] = fill(line[2:].strip())
            elif line.startswith("p:"): q["play"] = line[2:].strip()
            elif k == "*": q["o"].insert(0, fill(rest))       # the right answer is always o[0]; the site shuffles
            elif k == "-" or k.isdigit(): q["o"].append(fill(rest))
            elif k == "!": q["why"] = fill(rest)
            else: sys.exit(f"{path}:{n}: cannot read {line!r}")
        for t in topics:
            for q in t["items"]:
                total += 1
                if len(set(q["o"])) != len(q["o"]) or "why" not in q or not q.get("order") and len(q["o"]) != 4:
                    bad += 1; print("CHECK", os.path.basename(path), q["id"], q["q"])
                if not q.get("order"): longest += len(q["o"][0]) > max(map(len, q["o"][1:]))
        day = os.path.basename(path)[:3]; out = os.path.join(ROOT, f"docs/lessons/day-{day}"); os.makedirs(out, exist_ok=True)
        json.dump({"topics": topics}, open(os.path.join(out, "paper.json"), "w", encoding="utf8"), ensure_ascii=False, separators=(",", ":"))
        c = [q["l"] for t in topics for q in t["items"]]
        print(day, len(c), "questions; per level", [c.count(l) for l in range(1, 6)], "; per topic", [len(t["items"]) for t in topics])
    print(f"{total} questions, {bad} to check; the right answer is the longest in {longest / total:.0%} (chance is 25%)")

if __name__ == "__main__": main()
