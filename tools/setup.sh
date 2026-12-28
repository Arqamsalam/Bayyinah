#!/usr/bin/env bash
# Fetch what a new lesson needs into WORK: the voice model, a listening model, the Qur'an text and a Python for them. Safe to run again.
#   tools/setup.sh WORK
set -euo pipefail
W=${1:?folder}; mkdir -p "$W/model" "$W/pk" "$W/sounds"
pip_part() { [ -x "$W/v/bin/python" ] || python3 -m venv "$W/v"; "$W/v/bin/python" -c 'import kokoro_onnx, soundfile, sherpa_onnx' 2>/dev/null || "$W/v/bin/pip" -q install kokoro-onnx soundfile sherpa-onnx; }
model_part() { local u=https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0
  for f in kokoro-v1.0.onnx voices-v1.0.bin; do [ -s "$W/model/$f" ] || { curl -fsSL -o "$W/model/$f.part" "$u/$f"; mv "$W/model/$f.part" "$W/model/$f"; }; done; }
quran_part() { local d=$W/pk/quran-json-3.1.2; [ -s "$d/package/dist/quran.json" ] || { (cd "$W/pk" && npm pack quran-json@3.1.2 --silent >/dev/null); mkdir -p "$d"; tar xzf "$W/pk/quran-json-3.1.2.tgz" -C "$d"; }; }
ear_part() { local n=sherpa-onnx-whisper-base.en; [ -s "$W/asr/$n/base.en-tokens.txt" ] || { mkdir -p "$W/asr"; curl -fsSL "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/$n.tar.bz2" | tar xj -C "$W/asr"; }; }
pids=(); for part in pip_part model_part quran_part ear_part; do $part & pids+=($!); done
for p in "${pids[@]}"; do wait "$p"; done
command -v ffmpeg >/dev/null || { echo "ffmpeg is missing"; exit 1; }
echo "ready: $W"
