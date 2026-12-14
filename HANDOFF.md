# HANDOFF — SUPERPACK

Estado do projeto quando ele saiu da sessão original, para continuar em outro lugar.

## O que já existe (versão 0.1, funcionando)

Jogo 3D no navegador (Three.js + Vite) de abrir pacotes de cartas de super poderes. Detalhes e como rodar estão no [README](README.md).

- Quarto em primeira pessoa com olhar limitado pelo mouse, cursor customizado, tutorial curto e 10 temas.
- Celular 3D com Loja, Mercado, Duelo, Álbum, Quarto, Conquistas e Ajustes. A interface é uma camada DOM posicionada sobre o celular.
- Pacotes que caem de um portal, pegar, rasgar e revelar carta por carta, com hype em 6 níveis.
- 932 cartas em 25 raridades × 5 versões (normal, holo, shiny, dourada, diamante), com shader por variante.
- Exposição (5 suportes na mesa + estante com 15 lugares) e álbum em modal DOM.
- Mercado com NPCs; duelos contra bot, com servidor WebSocket opcional (`npm run server`).
- Testado em Chromium headless sem GPU (scripts em `tools/headless-tests/`).

## O que falta: segunda rodada de pedidos do usuário

Nenhum destes itens foi implementado ainda. A única exceção é a geração de artes (item 11), que está em andamento.

1. **UI minimalista**: fontes Work Sans + Cormorant Garamond (ou outra serifada do Google Fonts). Tirar o visual "neon / AI slop" (gradientes roxos, glow, vidro, fonte Bungee) e o estilo de arte "neon" das cartas.
2. **Nada de emoji**: trocar todos os emojis e símbolos do jogo por ícones 3D feitos para o jogo (moeda, troféu, espadas, livro, sacola, gráfico, sofá, engrenagem, chama, floco, escudo etc.) e linhas SVG simples para controles (fechar, voltar).
3. **Modelos 3D melhores**, cada um com rodadas de revisão a partir de referências de alta qualidade: mesa, luminária, livros, caneca, plantas, suportes, estante, cama, cortinas, pacote, celular. Poly Haven (CC0) pode ser usado.
4. **Álbum 3D de verdade**: um fichário que abre na frente da câmera, com páginas que viram com curvatura e cartas nos bolsos.
5. **Rasgo que segue o gesto**: a linha de corte do pacote acompanha o caminho do mouse do jogador.
6. **Inspeção de perto** em qualquer carta (revelação, álbum, expostas): textura em alta resolução, zoom com a roda e girar arrastando.
7. **Vista da janela com fotos reais**, por exemplo HDRIs/JPGs CC0 do Poly Haven, revisadas por tema.
8. **Celular estilo iOS, sem copiar**: interface clara e sem cores neon. A camada DOM precisa encaixar exatamente na tela 3D (homografia `matrix3d` e cantos iguais aos do modelo); hoje ela fica "um quadrado cortado".
9. **Comprar vários pacotes de uma vez**: cada clique em comprar soma um pacote. Ao sair do celular, todos caem juntos na mesa e são abertos um por vez.
10. **Sons CC0** no lugar dos sintetizados (`src/core/audio.js`). Fontes CC0 encontradas no GitHub:
    - `Calinou/kenney-interface-sounds` e `Calinou/kenney-ui-audio` (o clone funcionou);
    - `Boyquotes/kenney-impact-sounds-for-godot` (CC0, achado na busca, não baixado);
    - Kenney Casino Audio, com sons de carta: o repositório `Loppansson/kenney-casino-audio-for-godot` não clonou, então o nome pode estar errado.

    O site `kenney.nl` responde 403 para clientes que não são navegador.
11. **Todas as artes das cartas em estilo anime**, geradas no ElevenLabs. Situação na seção abaixo.

## Artes no ElevenLabs

- **Flow:** https://elevenlabs.io/app/flows/CsI8LCeomUpLIssvmFOA ("SUPERPACK - artes das cartas").
- **Prompts:** `tools/art-prompts.json`, gerado por `tools/build_art_prompts.py`. Todos em anime, com variações por grupo:
  - poderes básicos: slice-of-life, cel anime anos 90 ou chibi;
  - heróicos: shonen ou filme de anime;
  - cósmicos: key visual épico ou seinen.
  - As descrições evitam copiar personagens com copyright.
- **As 25 assinaturas:** geradas com Krea 3, proporção 3:4, a 74 créditos cada.
  - Os 25 disparos foram aceitos, mas o resultado e o download não foram conferidos nesta sessão.
  - Nó, sessão e id de geração de cada uma estão em `tools/elevenlabs/krea-signatures.tsv`.
  - Para baixar: chamar `creative_get_flow_run_status` com o flow e os `session_id` e pegar o `content_url` de cada geração (host `elevenlabsusercontent.com`). Depois converter para `.webp` em `public/art/s-<nome>.webp` e registrar em `public/art/manifest.json` (chave = nome exato da carta).
  - Essas imagens substituem as 3 artes antigas do Hugging Face (`super-forca-pixel`, `mente-invertida`, `codigo-verde`), que não são anime.
- **Os poderes:** um nó Recraft 4.1 Flash por poder, proporção 3:4, 130 nós ao todo, listados em `tools/elevenlabs/recraft-nodes.tsv`.
  - Os índices 0 a 44 (45 nós) já têm o prompt certo e ainda não foram disparados.
  - Os índices 45 a 129 (85 nós) ainda têm o prompt copiado do "Café Infinito". **Não dispare esses sem antes trocar o prompt** (usar `tools/art-prompts.json`).
  - O piloto em anime do Café Infinito já foi gerado e está em `public/art/p-cafe-infinito.webp`.
- **Créditos:** no início havia 17.696 livres. Já foram gastos cerca de 1.972 (25 × 74 nas assinaturas + 3 pilotos), então restam por volta de 15,7 mil (conferir com `account_get_usage`). Sobravam 22 imagens com 50% de desconto da promoção MCP. O Recraft Flash custa uns 48 créditos a imagem (24 com desconto).

### Escolha pendente do usuário sobre as imagens

1. Gerar só as 45 com prompt pronto + baixar as 25 assinaturas (70 imagens). Os outros 85 poderes ficam com arte procedural.
2. Gerar todas: trocar o prompt dos 85 restantes e disparar os 130.
3. Só baixar as 25 assinaturas e não gerar mais nada.

Ainda falta ligar as artes ao jogo: o catálogo (`src/data/catalog.js`) precisa guardar o poder-base de cada carta (campo `power`). Cartas do mesmo poder usam a mesma arte, mudando recorte, cor e moldura conforme a raridade.

## Observações de ambiente

- **Rede:** o ambiente "Default" ganhou estes hosts liberados: `api.polyhaven.com`, `dl.polyhaven.org`, `kenney.nl`, `www.kenney.nl` e `elevenlabsusercontent.com`.
- **Aprovações do ElevenLabs:** cada chamada ao conector pediu aprovação. Uma regra em `~/.claude/settings.json` não vale em sessões na nuvem. Para as próximas sessões com este repositório, dá para adicionar `.claude/settings.json` com `"permissions": { "allow": ["mcp__ElevenLabs"] }` e fazer commit (isso não foi feito aqui).
- **Testes headless:** os scripts de `tools/headless-tests/` esperam um `vite preview` na porta 4173. Rodam com `node run.cjs <pasta-de-saida> <script.js>`. Com renderização por software o jogo roda a ~2 fps, então os testes esperam pelas fases do jogo e não por tempos fixos.
