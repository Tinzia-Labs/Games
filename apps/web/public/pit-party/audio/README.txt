Pit Party audio (quarantined)

Upstream Doot shipped eight MP3s here (music_menu, music_race, music_race2,
music_podium, sfx_go, sfx_win, sfx_crash, and an unused sfx_pick) cut from
commercial packs ("RacingMusicPack", "FREE CAR SFX pack"). The upstream owner
reported having rights to them, but no license accompanied the files and their
redistribution rights could not be verified for Games by Tinzia-Labs, so they
were removed from the working tree on 2026-12-07. (They remain in imported Git
history; purging history is a separate owner decision.)

Pit Party still plays fully: engine drone, ambience and every sound effect are
synthesized in Web Audio, and GO / win / crash fall back to synthesized
versions. Only the background music loops are silent.

To restore music, put rights-verified files here (CC0 / CC-BY with credit, or
a license you hold that permits public redistribution), record the source and
license below, and list them in SAMPLE_FILES in
packages/games/src/games/pit-party/engine/audio.ts using the names
menu, race, race2, podium, go, win, crash.

Credits for restored files:
(none)
