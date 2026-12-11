# Trivia Takedown voice production

Mack Studio at `/dev/mack-studio` is the private audition bench. It plays only
recorded local audition files and labels each take with its engine, model,
personality, speaker preset (when applicable), delivery notes and generation
settings. It does not substitute Kokoro or browser speech when a clip is missing.

## Private voice auditions

**Current owner decision:** the 150 audition clips remain private and available
for Mack Studio review. No permanent voice has been selected. Do not generate
or publish the final narration library until the owner chooses a voice.

`scripts/generate-mack-voice-auditions.py` generates the five original voice
personalities across Qwen3-TTS VoiceDesign, Qwen3-TTS CustomVoice, and
Chatterbox Turbo. Chatterbox uses a reference take generated from the matching
original Qwen VoiceDesign prompt. The default generator output is
`apps/web/.data/mack-auditions/`, which is ignored by Git. Copy production
auditions to VM191's `/data/games/app/mack-auditions/`; this directory is a
private app data volume and is never served as a public static asset. Mack
Studio at `/dev/mack-studio` and its audio API require an admin session in production.
The app remains available only through the private LAN deployment. Never move these auditions
into `public/` or commit them.

Audition playback is normalized to -18 LUFS integrated loudness with a -1 dBFS
sample peak ceiling. The generated manifest records the model ID, voice,
personality, line, delivery direction, stable per-clip seed, device, dtype,
attention implementation, package versions and normalization settings.

After generation, run `scripts/audit-mack-voice-identities.py` against the WAVs.
It uses SpeechBrain ECAPA speaker embeddings on CPU, compares the same line
across voice candidates within each engine, and writes pairwise scores for
Studio. Its similarity bands are screening heuristics for speech identity, not
proof for synthetic voices; the owner must audition matched clips and make the
final distinction by listening. Do not run the embedding audit on the RTX.

Before generation on VM134, the generator checks for an RTX 3090, checks
`nvidia-smi` for active compute processes and checks the existing Ollama
`/api/ps` at `192.168.1.43:11434` for loaded models. It stops before loading a
model if any workload is active or cannot be checked. Use the existing
authorized controller environment and credentials in place; do not copy secrets
to this repository or workstation. Let all three engines finish without
interrupting model runs between clips.

The Qwen model cards publish Apache-2.0 licenses. The CustomVoice preset voices
do not have documented speaker provenance, so those takes stay private pending
review. Chatterbox Turbo publishes an MIT license and watermarks generated audio.
Keep all audition files private until Mack is selected and voice/output rights
are confirmed.

ElevenLabs v4 is an optional benchmark only when a configured credential is
available; it is not part of the local generation path. The current workstation
has no ElevenLabs key.

## Production narration

Do not batch-generate question-pack narration until the owner selects Mack's
permanent voice. After selection, save the exact model revision, stable voice
prompt or speaker ID, inference settings, and audio normalization profile in a
versioned voice profile. Generate approved narration locally, cache the audio
files, and ship those files with the question pack so a game remains playable
offline without a live TTS service.
