// Elementos: cor, nome, habilidade especial de duelo e estilo de ataque.
export const ELEMENTS = {
  forca: { name: 'Força', colors: ['#ff4d4d', '#ffb199'], glyph: 'fist', ability: 'smash', abilityName: 'Golpe Esmagador', abilityDesc: 'Causa 2x de dano.' },
  fogo: { name: 'Fogo', colors: ['#ff6a00', '#ffd000'], glyph: 'flame', ability: 'burn', abilityName: 'Incendiar', abilityDesc: 'Dano + queimadura por 3 turnos.' },
  gelo: { name: 'Gelo', colors: ['#7fdcff', '#e8fbff'], glyph: 'snow', ability: 'freeze', abilityName: 'Congelar', abilityDesc: 'Dano + alvo perde o próximo turno.' },
  raio: { name: 'Raio', colors: ['#ffe600', '#7a5cff'], glyph: 'bolt', ability: 'chain', abilityName: 'Corrente Elétrica', abilityDesc: 'Atinge todos os inimigos (60%).' },
  agua: { name: 'Água', colors: ['#1f8bff', '#7ff0ff'], glyph: 'wave', ability: 'heal', abilityName: 'Maré Curativa', abilityDesc: 'Cura o aliado mais ferido.' },
  natureza: { name: 'Natureza', colors: ['#38d16a', '#d8ff6a'], glyph: 'leaf', ability: 'regen', abilityName: 'Florescer', abilityDesc: 'Regenera todo o time.' },
  mente: { name: 'Mente', colors: ['#ff5ce1', '#a35cff'], glyph: 'eye', ability: 'weaken', abilityName: 'Pesadelo', abilityDesc: 'Dano + reduz ataque do alvo.' },
  sombra: { name: 'Sombra', colors: ['#5b2a86', '#1b0b2e'], glyph: 'moon', ability: 'drain', abilityName: 'Drenar', abilityDesc: 'Dano e cura metade.' },
  luz: { name: 'Luz', colors: ['#fff6b0', '#ffc94d'], glyph: 'sun', ability: 'shield', abilityName: 'Égide', abilityDesc: 'Escudo para todo o time.' },
  tecnologia: { name: 'Tecnologia', colors: ['#00ffd5', '#2b6cff'], glyph: 'gear', ability: 'pierce', abilityName: 'Sobrecarga', abilityDesc: '1.6x de dano, ignora escudo.' },
  tempo: { name: 'Tempo', colors: ['#d9b77a', '#5ce1ff'], glyph: 'hourglass', ability: 'haste', abilityName: 'Acelerar', abilityDesc: 'Dano + joga de novo.' },
  cosmos: { name: 'Cosmos', colors: ['#7a1fff', '#ff4df0'], glyph: 'planet', ability: 'nova', abilityName: 'Supernova', abilityDesc: '2.4x de dano num alvo aleatório.' },
};

export const ELEMENT_KEYS = Object.keys(ELEMENTS);

// Cada elemento é forte contra o próximo do ciclo.
const CYCLE = ['forca', 'tecnologia', 'raio', 'agua', 'fogo', 'gelo', 'natureza', 'mente', 'sombra', 'luz', 'tempo', 'cosmos'];
export function elementMultiplier(att, def) {
  const i = CYCLE.indexOf(att);
  const j = CYCLE.indexOf(def);
  if ((i + 1) % CYCLE.length === j) return 1.5;
  if ((j + 1) % CYCLE.length === i) return 0.75;
  return 1;
}
export const strongAgainst = (el) => CYCLE[(CYCLE.indexOf(el) + 1) % CYCLE.length];
