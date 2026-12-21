# SERIEUX?! — gabarit de production

Gabarit des vidéos « dossier » du compte SERIEUX?!. Le style complet est dans [STYLE.md](STYLE.md) : à lire avant tout épisode.

```
serieux/
  STYLE.md            la fiche de style (format, mouvement, lampe, son, écriture, méthode)
  template/           le moteur : index.html + style.css + engine.js + polices (OFL)
  template/shots.example.js   exemple d'épisode minimal
  tools/render.mjs    rendu image par image (Playwright + ffmpeg), images fixes, événements sonores
  tools/grade.py      détourage (rembg) et virage au bleu des photos
  tools/sfx.py        effets sonores synthétisés
  tools/mix.py        mixage voix + musique + effets, -14 LUFS
  assets/music/       la musique de fond (non versionnée, à déposer : Matryoshka_II.mp3)
  episodes/<nom>/     un dossier par épisode (non versionné : photos, voix, rendus)
```

## Prérequis

- Node 18+ avec Playwright et Chromium, ffmpeg, Python 3 avec numpy et Pillow.
- Pour le détourage : `pip install "rembg[cpu]"` (le modèle isnet-general-use se télécharge depuis GitHub au premier usage).
- La musique : déposer le morceau dans `assets/music/Matryoshka_II.mp3`. Il n'est pas versionné ici parce que ce dépôt est public.

## Faire un épisode

```bash
E=episodes/sarkozy
mkdir -p $E/src $E/cut $E/g $E/audio $E/out
# 1. photos reçues -> $E/src/01.jpg, 02.jpg… puis préparation
python3 tools/grade.py cut   $E/src/02.jpg $E/cut/02.png            # personnage : détourer
python3 tools/grade.py subj  $E/cut/02.png $E/g/02.png              #   puis virer au bleu
python3 tools/grade.py plate $E/src/20.jpg $E/g/20.jpg --x 0.4      # photo plein cadre
python3 tools/grade.py inset $E/src/27.jpg $E/g/27.jpg              # photo encadrée
python3 tools/grade.py cut   $E/src/08.jpg $E/cut/08.png && python3 tools/grade.py obj $E/cut/08.png $E/g/08.png   # objet

# 2. voix off (ElevenLabs, voix Adrien) -> $E/audio/voice.wav, minutage des mots -> écrire $E/shots.js

# 3. contrôle : images fixes puis planche
node tools/render.mjs --ep $E/shots.js --stills 1,5,9.5 --outdir $E/out/stills

# 4. rendu, son, assemblage
node tools/render.mjs --ep $E/shots.js --events $E/audio/events.json     # affiche aussi la durée
node tools/render.mjs --ep $E/shots.js --out $E/out/video.mp4 --jobs 4
python3 tools/sfx.py $E/audio/events.json $E/audio/sfx.wav
python3 tools/mix.py --dur <durée> --music assets/music/Matryoshka_II.mp3 \
  --voice $E/audio/voice.wav --sfx $E/audio/sfx.wav --out $E/audio/mix.wav
ffmpeg -i $E/out/video.mp4 -i $E/audio/mix.wav -map 0:v -map 1:a -c:v libx264 -crf 20 \
  -pix_fmt yuv420p -c:a aac -b:a 192k -shortest -movflags +faststart $E/out/<nom>_dossier.mp4
```

## Écrire `shots.js`

Temps en secondes, absolus. Chemins d'images relatifs au dossier de l'épisode.

```js
window.EP = {
  // outro: { t: 101.5 },  // par défaut : à la fin du dernier plan ; outro: false pour l'enlever
  sources: ["Franceinfo", { n: "Actu-Juridique", d: "compte rendu du procès" }], // écran de 2 s avant l'outro, sur chaque vidéo (7 au plus)
  speed: 1.2,             // accélère tout le montage ; temps écrits sur la voix non accélérée, voix : atempo=1.2
  shots: [
    {
      t0: 0, t1: 3.4,
      // personnage détouré : hauteur en px, décalage du bas, lampe (L = allumée, D = silhouette)
      subj: { img: "g/02.png", h: 1250, bottom: 0, dx: 0, seed: 7, rise: false,
              lamp: [{ t: 0.1, m: "L" }, { t: 3.0, m: "D" }] },
      kw: [
        { t: 0.05, text: "5 ANS|FERME", size: 210, top: 230, sub: "et pourtant libre", behind: false },
        { t: 1.8, text: "", roll: { from: 0, to: 5099380, suf: " €", d: 0.9 } },
        { t: 2.6, text: "LANCEUR D'ALERTE", strike: 3.0, defocus: false },
      ],
    },
    {
      t0: 3.4, t1: 6.2,
      plate: { img: "g/20.jpg", dark: 0.8, zoom: [1.0, 1.12], nofade: false },
      inset: { img: "g/27.jpg", w: 600, top: 860, rot: -3, at: 3.6, shrinkAt: null },
      obj:   { img: "g/08.png", w: 620, top: 900, at: 3.6, shrinkAt: 5.0, shrinkTo: 0.6 },
      card:  { t: 4.0, hd: "Message reçu par…", tx: "« La citation »", top: 1500, left: 220 },
      kw: [{ t: 3.42, text: "MIS EN|EXAMEN", sub: "selon le parquet" }],
    },
  ],
};
```

`|` dans un texte = retour à la ligne. `behind: true` met le mot derrière le personnage.
Le moteur est déterministe : `seek(t)` ne dépend que de t, deux rendus sont identiques.
