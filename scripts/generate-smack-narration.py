#!/usr/bin/env python3
"""Batch-render original question pack narration with local Kokoro CPU inference."""
import argparse
import hashlib
import json
from pathlib import Path
import re


def safe_name(value: str) -> str:
    return re.sub(r"[^a-zA-Z0-9_-]+", "-", value).strip("-").lower()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pack", type=Path, help="smack-attack-question-pack JSON")
    parser.add_argument("--out", type=Path, default=Path("public/audio/smack-attack"))
    parser.add_argument("--voice", default="af_heart", help="Kokoro voice id")
    parser.add_argument("--lang", default="a", help="Kokoro language code (a = American English)")
    parser.add_argument("--dry-run", action="store_true", help="write the deterministic batch manifest only")
    args = parser.parse_args()

    pack = json.loads(args.pack.read_text(encoding="utf-8"))
    if pack.get("format") != "smack-attack-question-pack" or not pack.get("rightsConfirmed"):
        raise SystemExit("Expected a rights-confirmed S’Mack Attack question pack.")
    jobs = []
    for question in pack.get("questions", []):
        qid = safe_name(str(question.get("id", "")))
        for key, line in (("intro", question.get("intro")), ("question", question.get("prompt")), ("explanation", question.get("explanation"))):
            if not qid or not isinstance(line, str) or not line.strip():
                continue
            digest = hashlib.sha256((args.voice + "\0" + line.strip()).encode()).hexdigest()[:12]
            jobs.append({"id": qid, "kind": key, "text": line.strip(), "voice": args.voice, "cacheKey": digest, "path": f"{qid}-{key}-{digest}.wav"})

    args.out.mkdir(parents=True, exist_ok=True)
    manifest = args.out / "manifest.json"
    manifest.write_text(json.dumps({"format": "smack-attack-audio-manifest", "version": 1, "voice": args.voice, "backend": "kokoro-local", "items": jobs}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    if args.dry_run:
        print(f"Wrote {len(jobs)} narration jobs to {manifest}")
        return

    try:
        import numpy as np
        import soundfile as sf
        from kokoro import KPipeline
    except ImportError as exc:
        raise SystemExit("Install kokoro, soundfile and numpy in your local CPU Python environment; gameplay does not need these packages.") from exc

    pipeline = KPipeline(lang_code=args.lang)
    for job in jobs:
        destination = args.out / job["path"]
        if destination.exists():
            continue
        clips = [audio for _, _, audio in pipeline(job["text"], voice=args.voice) if audio is not None]
        if not clips:
            raise SystemExit(f"Kokoro returned no audio for {job['id']} ({job['kind']}).")
        sf.write(destination, np.concatenate(clips), 24000)
    print(f"Rendered {len(jobs)} cacheable narration clips in {args.out}")


if __name__ == "__main__":
    main()
