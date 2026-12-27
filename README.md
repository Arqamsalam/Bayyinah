# Bayyinah

A year-long daily course as a static website: lecture (text and audio), Arabic, practice, quiz and recall.
Each part opens when the one before it is finished, and a day is only uploaded after the previous one is complete.

- `docs/` is the whole site. GitHub Pages serves it as is; there is no build step.
- `docs/course.json`: `published` is the number of days that are open.
- `docs/lessons/day-NNN/`: `script.txt` and `day.json` are written by hand; `lecture.mp3`, `lecture.txt` and `transcript.json` are generated.

## Adding the next day
1. Create `docs/lessons/day-NNN/` with `script.txt` and `day.json` (copy the shape of `day-001`).
2. Run `tools/build_lesson.py day-NNN` (its header explains the options).
3. Raise `published` in `docs/course.json` by one.

Run locally with `python3 -m http.server -d docs`.

Progress is kept in the browser's localStorage and is never sent anywhere.
Qur'an text comes from the `quran-json` package. Fonts: Amiri, Amiri Quran and Figtree (SIL Open Font License).
