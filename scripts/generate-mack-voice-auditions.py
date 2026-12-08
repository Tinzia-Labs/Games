#!/usr/bin/env python3
"""Render local Kokoro audition clips for Mack Studio; no network service is used."""
import argparse
from pathlib import Path


VOICES = ("af_heart", "af_bella", "af_nicole", "am_adam", "am_michael")
LINE = "The trivia is loading. The host is not. That part is intentional."


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=Path("apps/web/public/audio/smack-attack/voices"))
    args = parser.parse_args()
    try:
        import numpy as np
        import soundfile as sf
        from kokoro import KPipeline
    except ImportError as exc:
        raise SystemExit("Install kokoro, soundfile and numpy in a local CPU Python environment first.") from exc

    args.out.mkdir(parents=True, exist_ok=True)
    pipeline = KPipeline(lang_code="a")
    for voice in VOICES:
        path = args.out / f"{voice}.wav"
        if path.exists():
            continue
        clips = [audio for _, _, audio in pipeline(LINE, voice=voice) if audio is not None]
        if not clips:
            raise SystemExit(f"Kokoro returned no audio for {voice}.")
        sf.write(path, np.concatenate(clips), 24000)
        print(f"Wrote {path}")


if __name__ == "__main__":
    main()
