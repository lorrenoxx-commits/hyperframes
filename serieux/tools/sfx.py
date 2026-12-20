#!/usr/bin/env python3
"""Effets sonores SERIEUX?! synthétisés (aucun fichier externe, résultat identique à chaque fois).

    python3 tools/sfx.py episodes/mon-ep/audio/events.json episodes/mon-ep/audio/sfx.wav

events.json vient de `node tools/render.mjs --ep ... --events ...` :
mots-clés (whoosh + hit), photos (pop), cartes (tick), barres (strike), compteurs (roll),
lampe qui déconne (zap, click) et outro.
"""
import json
import sys
import wave

import numpy as np

SR = 48000


def env(n, a, d):
    """Attaque linéaire de a échantillons puis décroissance exponentielle (constante d en s)."""
    t = np.arange(n) / SR
    e = np.exp(-t / d)
    if a > 0:
        e[:a] *= np.linspace(0, 1, a)
    return e


def lowpass(x, fc):
    """Passe-bas à un pôle ; fc peut varier dans le temps (tableau)."""
    fc = np.broadcast_to(np.asarray(fc, dtype=float), x.shape)
    a = np.exp(-2 * np.pi * fc / SR)
    y = np.empty_like(x)
    s = 0.0
    for i in range(len(x)):
        s = (1 - a[i]) * x[i] + a[i] * s
        y[i] = s
    return y


def hit(rng, v):
    n = int(0.5 * SR)
    t = np.arange(n) / SR
    f = 42 + 80 * np.exp(-t / 0.05)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 40, 0.22)
    click = rng.standard_normal(n) * env(n, 0, 0.006) * 0.5
    return (body + lowpass(click, 3000)) * 0.9 * v


def whoosh(rng, v):
    n = int(0.28 * SR)
    t = np.arange(n) / SR
    shape = np.sin(np.pi * np.clip(t / 0.28, 0, 1)) ** 2
    x = lowpass(rng.standard_normal(n), 400 + 3500 * (t / 0.28))
    return x * shape * 0.55 * v


def strike(rng, v):
    n = int(0.22 * SR)
    x = rng.standard_normal(n)
    hp = x - lowpass(x, 2500)
    tone = np.sin(2 * np.pi * 1800 * np.arange(n) / SR) * 0.15
    return (hp * 0.7 + tone) * env(n, 60, 0.05) * 0.8 * v


def pop(rng, v):
    n = int(0.12 * SR)
    t = np.arange(n) / SR
    f = 380 + 600 * np.exp(-t / 0.02)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 20, 0.03)
    return (s * 0.6 + hit(rng, 0.25)[:n]) * v


def tick(rng, v):
    n = int(0.03 * SR)
    t = np.arange(n) / SR
    return np.sin(2 * np.pi * 2200 * t) * env(n, 5, 0.006) * 0.5 * v


def zap(rng, v):
    """Grésillement de néon : bourdonnement 100 Hz riche en harmoniques + craquements."""
    d = rng.uniform(0.05, 0.1)
    n = int(d * SR)
    t = np.arange(n) / SR
    saw = 2 * ((t * 100) % 1) - 1
    buzz = np.sign(np.sin(2 * np.pi * 100 * t)) * 0.4 + saw * 0.4
    crack = rng.standard_normal(n) * (rng.random(n) < 0.08)
    x = buzz + lowpass(crack, 6000) * 1.5
    e = np.ones(n)
    k = int(0.004 * SR)
    e[:k] = np.linspace(0, 1, k)
    e[-k:] = np.linspace(1, 0, k)
    return x * e * 0.32 * min(1.2, v)


def click(rng, v):
    n = int(0.025 * SR)
    x = rng.standard_normal(n) * env(n, 0, 0.004)
    return lowpass(x, 5000) * 0.6 * v


def roll(rng, v, d):
    n = int((d + 0.05) * SR)
    out = np.zeros(n)
    k = 14
    for i in range(k):
        p = i / (k - 1)
        at = int(d * (1 - (1 - p) ** 2) * SR)
        tk = tick(rng, 0.6)
        out[at : at + len(tk)] += tk[: max(0, n - at)]
    return out * v


SYNTH = {"hit": hit, "whoosh": whoosh, "strike": strike, "pop": pop, "tick": tick, "zap": zap, "click": click}


def main():
    src, dst = sys.argv[1], sys.argv[2]
    data = json.load(open(src))
    dur = float(data["duration"]) + 0.5
    out = np.zeros(int(dur * SR) + SR)
    rng = np.random.default_rng(20261220)
    for e in data["events"]:
        k = e["k"]
        if k == "roll":
            x = roll(rng, e.get("v", 1), e.get("d", 0.9))
        elif k in SYNTH:
            x = SYNTH[k](rng, e.get("v", 1))
        else:
            continue
        at = int(max(0, e["t"]) * SR)
        end = min(len(out), at + len(x))
        out[at:end] += x[: end - at]
    out = out[: int(dur * SR)]
    peak = np.max(np.abs(out)) or 1
    if peak > 0.98:
        out *= 0.98 / peak
    pcm = (out * 32767).astype(np.int16)
    with wave.open(dst, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    print(f"sfx : {len(data['events'])} événements, {dur:.2f} s -> {dst}")


if __name__ == "__main__":
    main()
