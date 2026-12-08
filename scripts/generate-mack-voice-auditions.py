#!/usr/bin/env python3
"""Generate private, local Mack auditions with Qwen3-TTS and Chatterbox Turbo.

This script intentionally writes its output under an ignored public/audio folder
so Mack Studio can play local files without committing or publishing them. It
does not use a hosted TTS API, Kokoro, or browser speech synthesis.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

OUT_DEFAULT = Path("apps/web/public/audio/smack-attack/auditions")
QWEN_DESIGN = "Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign"
QWEN_CUSTOM = "Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice"
CHATTERBOX = "ResembleAI/chatterbox-turbo"
TARGET_LUFS = -18.0
PEAK_LIMIT_DBFS = -1.0

VOICES = {
    "smartass": {
        "name": "The Smartass",
        "design": "Natural American male voice in his late 30s, close-miked and conversational, confident but never announcer-like. Dry, precise sarcasm; relaxed lower-mid register; subtle breath and small amused pauses. Human timing, understated punchlines, no synthetic polish or exaggerated character voice.",
        "speaker": "Ryan",
    },
    "showman": {
        "name": "The Showman",
        "design": "Natural American male voice in his early 40s, charismatic and playful with a warm, resonant mid-low register. He enjoys the room and builds anticipation with flexible rhythm, but stays conversational and avoids a booming radio-announcer delivery. Clear consonants, genuine amusement, quick comedic pivots.",
        "speaker": "Aiden",
    },
    "radio-veteran": {
        "name": "The Radio Veteran",
        "design": "Mature American male voice, seasoned and intimate, warm chest resonance with a slight natural rasp. Effortlessly articulate and controlled, with long-earned confidence and dry understatement. Like a funny late-night host speaking directly to one person, never an announcer caricature.",
        "speaker": "Uncle_Fu",
    },
    "comedian": {
        "name": "The Comedian",
        "design": "Natural American male voice in his 30s, quick-thinking and charismatic, medium register with lively but believable inflection. Uses precise pauses, playful surprise, a little conversational messiness and a warm laugh. Punchlines land through timing, not shouting or a generic presenter cadence.",
        "speaker": "Eric",
    },
    "loose-cannon": {
        "name": "The Loose Cannon",
        "design": "Natural American male voice in his late 30s, spontaneous and slightly unpredictable but still intelligible and likable. Textured mid-low register, sudden shifts from quiet confidence to delighted disbelief, irregular conversational rhythm, mischievous restraint. Never screams and never sounds like a cartoon announcer.",
        "speaker": "Dylan",
    },
}

LINES = [
    ("welcome", "Enough of that crap. Welcome to Trivia Takedown!", "Start low and dry, give 'crap' a clipped emphasis, then open into a genuinely excited welcome with a short beat before the title."),
    ("wrong-answer", "Oh, you actually thought that was right?", "A quiet, amused disbelief; stress 'actually', then leave a warm, teasing pause before the question."),
    ("low-expectations", "Congratulations. You've exceeded my incredibly low expectations.", "Mock disappointment turning into reluctant praise; pause after 'Congratulations' and land the final phrase deadpan."),
    ("survey-bait", "Survey says... Mack. Mack. Mack. And... Mack. Wow, what a surprise.", "Play a short game-show reveal rhythm without an announcer voice; four distinct beats, then a dry whispered 'wow' and tiny laugh."),
    ("smack", "Okay, who just laid the smack?", "Start as if genuinely checking what happened, then underline 'smack' with playful surprise."),
    ("countdown", "Five seconds. No pressure. Well... actually, quite a bit of pressure.", "Calm countdown, conspiratorial whisper on 'No pressure', then a deliberate pause and a lightly excited confession."),
    ("mackback", "It's time for MackBack! Let's see how old you really are.", "Build warm nostalgia on 'MackBack', then turn into gently mischievous curiosity on the second sentence."),
    ("return", "You thought we were done? Oh, that's adorable.", "Quiet surprise, a small amused breath, pause after the question, then deliver 'adorable' as a fondly smug aside."),
    ("madness", "Welcome to Mack Madness!", "A quick grin in the voice and a rising burst of real excitement; energetic but not shouted."),
    ("winner", "And somehow, against all reasonable expectations, we have a winner.", "Begin in mock disbelief, let 'reasonable expectations' stretch with a dry pause, then finish with sincere celebratory warmth."),
]

CUSTOM_SPEAKERS = ("Ryan", "Aiden", "Uncle_Fu", "Eric", "Dylan")


def normalize_audio(audio, sample_rate: int, np, pyloudnorm):
    """Match integrated loudness, then cap sample peaks for fair local playback."""
    data = np.asarray(audio, dtype=np.float32).squeeze()
    if data.ndim != 1 or data.size == 0:
        raise ValueError("TTS engine returned an empty or non-mono waveform")
    data = np.nan_to_num(data)
    meter = pyloudnorm.Meter(sample_rate)
    loudness = meter.integrated_loudness(data)
    if not np.isfinite(loudness):
        raise ValueError("Could not measure audition loudness")
    data = pyloudnorm.normalize.loudness(data, loudness, TARGET_LUFS)
    peak_limit = 10 ** (PEAK_LIMIT_DBFS / 20)
    peak = float(np.max(np.abs(data)))
    if peak > peak_limit:
        data *= peak_limit / peak
    return data.astype(np.float32)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=OUT_DEFAULT)
    parser.add_argument("--engines", default="qwen-design,qwen-custom,chatterbox",
                        help="Comma-separated: qwen-design,qwen-custom,chatterbox")
    parser.add_argument("--device", default="cuda:0", help="Torch device; defaults to existing RTX GPU")
    parser.add_argument("--skip-existing", action="store_true", help="Reuse already rendered WAVs")
    args = parser.parse_args()
    engines = {engine.strip() for engine in args.engines.split(",") if engine.strip()}
    unknown = engines - {"qwen-design", "qwen-custom", "chatterbox"}
    if unknown:
        raise SystemExit(f"Unknown engine(s): {', '.join(sorted(unknown))}")

    try:
        import numpy as np
        import pyloudnorm
        import soundfile as sf
        import torch
    except ImportError as exc:
        raise SystemExit("Install the audition requirements on the RTX host: qwen-tts, chatterbox-tts, torch, soundfile, numpy, pyloudnorm") from exc

    if args.device.startswith("cuda") and not torch.cuda.is_available():
        raise SystemExit("CUDA is unavailable here; no CPU or browser-speech fallback is used. Run on the existing RTX 3090 host.")

    qwen = None
    chatterbox = None

    def get_qwen(model_id: str):
        nonlocal qwen
        if qwen is None or getattr(qwen, "_mack_model_id", None) != model_id:
            from qwen_tts import Qwen3TTSModel
            dtype = torch.bfloat16 if args.device.startswith("cuda") else torch.float32
            qwen = Qwen3TTSModel.from_pretrained(
                model_id,
                device_map=args.device,
                dtype=dtype,
                attn_implementation="flash_attention_2" if args.device.startswith("cuda") else "eager",
            )
            qwen._mack_model_id = model_id
        return qwen

    def get_chatterbox():
        nonlocal chatterbox
        if chatterbox is None:
            from chatterbox.tts_turbo import ChatterboxTurboTTS
            chatterbox = ChatterboxTurboTTS.from_pretrained(device=args.device)
        return chatterbox

    args.out.mkdir(parents=True, exist_ok=True)
    items = []
    seeds: dict[str, Path] = {}
    for voice_id, voice in VOICES.items():
        seed_text = "Enough of that crap. Welcome to Trivia Takedown! You know the rules, you know the answers, and I already know what you will say when you miss one."
        seed_path = args.out / f"{voice_id}__synthetic-seed.wav"
        if "chatterbox" in engines:
            if not seed_path.exists() or not args.skip_existing:
                seed_model = get_qwen(QWEN_DESIGN)
                seed_wave, seed_sr = seed_model.generate_voice_design(
                    text=seed_text, language="English", instruct=voice["design"]
                )
                seed_data = normalize_audio(seed_wave[0], seed_sr, np, pyloudnorm)
                sf.write(seed_path, seed_data, seed_sr)
            seeds[voice_id] = seed_path

        for line_index, (line_id, text, delivery) in enumerate(LINES, start=1):
            styled_text = text
            if line_id == "wrong-answer":
                styled_text = text.replace("Oh,", "[chuckle] Oh,")
            if line_id == "low-expectations":
                styled_text = text.replace("Congratulations.", "[chuckle] Congratulations.")
            if line_id == "return":
                styled_text = text.replace("Oh, that's adorable.", "[chuckle] Oh, that's adorable.")

            jobs = []
            if "qwen-design" in engines:
                jobs.append(("qwen-voice-design", QWEN_DESIGN, None))
            if "qwen-custom" in engines:
                jobs.append(("qwen-custom-voice", QWEN_CUSTOM, CUSTOM_SPEAKERS[list(VOICES).index(voice_id)]))
            if "chatterbox" in engines:
                jobs.append(("chatterbox-turbo", CHATTERBOX, None))

            for engine_id, model_id, speaker in jobs:
                audio_path = args.out / f"{voice_id}__{engine_id}__{line_index:02d}-{line_id}.wav"
                if args.skip_existing and audio_path.exists():
                    pass
                elif engine_id == "qwen-voice-design":
                    model = get_qwen(QWEN_DESIGN)
                    wave, sr = model.generate_voice_design(text=text, language="English", instruct=f"{voice['design']} Performance for this line: {delivery}")
                    sf.write(audio_path, normalize_audio(wave[0], sr, np, pyloudnorm), sr)
                elif engine_id == "qwen-custom-voice":
                    model = get_qwen(QWEN_CUSTOM)
                    wave, sr = model.generate_custom_voice(text=text, language="English", speaker=speaker, instruct=f"Natural American English. {delivery}")
                    sf.write(audio_path, normalize_audio(wave[0], sr, np, pyloudnorm), sr)
                else:
                    model = get_chatterbox()
                    wave = model.generate(styled_text, audio_prompt_path=str(seeds[voice_id]))
                    audio = wave.detach().float().cpu().numpy()
                    sr = model.sr
                    sf.write(audio_path, normalize_audio(audio, sr, np, pyloudnorm), sr)

                items.append({
                    "id": f"{voice_id}-{engine_id}-{line_id}",
                    "voiceId": voice_id,
                    "voiceName": voice["name"],
                    "lineId": line_id,
                    "lineNumber": line_index,
                    "text": text,
                    "engine": engine_id,
                    "model": model_id,
                    "speaker": speaker,
                    "audio": audio_path.name,
                    "delivery": delivery,
                    "loudnessNormalization": {"targetIntegratedLufs": TARGET_LUFS, "samplePeakCeilingDbfs": PEAK_LIMIT_DBFS},
                    "rightsStatus": "private audition only; verify output and preset voice provenance before redistribution",
                })
                print(f"[{voice_id}] {engine_id}: {line_id}", flush=True)

    manifest = {
        "format": "mack-studio-voice-auditions",
        "version": 1,
        "generatedLocally": True,
        "device": args.device,
        "sampleRateIsPerFile": True,
        "normalization": {"targetIntegratedLufs": TARGET_LUFS, "samplePeakCeilingDbfs": PEAK_LIMIT_DBFS},
        "licenseReview": {
            "qwenModels": "Model/code Apache-2.0; VoiceDesign uses original prompts. CustomVoice preset speaker provenance is not documented, so keep these files private pending confirmation.",
            "chatterbox": "Model MIT; synthetic Qwen-designed references are used. Preserve model watermark; verify output rights before redistribution.",
        },
        "items": items,
    }
    (args.out / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote manifest with {len(items)} local auditions: {args.out / 'manifest.json'}")


if __name__ == "__main__":
    main()
