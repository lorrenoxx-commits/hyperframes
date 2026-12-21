# SERIEUX?! — fiche de style de la série

Vidéos verticales « dossier » en français sur une affaire qui a choqué la France.
Cette fiche est la référence : toute nouvelle vidéo la respecte sans qu'on ait à le redemander.

## Format

- 9:16, 1080×1920, 30 i/s. Durée visée : celle que demande le propriétaire pour chaque épisode (1 min pour Morandini, 30 s pour les tests antidrogue), outro comprise.
- Fond **bleu marine** (#0C1D43) avec un halo plus clair en haut au centre et une vignette sombre sur les bords.
  Toujours bleu marine (les premiers épisodes en rouge sont abandonnés).
- Détourage BiRefNet (portrait pour les personnes, general pour les objets) avec nettoyage des contours ;
  chaque détourage est contrôlé à l'œil (`grade.py check`) avant le montage.
- Toutes les photos sont virées au bleu (`tools/grade.py`) : personnages détourés, photos plein cadre assombries,
  photos encadrées blanches légèrement inclinées, objets détourés.

## Typographie

- Mots-clés : **Bebas Neue**, blanc (#EEF2FF), majuscules, centrés en haut de l'écran, 1 à 3 lignes.
- Sous-titre discret sous le mot-clé : Inter SemiBold 30 px, blanc à 82 %.
- Cartes citation : carte blanche, petit en-tête gris (« Message reçu par… ») et la phrase en bleu marine.

## Mouvement (inspiré des montages @notrichyet.film)

- **Entrée de chaque mot** : arrive grossi (×1,45) et flou, devient net et se pose en 0,17 s.
- **Tremblement permanent** : le texte bouge de quelques pixels par à-coups (12 fois par seconde), jamais immobile.
  Amplitude 3,2 px (réduite de 20 % à la demande du propriétaire).
- **Grossissement lent** pendant toute la durée du mot (+7 %).
- **Texte derrière la tête** (`behind: true`) : la tête du personnage détouré passe devant les lettres.
- **Flou de mise au point** possible en fin de mot (`defocus: true`).
- **Compteurs** qui défilent pour les chiffres (`roll`), **barre** qui raye un mot (`strike`).
- **Coupes sèches** entre les mots, calées sur la voix.
- Photos : apparition avec rebond (photo encadrée, objet), réduction en cours de plan (`shrinkAt`),
  plein cadre avec zoom lent et léger tremblement.

## La lampe qui déconne (personnages)

Chaque personnage détouré est éclairé comme par une lampe défectueuse :
- à l'apparition, 2 à 4 clignotements irréguliers (allumé / éteint / à moitié) avant de tenir, avec un petit sursaut de lumière ;
- pendant le plan, des défaillances au hasard (coupure brève, baisse, double flash) toutes les 1 à 3 s ;
- à l'extinction (`m: "D"`), la lumière lutte puis le personnage retombe en silhouette sombre.
Le hasard est graine (`seed`) : chaque personnage a son propre motif, identique à chaque rendu.
Chaque clignotement a son grésillement électrique discret dans le son.

## Écran des sources (sur chaque vidéo)

Entre la fin du récit et l'outro, pendant **2 secondes** (durée réelle, jamais accélérée) : « SOURCES » puis les noms des médias
qui ont servi à vérifier le script, en Bebas Neue, sur le fond de l'outro. Texte stable pour rester lisible, 7 sources au plus.
Se remplit avec `sources: [...]` dans `shots.js` ; `render.mjs` avertit si la liste est vide.

## Outro (sur chaque vidéo)

Calquée image par image sur l'outro de référence du propriétaire (vidéo Benzema), 2,33 s à 30 i/s, mouvement fluide, aucun tremblement :
- « SERIEUX? » entre en 0,13 s (1,05 -> 0,96, opacité 0,75 -> 1), puis grossit lentement et régulièrement jusqu'à 1 (0,9 s) ;
- à 0,95 s, E, I, E, U se compriment en largeur et s'estompent, décalés d'environ une image, et les lettres restantes se resserrent (fin vers 1,3 s) ;
- à 1,33 s, le « ! » entre étiré en hauteur (1,5 -> 1) pendant que le mot fait un petit bond (1,053) et revient à 1 en 0,2 s ;
- tout reste fixe, puis fondu au noir de 2,14 à 2,33 s.
Bebas Neue 291 px, fond `template/outro_bg.jpg` relevé sur la référence. Sons : coup à 0 s, barre à 0,95 s, coup à 1,33 s. Le moteur l'ajoute tout seul.

## Son

- **Voix off** : ElevenLabs, voix « Adrien » (`NJGktYrreZwyjxhPOpIz`), modèle eleven_v4, 2 prises, on garde la meilleure.
  Ton : `[formal, serious, low and measured, like a television news anchor, with tension]`. Nombres écrits en toutes lettres.
  Si la prise est longue : `atempo=1.04`. **Vitesse ×1,2 sur tout le montage** (demande du propriétaire) :
  `speed: 1.2` dans `shots.js` (minuté sur la voix non accélérée) et `atempo=1.2` sur la voix ; la musique reste à vitesse normale. Minutage des mots : transcription ElevenLabs (scribe).
- **Musique de fond** : « Matryoshka II » (drenchrome), **sur toutes les vidéos**, qui démarre à 0:00 du morceau dès la
  première seconde de la vidéo. Fichier attendu : `assets/music/Matryoshka_II.mp3` (non versionné, voir README).
  Le morceau est mixé fort (−9 LUFS) : on le baisse de 20 dB, il baisse encore sous la voix, et fond avec l'outro.
- **Voix nettement devant** la musique et les effets (demande répétée du propriétaire).
- **Effets** synthétisés (`tools/sfx.py`) : whoosh + coup sur chaque mot, pop sur les photos, tic sur les cartes,
  grésillements de la lampe. Discrets : −17,5 dB dans `tools/mix.py` (baissés de 30 %, puis de 40 %, puis encore de 6 dB, à la demande du propriétaire).
- Sortie à −14 LUFS, crête −1,5 dB.

## Écriture

- **Accroche CHOC** dès la première phrase : le spectateur doit être pris en une seconde.
- **Faits vérifiés et croustillants** : chaque fait vient d'une source de presse. Ce qui n'est pas confirmé sort du script.
- **Chaque phrase relance** : elle doit donner envie d'entendre la suivante (chiffre fort, détail inattendu, retournement).
- Prudence juridique : « selon », « mis en examen », « présumé innocent », « condamné en appel, pas définitif ».
- Fin : une **question à deux choix**, puis « Réponds dans le sondage ».
- Sujets récents (5 ans maximum), qui ont marqué la France.

## Méthode de travail

1. Recherche, puis script (tableau voix off / mot à l'écran) avec les sources. Le propriétaire valide le script.
2. Liste de photos numérotées (une par passage, aucune réutilisée). Il les envoie par groupes, dans l'ordre.
3. Production uniquement quand toutes les photos sont arrivées.
4. Vérifications avant envoi : planche de contact de tous les plans, durée, volume (−14 LUFS), écran des sources et outro présents.

## Épisodes réalisés

Jason (GTA VI), Dieudonné, DSK, Bardella, Rédoine Faïd, Benzema, Jack Lang, Booba vs Magali Berdah.
En préparation : Sarkozy, « condamné… mais libre » (financement libyen).
