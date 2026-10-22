"""Generate the deterministic 4-second test tone used by the smoke test.

Run from anywhere: python tests/make_test_audio.py
The WAV is written next to this script.
"""
import math
import struct
import wave
from pathlib import Path

SAMPLE_RATE = 44100
DURATION_SECONDS = 4
NOTES = (261.63, 329.63, 392.0, 523.25)
TARGET = Path(__file__).resolve().with_name("test-tone.wav")


def build_frames() -> bytes:
    frames = []
    for i in range(SAMPLE_RATE * DURATION_SECONDS):
        t = i / SAMPLE_RATE
        frequency = NOTES[int(t * 2) % len(NOTES)]
        envelope = 0.45 * (0.5 + 0.5 * math.sin(2 * math.pi * 2 * t)) ** 2
        sample = max(-1.0, min(1.0, math.sin(2 * math.pi * frequency * t) * envelope))
        frames.append(struct.pack("<h", int(sample * 32767)))
    return b"".join(frames)


def main() -> None:
    with wave.open(str(TARGET), "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(SAMPLE_RATE)
        wav.writeframes(build_frames())
    print(f"wrote {TARGET} ({DURATION_SECONDS}s, {SAMPLE_RATE} Hz, mono)")


if __name__ == "__main__":
    main()
