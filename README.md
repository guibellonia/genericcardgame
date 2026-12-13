# ⚡ SUPERPACK

Jogo 3D em primeira pessoa (navegador, Three.js) de **abrir pacotes de cartas de super poderes**. Você compra pacotes no celular, eles caem do céu na sua mesa, você rasga, revela carta por carta (com hype proporcional à raridade), guarda no álbum, expõe as melhores na mesa e na estante, negocia no mercado e duela contra bots ou outros jogadores.

![stack](https://img.shields.io/badge/three.js-r187-black) ![gsap](https://img.shields.io/badge/GSAP-3-88ce02) ![postprocessing](https://img.shields.io/badge/pmndrs-postprocessing-blue)

## Rodando

```bash
npm install
npm run dev          # jogo em http://localhost:5173
npm run server       # (opcional) servidor de duelos online em ws://localhost:8787
npm run build        # build de produção em dist/
```

Sem servidor, o matchmaking cai automaticamente para um **bot do seu nível** (o MMR e o deck do bot se ajustam ao seu).
Para jogar online com outra pessoa: rode `npm run server` numa máquina acessível e coloque o endereço em **Celular → Ajustes → Servidor de duelos online** (ex.: `ws://192.168.0.10:8787`).

## Controles

| Ação | Como |
| --- | --- |
| Olhar ao redor (limitado) | mover o mouse |
| Virar para a estante / voltar | `Q` ou botão ↻ |
| Pegar celular / pacote / álbum / carta exposta | clique |
| Rasgar o pacote | arraste horizontal (ou clique para rasgar automático) |
| Revelar próxima carta | clique / `Espaço` |
| Fechar celular/álbum/inspeção | `Esc` |

## O que tem

- **Quarto cozy em 3D** com mesa, luminária com sombras, janela com céu animado (shader), cortinas, cama, luzinhas, partículas ambiente, iluminação HDRI e pós-processamento (bloom, profundidade de campo, aberração cromática, vinheta, SMAA, tone mapping AgX).
- **10 temas de quarto**: Cozy Clássico, Cozy Futurista, Cozy Universal, Cabana na Floresta, Chalé de Inverno, Pôr do Sol na Praia, Quarto Sakura, Neon Chuvoso, Base Submarina e Santuário Celestial — cada um com paredes, piso, luz, vista da janela, partículas e um objeto temático próprios. Desbloqueio por **conquista** ou **compra no celular**.
- **Celular 3D**: ao clicar, levanta devagar até a frente da câmera, o fundo desfoca e a tela vira uma interface real (Loja, Mercado, Duelo, Álbum, Quarto, Conquistas, Ajustes).
- **Pacotes**: 4 tipos (Básico, Herói, Lendário, Cósmico). O pacote cai de um portal no teto, quica na mesa, você pega, rasga (a tira sai com física/partículas) e as cartas saem da embalagem.
- **25 raridades**: Common → Uncommon → Rare → Super Rare → Ultra Rare → Epic → Super Epic → Ultra Epic → Legendary → Super Legendary → Ultra Legendary → Extra Legendary → Hyper Legendary → Mythical → Super Mythical → Ultra Mythical → Extra Mythical → Hyper Mythical → Extreme → Super Extreme → Ultra Extreme → Godlike → Super Godlike → Impossible → Unobtainable.
- **5 versões por carta**: Normal, **Holográfica**, **Shiny**, **Dourada**, **Diamante** — cada uma soma raridade efetiva, valor e atributos. Todas renderizadas por shader (arco-íris que reage ao ângulo, glitter, ouro com reflexo, facetas de diamante).
- **932 cartas únicas** (× 5 versões = 4.660 colecionáveis), geradas de forma determinística a partir de ~160 poderes + modificadores por faixa de raridade ("Teletransporte de Segunda-feira", "Martelo da Tempestade Rúnico", "Big Bang de Bolso Além da Compreensão"…).
- **Arte**: estilos procedurais por carta — pixel art, rabisco em caderno, quadrinho com retícula e onomatopeia, synthwave neon, pintura, cósmico — mais artes geradas por IA. A partir de Mythical a carta é *full-art*; a partir de Epic algumas cartas são **animadas** (parallax, ondulação, faíscas), e quanto mais rara, mais animada.
- **Hype da revelação** em 6 níveis: de um brilho simples até blackout do quarto, batimentos cardíacos, letterbox, raios de luz, onda de choque, confete, texto gigante e "1 em X cartas".
- **Exposição**: 5 suportes de acrílico na mesa + estante com 15 lugares atrás de você. Clique numa carta exposta para inspecionar e girar.
- **Álbum** com páginas que viram, filtros, busca, variantes conquistadas e montagem de deck.
- **Mercado** no celular: ofertas de NPCs que mudam a cada 8 min, preços que oscilam com histórico (sparkline), anúncios próprios com venda por probabilidade conforme o preço, e venda rápida.
- **Duelos**: casual ou ranqueado (MMR/Elo, ranks Bronze → Lenda), 5×5 na mesa, vantagem de elemento, habilidade especial por elemento. **Cada carta tem animação de ataque própria** (arquétipo, cores, trajetória e impacto derivados da seed); raridades altas ganham foco de câmera, e as mais raras ganham uma **cutscene**.
- **Conquistas**, bônus diário, tutorial curto no início, cursor customizado, música lo-fi e efeitos sonoros 100% sintetizados (WebAudio).

## Bibliotecas e assets

| | Uso |
| --- | --- |
| [three.js](https://threejs.org) | renderização 3D |
| [pmndrs/postprocessing](https://github.com/pmndrs/postprocessing) | bloom, DOF, SMAA, aberração cromática, tone mapping |
| [GSAP](https://gsap.com) | todas as transições e curvas de animação |
| [@pmndrs/assets](https://github.com/pmndrs/assets) | HDRIs (Poly Haven, CC0) empacotados via npm — iluminação/reflexos por tema |
| [@fontsource](https://fontsource.org) | fontes Bungee, Inter, Permanent Marker (self-hosted) |
| [ws](https://github.com/websockets/ws) | servidor de matchmaking |

Sugestões para evoluir os modelos 3D (CC0, prontos para glTF): [Poly Haven](https://polyhaven.com) (modelos/texturas/HDRIs), [Kenney](https://kenney.nl/assets) (furniture kit), [Quaternius](https://quaternius.com) e [Poly Pizza](https://poly.pizza). Os móveis atuais são procedurais para o jogo rodar sem downloads externos.

## Artes por IA (Google Flow, etc.)

As artes de IA ficam em `public/art/`. Para adicionar novas sem mexer em código, edite `public/art/manifest.json`:

```json
{
  "Teia Urbana": "art/teia-urbana.webp",
  "c0420": "art/minha-arte.webp"
}
```

A chave pode ser o **nome exato** da carta ou o **id** (`c0001`…`c0932`, visível no rodapé da carta como `#0420`). Use imagens retrato 3:4 (ex.: 864×1152). Veja `docs/PROMPTS.md` para prompts prontos.

## Estrutura

```
src/
  core/      estado salvo, eventos, RNG determinístico, áudio sintetizado
  data/      raridades, elementos, poderes, catálogo, temas, conquistas
  cards/     arte procedural, layout da carta (canvas), carta 3D + shader de variantes
  world/     quarto, texturas procedurais, céu da janela
  player/    câmera em 1ª pessoa, cursor, raycasting
  fx/        partículas, pós-processamento, blocos de hype
  game/      celular, pacote 3D, abertura, álbum, exposição, mercado
  duel/      motor de regras (determinístico), efeitos de ataque, batalha, rede
  ui/        HUD, apps do celular, tutorial, helpers de DOM
server/      matchmaking + relay (roda o mesmo motor de regras e só repassa ações válidas)
```

O progresso é salvo no `localStorage` do navegador.
