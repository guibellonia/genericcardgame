# Artes das cartas (ElevenLabs)

Todas as 155 artes ficam no flow `CsI8LCeomUpLIssvmFOA` ("SUPERPACK - artes das cartas").

- `final-art-list.tsv`: a lista final, revisada. Uma linha por arte: nó, flow, id da geração escolhida,
  modelo, formato de origem e caminho de destino no repo. É essa lista que deve ser baixada.
  - 25 assinaturas (`s-*`) vêm do Krea 3 em PNG; converter pra WebP ao salvar em `public/art/`.
  - 130 poderes (`p-*`) vêm do Recraft v4.1 Flash já em WebP.
- `krea-signatures.tsv` e `recraft-nodes.tsv`: mapa de nós usado na geração (as sessões podem estar
  desatualizadas nas artes refeitas; a geração final está sempre em `final-art-list.tsv`).
- `../art-prompts.json`: o prompt final de cada arte, igual ao que está no nó.

- `extra-8-art-list.tsv`: as 8 artes dos poderes que ficaram fora da lista das 155 (mesmo formato, Recraft em WebP).
- `window-views-list.tsv`: as 10 vistas da janela (uma por tema), Recraft em WebP, destino `public/views/v-<tema>.webp`.
  O quarto usa a foto quando ela existe e o shader procedural quando não.
- `sfx-list.tsv`: 23 efeitos sonoros (Eleven sound effects v3) em MP3, destino `public/sfx/<nome>.mp3`.
  O nome do arquivo é o mesmo da função em `src/core/audio.js`; sem o arquivo, toca o som sintetizado.
