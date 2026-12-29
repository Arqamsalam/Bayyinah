# Bayyinah

A year-long daily course as a static website: lecture (text and audio), Arabic, practice, quiz and recall.
Each part opens when the one before it is finished. One lesson is uploaded each evening for the next day, and its lecture is sent by email at the same time. If the reader falls more than a day behind, the next one waits.

- `docs/` is the whole site. GitHub Pages serves it as is; there is no build step.
- `docs/course.json`: `published` is the number of days that are open, and `dates` gives the date of each lesson. `placed` says the placement is over, so no browser asks for it again. Later dates are worked out by the page: one a day, never sooner than tomorrow.
- `course/daily.md` is the evening routine, step by step.
- `docs/lessons/day-NNN/`: `script.txt` and `day.json` are written by hand; `lecture.mp3`, `lecture.txt` and `transcript.json` are generated.

## Week 0: the placement
Day 1 is a lesson. Days 2 to 7 are a placement test: five papers (246 questions, levels 1 to 5) and one set of hands-on tasks.
- `course/papers/NNN-name.txt` holds the questions. Edit there, then run `tools/build_papers.py --quran quran.json`.
- The site scores each topic as Known (85% or more), Refresh (50% or more) or New, and copies a results message.
- In that message, `verbs7x` means question 7 of the topic `verbs`: x wrong but sure, w wrong and unsure, ? did not know, g right but unsure.
- Week 1 onwards is written from those results: skip what is Known, start where the knowledge runs out.

## Saving and resuming
Progress lives in the browser (`localStorage`), saved after every answer. Each tab writes only the day it has open, so an old tab cannot overwrite newer answers. `#/pause` makes a progress link that carries everything to another browser; opening one merges and never removes. The same page also accepts the placement results message; answers rebuilt from it have choice -2 where the message does not say what was picked, and any real answer replaces them.

## The copy that follows you between devices
GitHub Pages has no place to keep a reader's answers, so the same site can also be hosted as a private page on Claude, which does.
- `python3 tools/build_claude.py OUT --sounds CACHE` packages `docs/` for it, with the recitations included as files. Publish every file in `OUT`; the script's header lists the capabilities the page needs.
- There, each day is one private document (`data/users/<id>/day-N`), plus `log` for the error log. An answer is stored as `[choice, sure, right, time]`; option 0 is always the correct one, -1 means "I don't know", and -2 means missed, choice not recorded.
- Two devices are joined answer by answer, and the later answer wins. Nothing is ever removed.
- After changing a lesson or the player, publish both places.

## Adding the next day
1. Read `course/plan.md`: what the year covers, why, and how a day is written. Titles for weeks 1 to 12 are in `docs/course.json`.
2. Create `docs/lessons/day-NNN/` with `script.txt` and `day.json` (copy the shape of `day-008`; `day-001` is the older, longer kind).
3. Run `tools/build_lesson.py day-NNN` (its header explains the options).
4. In `docs/course.json`, raise `published` by one, add the day's kind (`lesson`, `paper` or `open`) to `kinds`, and its date to `dates`.
5. If `app.js` or `app.css` changed, raise the `?v=` number in `docs/index.html` and `app` in `docs/course.json` to the same number. Open tabs notice it and move to the new version by themselves.

6. `tools/check_day.cjs N` walks through the whole day, and `tools/build_email.py day-NNN` makes the email.

Run locally with `python3 -m http.server -d docs`.

Progress is kept in the browser's localStorage and is never sent anywhere.
Qur'an text comes from the `quran-json` package. Fonts: Amiri, Amiri Quran and Figtree (SIL Open Font License).
