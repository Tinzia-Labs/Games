# S’Mack Attack narration and audition

The live host plays explicit audio files referenced by a question first. If a file is absent or cannot be fetched, it falls back to browser speech synthesis. The host UI has independent music, narration, and sound-effect sliders. Sound cues are generated locally with Web Audio. The game does not load a voice model or call an AI service during play.

## Batch narration with Kokoro

The development generator reads a rights-confirmed `smack-attack-question-pack` JSON file and writes a deterministic cache manifest plus one clip per intro, question, and explanation. It skips clips already in the output folder. Run it on a workstation with a local Python Kokoro installation; CPU inference is sufficient. Set the resulting paths in each question's `audio` object before including them in a content pack.

```powershell
python scripts/generate-smack-narration.py .\my-pack.json --out .\public\audio\smack-attack --voice af_heart --lang a
```

Use `--dry-run` to generate the batch manifest without loading Kokoro. Generated clips are regular local audio files, so game clients only fetch cached files and never need Python, Kokoro, a GPU, or an external AI API.

## Mack Studio

In development, open the host route with `?mackStudio=1`. Studio previews costumes, expressions, lip motion, narration, event cues, all shipped questions, and can load a rights-confirmed JSON pack locally for audition. It does not create a multiplayer room or persist imported packs.

Five local Kokoro audition clips are generated and served directly by Studio at `/audio/smack-attack/voices/`: `af_heart.wav`, `af_bella.wav`, `af_nicole.wav`, `am_adam.wav`, and `am_michael.wav`. The Studio’s **Local Kokoro candidate** picker plays these files without loading Kokoro during gameplay. The clips were generated with Kokoro 82M CPU inference from the official [Apache-licensed model](https://huggingface.co/hexgrad/Kokoro-82M); candidate IDs and descriptions are listed in the upstream [voice catalog](https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md). Regenerate them with `python scripts/generate-mack-voice-auditions.py --out apps/web/public/audio/smack-attack/voices`.
