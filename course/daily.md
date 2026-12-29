# The evening run

One lesson a day. In the evening the lecture goes out by email for the next day, and at the same moment its Arabic, practice, quiz and recall open on the site. The date on both is the same. Private things (the reader's address, the link and id of the page that saves their answers, their results) are given to the run separately and never written in this repository.

Words used here: **today** is the date in America/Chicago. **N** is `published` + 1 in `docs/course.json`. A lesson is **finished** when all five of its parts are in `done`, or when the reader says so in the chat.

## 1. Decide
1. If a lesson dated tomorrow is already uploaded, tonight's upload is done. Search the mail for `subject:"Daily Lecture" newer_than:3d` and look at the first words of each result for that lesson’s own number (`Day 8 |`, which is `published`, not N) and its date. (Do not search for those words themselves: Gmail finds nothing when a search holds `|`.) Sent already: stop. Not sent: do step 5 only.
2. Read the reader's saved days and error log.
3. **Go on** if every lesson dated before today is finished. Today's own lesson may still be open: evenings are for studying.
4. **Otherwise wait.** Upload nothing. On the first evening of a wait, send one short, kind email (same subject) that names the open lesson and links to it. On later evenings, send nothing. The next lesson takes the date after the evening it is sent, so the dates move by themselves.

## 2. Prepare
`git pull` the working branch, then `tools/setup.sh WORK` (skips what is already there).

## 3. Write the lesson
Follow `course/plan.md`. The title is in `docs/course.json`. Read yesterday's `script.txt` for what it promised about today.
- Use what the reader left: a missed quiz question comes back as a card after about 3, 7 and 21 days, and a question they wrote in Recall is answered in the lecture when it fits, or in the email's covering line.
- Look up every date, name, number, quotation and scholar's view before it goes in, and list the pages under `sources`. If something cannot be confirmed, leave it out.
- Near the end of week 12, write the titles for the next twelve weeks first.

## 4. Build, check, upload
1. `WORK/v/bin/python tools/build_lesson.py day-NNN …` (five to six minutes for a 30-minute lecture: run it in the background and write `day.json` meanwhile), then `tools/check_audio.py day-NNN WORK`.
2. In `docs/course.json`: raise `published`, add the day to `kinds`, and give it tomorrow's date in `dates`.
3. `tools/build_claude.py OUT --sounds WORK/sounds`, then `node tools/check_day.cjs N OUT SHOTS`. Look at the screenshots. Everything must pass.
4. Commit and push. Publish the new and changed files to the private copy. Wait until the public site serves the new `course.json`.

## 5. Email
1. `python3 tools/build_email.py day-NNN OUT --site LINK`.
2. Make a Gmail **draft** with `email.html` as the HTML body, copied exactly, and both files attached. The subject is always `Daily Lecture`.
3. `build_email.py day-NNN OUT --sent CHAT.jsonl` compares the draft with the file, letter by letter, Qur'an text included. If it differs, delete the draft and make it again.
4. Send the draft.

## Room
An email carries about 7.5 MB of files. `build_email.py` makes a smaller copy of the audio when it needs to, and 30 minutes is the most that fits. If Gmail still refuses the size, do not send the lecture without its audio: follow the last section.

On the site a 30-minute lecture is about 11 MB. When `docs/` passes 700 MB, tell the reader, and ask before removing `lecture.mp3` from the oldest lessons. Their words would stay, and the audio is also in the emails.

## If something goes wrong
Never upload or send half a lesson. Try the failed step once more. If it still fails, put `docs/` back as it was and send one short email that says tonight's lecture is not ready and will come tomorrow evening.
