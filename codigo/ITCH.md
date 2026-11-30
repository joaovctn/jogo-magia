# Publicar no itch.io

1. `npm run itch` → gera `dist/reino-arcano-itch.zip`.
2. No itch.io: **Upload new project** → *Kind of project*: **HTML**.
3. Envie o zip e marque **This file will be played in the browser**.
4. Em *Embed options*: tamanho 1280×720, marque **Fullscreen button** e **Mobile friendly** (paisagem).
5. Em *Frame options*, marque **SharedArrayBuffer support**: não é necessário, deixe desligado.
6. A câmera funciona dentro do itch porque a página é https. O idioma muda sozinho (inglês fora do Brasil)
   e pode ser trocado em Configurações.

Texto sugerido para a página:
> **Reino Arcano** — cast spells with your real hand through the webcam. Fist for meteors, push for
> shockwaves, draw runes in the air, clap with two hands for an arcane blast. Open world, dragon, Lich,
> Kraken, procedural dungeons and augmented reality mode. Works on phone and PC.
