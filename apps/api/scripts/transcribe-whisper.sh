#!/bin/sh
# Linux adapter for whisper.cpp. The shared state directory must support flock.
set -eu
umask 077

if [ "${1:-}" = "--check" ]; then
  : "${TRANSCRIPTION_STATE_DIR:?TRANSCRIPTION_STATE_DIR is required}"
  : "${WHISPER_MODEL:?WHISPER_MODEL is required}"
  [ -r "$WHISPER_MODEL" ] || { echo 'Whisper model is not readable' >&2; exit 1; }
  for program in flock ffmpeg whisper-cli; do
    command -v "$program" >/dev/null 2>&1 || { echo "$program is not available" >&2; exit 1; }
  done
  mkdir -p "$TRANSCRIPTION_STATE_DIR"
  check=$(mktemp "$TRANSCRIPTION_STATE_DIR/.check.XXXXXXXX")
  rm -f "$check"
  exit 0
fi

if [ "${1:-}" != "--locked" ]; then
  [ "$#" -eq 2 ] || { echo 'Expected job UUID and recording path' >&2; exit 2; }
  job=$1
  case "$job" in *[!0-9a-fA-F-]*|'') echo 'Invalid job UUID' >&2; exit 2;; esac
  [ "${#job}" -eq 36 ] || { echo 'Invalid job UUID' >&2; exit 2; }
  : "${TRANSCRIPTION_STATE_DIR:?TRANSCRIPTION_STATE_DIR is required}"
  mkdir -p "$TRANSCRIPTION_STATE_DIR"
  exec flock -x "$TRANSCRIPTION_STATE_DIR/$job.lock" "$0" --locked "$job" "$2"
fi

job=$2
recording=$3
: "${TRANSCRIPTION_STATE_DIR:?TRANSCRIPTION_STATE_DIR is required}"
: "${WHISPER_MODEL:?WHISPER_MODEL is required}"
state=$TRANSCRIPTION_STATE_DIR
result=$state/$job.txt
if [ -f "$result" ]; then
  cat "$result"
  exit 0
fi

work=$(mktemp -d "$state/$job.XXXXXXXX")
parts=$state/$job.parts
mkdir -p "$parts"
trap 'rm -rf "$work"' EXIT
trap 'exit 143' HUP INT TERM
# Limit individual inference inputs to ten minutes. An audio-less file fails.
ffmpeg -nostdin -v error -i "$recording" -map 0:a:0 -ac 1 -ar 16000 \
  -c:a pcm_s16le -f segment -segment_time 600 -reset_timestamps 1 \
  "$work/segment-%06d.wav" >&2
set -- "$work"/segment-*.wav
[ -f "$1" ] || { echo 'No audio segments found' >&2; exit 1; }
: > "$work/transcript.txt"
for segment do
  segment_name=${segment##*/}
  completed_part=$parts/${segment_name%.wav}.txt
  if [ ! -f "$completed_part" ]; then
    whisper-cli -m "$WHISPER_MODEL" -l "${WHISPER_LANGUAGE:-auto}" \
      -f "$segment" -otxt -of "$work/part" >&2
    [ -f "$work/part.txt" ] || { echo 'whisper-cli did not produce text' >&2; exit 1; }
    mv "$work/part.txt" "$completed_part"
  fi
  cat "$completed_part" >> "$work/transcript.txt"
  printf '\n' >> "$work/transcript.txt"
  rm -f "$segment"
done
# Publish the complete result before returning it to the worker.
mv "$work/transcript.txt" "$result"
rm -rf "$parts"
cat "$result"
