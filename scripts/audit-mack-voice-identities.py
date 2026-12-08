#!/usr/bin/env python3
"""Compare speaker embeddings for matching Mack audition lines, on CPU only.

This is a screening aid, not proof that synthetic voices are perceptually
distinct. Listen to candidate pairs before selecting Mack's permanent voice.
"""
from __future__ import annotations

import argparse
import itertools
import json
from pathlib import Path

DEFAULT_MANIFEST = Path("apps/web/.data/mack-auditions/manifest.json")
MODEL = "speechbrain/spkrec-ecapa-voxceleb"
LIKELY_DISTINCT_BELOW = 0.65
LIKELY_SIMILAR_ABOVE = 0.80


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", type=Path, default=DEFAULT_MANIFEST)
    args = parser.parse_args()
    manifest_path = args.manifest
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))

    try:
        import numpy as np
        import soundfile as sf
        import torch
        import torchaudio.functional as AF
        from speechbrain.inference.speaker import EncoderClassifier
    except ImportError as exc:
        raise SystemExit("Install speechbrain, torchaudio, soundfile and numpy on the audit host.") from exc

    classifier = EncoderClassifier.from_hparams(
        source=MODEL,
        run_opts={"device": "cpu"},
        savedir=".cache/speechbrain-ecapa-voxceleb",
    )
    # Explicitly keep this audit off the RTX so it cannot evict or contend with
    # model-generation workloads.
    embeddings: dict[tuple[str, str, str], torch.Tensor] = {}
    lookup = {(item["engine"], item["voiceId"], item["lineId"]): item for item in manifest["items"]}
    engines = sorted({key[0] for key in lookup})
    voices = sorted({key[1] for key in lookup})
    for engine in engines:
        for voice in voices:
            for line in sorted({key[2] for key in lookup if key[:2] == (engine, voice)}):
                item = lookup[(engine, voice, line)]
                audio, sample_rate = sf.read(manifest_path.parent / item["audio"], dtype="float32", always_2d=True)
                mono = torch.from_numpy(audio.mean(axis=1)).unsqueeze(0)
                if sample_rate != 16000:
                    mono = AF.resample(mono, sample_rate, 16000)
                with torch.inference_mode():
                    embedding = classifier.encode_batch(mono).squeeze().cpu()
                embeddings[(engine, voice, line)] = torch.nn.functional.normalize(embedding, dim=0)

    comparisons = []
    for engine in engines:
        for left, right in itertools.combinations(voices, 2):
            shared_lines = sorted({key[2] for key in lookup if key[:2] == (engine, left)} &
                                  {key[2] for key in lookup if key[:2] == (engine, right)})
            scores = [float(torch.dot(embeddings[(engine, left, line)], embeddings[(engine, right, line)]))
                      for line in shared_lines]
            if len(scores) < 3:
                verdict = "insufficient matching lines"
            elif float(np.mean(scores)) < LIKELY_DISTINCT_BELOW:
                verdict = "likely different speaker timbre; confirm by listening"
            elif float(np.mean(scores)) >= LIKELY_SIMILAR_ABOVE:
                verdict = "likely similar speaker identity; delivery may account for differences"
            else:
                verdict = "inconclusive; confirm by listening"
            comparisons.append({
                "engine": engine,
                "voiceA": left,
                "voiceB": right,
                "matchingLines": len(scores),
                "meanCosineSimilarity": round(float(np.mean(scores)), 4) if scores else None,
                "minCosineSimilarity": round(min(scores), 4) if scores else None,
                "maxCosineSimilarity": round(max(scores), 4) if scores else None,
                "screeningResult": verdict,
            })

    report = {
        "format": "mack-studio-voice-identity-audit",
        "version": 1,
        "embeddingModel": MODEL,
        "modelLicense": "Apache-2.0 (SpeechBrain model card)",
        "device": "cpu",
        "method": "ECAPA-TDNN speaker embeddings; cosine similarity over the same spoken lines; aggregated by mean",
        "thresholds": {
            "likelyDistinctBelow": LIKELY_DISTINCT_BELOW,
            "likelySimilarAbove": LIKELY_SIMILAR_ABOVE,
            "warning": "Heuristic screening thresholds only. They are not validated for TTS and do not replace blinded listening.",
        },
        "comparisons": comparisons,
        "humanReviewRequired": True,
    }
    output = manifest_path.parent / "identity-audit.json"
    output.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    manifest["identityAudit"] = {"status": "complete; screening heuristics only", "report": output.name,
                                 "model": MODEL, "device": "cpu", "humanReviewRequired": True}
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote same-line identity screening for {len(comparisons)} voice pairs: {output}")


if __name__ == "__main__":
    main()
