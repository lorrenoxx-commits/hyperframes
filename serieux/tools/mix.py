#!/usr/bin/env python3
"""Mixage SERIEUX?! : voix off devant, musique en fond dès 0:00, effets discrets.

    python3 tools/mix.py --dur 103.9 --music assets/music/Matryoshka_II.mp3 \
        --voice episodes/ep/audio/voice.wav --sfx episodes/ep/audio/sfx.wav \
        --out episodes/ep/audio/mix.wav

Réglages (dB) : --music-db -20 (le morceau est mixé à -9 LUFS), --sfx-db -11.5, --voice-db 0.
La musique baisse encore un peu quand la voix parle (sidechain), puis fond au noir avec l'outro.
Sortie normalisée à -14 LUFS, crête -1,5 dB.
"""
import argparse
import subprocess

p = argparse.ArgumentParser()
p.add_argument("--dur", type=float, required=True)
p.add_argument("--music", required=True)
p.add_argument("--voice")
p.add_argument("--sfx")
p.add_argument("--out", required=True)
p.add_argument("--music-db", type=float, default=-20)
p.add_argument("--sfx-db", type=float, default=-11.5)
p.add_argument("--voice-db", type=float, default=0)
p.add_argument("--music-start", type=float, default=0.0, help="position de départ dans le morceau (s)")
a = p.parse_args()

D = a.dur
inputs = ["-ss", str(a.music_start), "-i", a.music]
chains = [
    f"[0:a]aformat=sample_rates=48000:channel_layouts=stereo,atrim=0:{D},asetpts=N/SR/TB,"
    f"volume={a.music_db}dB,afade=t=out:st={max(0, D - 0.6)}:d=0.6[m]"
]
mixin = []
idx = 1
if a.voice:
    inputs += ["-i", a.voice]
    chains.append(
        f"[{idx}:a]aformat=sample_rates=48000:channel_layouts=stereo,volume={a.voice_db}dB,"
        f"acompressor=threshold=-22dB:ratio=3:attack=5:release=120,asplit[v][vk]"
    )
    chains.append("[m][vk]sidechaincompress=threshold=0.04:ratio=4:attack=20:release=350[md]")
    mixin += ["[v]", "[md]"]
    idx += 1
else:
    mixin.append("[m]")
if a.sfx:
    inputs += ["-i", a.sfx]
    chains.append(f"[{idx}:a]aformat=sample_rates=48000:channel_layouts=stereo,volume={a.sfx_db}dB[s]")
    mixin.append("[s]")
    idx += 1
chains.append(
    "".join(mixin)
    + f"amix=inputs={len(mixin)}:normalize=0:duration=longest,atrim=0:{D},"
    + "loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[out]"
)
cmd = ["ffmpeg", "-v", "error", "-y", *inputs, "-filter_complex", ";".join(chains), "-map", "[out]", "-ac", "2", a.out]
subprocess.run(cmd, check=True)
print("mix ->", a.out)
