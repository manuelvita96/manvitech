# Sorgenti della scena 3D "Costruisci la tua bottega"

Servono solo per rifare muri, piazza, luci o personaggio. La build del sito non li usa.
Richiedono Python con `bpy` (Blender), `numpy`, `opencv-python` e `Pillow`.

1. `1_materiali.py` genera le immagini di pietra, legno, intonaco.
2. `2_scena.py` costruisce muri e piazza.
3. `3_luci.py 96` calcola le luci (circa 10 minuti).
4. `4_esporta.py` scrive `scena.bin`, `scena.json`, `luce.webp`, `luci.webp`.

`personaggio.py` prepara `manuel.glb` partendo da `Business_Male_06` e dalle animazioni di
https://github.com/microsoft/Microsoft-Rocketbox (licenza MIT).

I percorsi dentro gli script (`/tmp`, `v2/site/assets`, `a/`, `out2/`) vanno adattati al computer in uso.
Vetrina, insegna, tenda, fiori e oggetti sul banco NON sono qui: si modificano in `src/scripts/bottega/scena.js`.
