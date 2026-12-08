# Dobee Lobee — sound credits and licenses (v26)

All sampled sound effects in `public/sfx/` come from **Kenney** (www.kenney.nl) asset packs.
Every Kenney pack used here ships a `License.txt` stating:

> License: (Creative Commons Zero, CC0)  — http://creativecommons.org/publicdomain/zero/1.0/

CC0 = public domain. Attribution is not required; Kenney asks for a credit as a courtesy, so:
**Sound effects: Kenney (kenney.nl), CC0.**

The packs were downloaded from the official Kenney asset pages on 2026-12-07 (no account, no payment).
Files were converted to mono 44.1 kHz AAC (`.m4a`, 64 kbps) and Ogg Vorbis (`.ogg`, q2); the launcher
thruster was trimmed to 1.3 s with a fade-out. No other changes.

| Game sound | File (public/sfx/) | Kenney pack | Original file |
|---|---|---|---|
| shot (tap bolt) | shot.m4a / shot.ogg | Sci-Fi Sounds | laserSmall_001.ogg |
| charge loop | charge-loop.m4a / .ogg | Sci-Fi Sounds | forceField_002.ogg |
| charged release | charged-release.m4a / .ogg | Sci-Fi Sounds | laserLarge_001.ogg |
| hit | hit.m4a / .ogg | Impact Sounds | impactPunch_medium_001.ogg |
| smash | smash.m4a / .ogg | Impact Sounds | impactPunch_heavy_000.ogg |
| ragdoll thud | ragdoll-thud.m4a / .ogg | Impact Sounds | impactSoft_heavy_001.ogg |
| jump | jump.m4a / .ogg | Digital Audio | phaseJump1.ogg |
| land | land.m4a / .ogg | Impact Sounds | impactSoft_heavy_003.ogg |
| launcher / lift | launcher.m4a / .ogg | Sci-Fi Sounds | thrusterFire_001.ogg (trimmed 1.3 s) |
| pickup | pickup.m4a / .ogg | Digital Audio | powerUp2.ogg |
| ammo pickup | ammo.m4a / .ogg | RPG Audio | handleCoins.ogg |
| KO | ko.m4a / .ogg | Sci-Fi Sounds | explosionCrunch_001.ogg |
| black hole (ring out) | blackhole.m4a / .ogg | Sci-Fi Sounds | lowFrequency_explosion_000.ogg |
| UI click | ui-click.m4a / .ogg | Interface Sounds | click_001.ogg |
| countdown (FIGHT! banner) | countdown.m4a / .ogg | Interface Sounds | bong_001.ogg |
| win jingle | win.m4a / .ogg | Music Jingles | Steel jingles/jingles_STEEL06.ogg |

Not used: **Sonniss GDC Game Audio Bundle** (royalty-free in-game, but raw files may not be
redistributed; the packs are multi-GB and were not needed) and **OpenGameArt** (per-file licenses
not checked, so nothing taken from there).

Fallback: if a sample has not loaded or cannot be decoded, the game keeps its old procedural
WebAudio sounds, so audio never goes silent.
