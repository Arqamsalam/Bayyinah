# Writing ahead

The reader works at their own pace, inside the website. There are no dates and no emails. They copy the lecture text into a listening app, tap "I finished the lecture", and the next part opens. Each lesson that is uploaded opens as soon as the one before it is finished. So the only job is to stay well ahead of them.

Private things (the link and id of the page that saves their answers, their results) are given to the run separately and never written in this repository.

**Numbers.** Inside the files the placement is days 1 to 7, and the first lesson is `day-008`. The reader sees `day-008` as Day 1. In any text they can read, use the number they see: internal minus 7.

## Each run
1. `git pull` the working branch. N is `published` + 1 in `docs/course.json`.
2. Read the reader's saved days and error log.
3. Write the next **seven** lessons, or as many as can be done properly. Never lower the care to raise the count. Upload each finished lesson; never half of one.
4. Stop at the end of the titles in `docs/course.json`, and say that the next titles are needed.

## Each lesson
1. Follow `plan.md`. The title is in `docs/course.json`. Read the script before it for what it promised.
2. Use what the reader left: a missed quiz question comes back as a card, and a question written in Recall is answered in a lecture where it fits.
3. Look up every date, name, number, quotation and scholar's view before it goes in, and list the pages under `sources`. What cannot be confirmed is left out.
4. `python3 tools/build_lesson.py day-NNN --text --quran quran.json`
5. In `docs/course.json`, raise `published` and add `lesson` to `kinds`.
6. `tools/build_claude.py OUT --sounds WORK/sounds`, then `node tools/check_day.cjs N OUT SHOTS`. Everything must pass. Look at the screenshots.
7. Commit and push. Put the new and changed files in the private copy.

`tools/build_email.py` belongs to the earlier plan of evening emails and is not used.
