#!/usr/bin/env python3
"""Gera tools/art-prompts.json: um prompt por poder (Recraft 4.1 Flash) e por carta assinatura (Krea 3).

Direção de arte: tudo em estilo anime, com variações por grupo: técnicas tradicionais reconhecíveis, paletas contidas, sem texto.
- Poderes básicos: pixel art 16-bit / rabisco a lápis e giz / risografia em duas cores
- Poderes heróicos: quadrinho dos anos 60 com retícula / guache com pincelada visível
- Poderes cósmicos: pintura a óleo barroca com folha de ouro / gravura em metal com tinta dourada
"""
import json, re, unicodedata, pathlib

def slug(s):
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode()
    return re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')

RISO = [('warm red', 'teal'), ('cobalt blue', 'orange'), ('fluorescent pink', 'forest green'), ('violet', 'sunflower yellow'), ('burgundy', 'sky blue')]

def basic_style(i):
    k = i % 3
    if k == 0:
        return 'cozy slice-of-life anime illustration, soft afternoon light, clean line art, gentle pastel colors'
    if k == 1:
        return '1990s cel anime frame, hand-painted watercolor background, flat cel shading, subtle film grain'
    return 'chibi anime illustration, cute super-deformed proportions, bold clean outlines, simple pastel background'

def hero_style(i):
    if i % 2 == 0:
        return 'dynamic shonen anime key visual, bold line art, speed lines, vivid cel shading, dramatic perspective'
    return 'cinematic anime film still, detailed painted background, warm rim lighting, rich colors'

def cosmic_style(i):
    if i % 2 == 0:
        return 'epic anime movie key visual, painterly cosmic sky, volumetric light, vast sense of scale'
    return 'dark seinen anime illustration, heavy ink shadows, gold and deep violet accents, intricate detail'

TAIL = 'Centered composition, full figure visible with space around it, wordless image.'

BASIC = {
    'Supervelocidade': ('a courier sprinting so fast that afterimages and swirling leaves trail behind them down a quiet street', 'playful'),
    'Voo': ('a nervous caped teenager hovering above old rooftops while a flock of pigeons circles around them', 'playful'),
    'Visão de Raio-X': ('a curious kid with softly glowing eyes seeing the skeletons of people walking behind a brick wall', 'playful'),
    'Teletransporte': ('a man vanishing in a puff of sparkles on one side of a living room and reappearing on the other side in mismatched socks', 'playful'),
    'Telecinese': ('a frowning girl concentrating while books, a teapot and a sleepy cat float in the air around her', 'playful'),
    'Pirocinese': ('a grinning grill cook lighting a backyard barbecue with a single fiery glance', 'playful'),
    'Criocinese': ('a kid freezing an entire ice cream cart with a frosty breath, icicles hanging everywhere', 'playful'),
    'Eletrocinese': ('a person charging a phone just by holding it, small blue lightning arcs crawling over their forearms', 'playful'),
    'Respiração Aquática': ('a swimmer without any gear sitting on the sea floor chatting with bored fish', 'nostalgic'),
    'Elasticidade': ('an office worker stretching one rubbery arm across a whole office to grab a stapler', 'playful'),
    'Superaudição': ('a person cupping huge ears, hearing a distant microwave beep through three apartment walls', 'playful'),
    'Fala com Animais': ('a woman having a serious conversation with a smug cat that looks back with total disdain', 'playful'),
    'Fotossíntese': ('a hero with leafy green hair basking in sunlight on a balcony, eyes closed in bliss', 'intimate'),
    'Duplicação': ('five identical copies of the same tired person washing a mountain of dishes together', 'playful'),
    'Encolhimento': ('a thumb-sized hero throwing a punch at a giant cockroach on a kitchen floor', 'playful'),
    'Gigantismo': ('a gentle giant carefully ducking under a city bridge, trying not to hit the lamp posts', 'playful'),
    'Fator de Cura': ('a skateboarder in mid-fall whose scraped knee is already sparkling and healing', 'playful'),
    'Magnetismo': ('a man in a suit pulling forks, coins and paper bills toward his chest with a magnetic pull', 'playful'),
    'Sorte Absurda': ('a smiling driver finding the only free parking spot right in front of the door, four-leaf clovers drifting around', 'playful'),
    'Pele de Pedra': ('a hero made of cracked granite calmly shrugging off a shower of falling bricks', 'epic'),
    'Grito Sônico': ('a singer whose scream shatters a whole row of windows into glittering shards', 'epic'),
    'Sombra Viva': ('a man walking under a streetlight while his shadow walks off in the opposite direction', 'melancholic'),
    'Hackear Máquinas': ('a teenager whispering to a friendly wifi router that glows back like a pet', 'playful'),
    'Precognição': ('a bored moviegoer already knowing the ending, ghostly future film frames floating around their head', 'playful'),
    'Controle do Vento': ('a woman drying her long hair with a small swirling tornado in her palm', 'playful'),
    'Hidrocinese': ('a man in a raincoat making the falling rain curve around him in a perfect spiral', 'nostalgic'),
    'Brilho Intenso': ('a person glowing like a paper lantern, lighting up a dark street during a blackout', 'intimate'),
    'Pulo Gigante': ('a hero leaping over an entire city block in a single jump, knees tucked', 'epic'),
    'Absorção de Energia': ('a hero sipping electricity from a wall socket through a bendy straw', 'playful'),
    'Camuflagem': ('a person blending perfectly into floral wallpaper, only their eyes and smile visible', 'playful'),
    'Ecolocalização': ('a blindfolded hero in a dark cave seeing the walls through rings of sound waves', 'gritty'),
    'Memória Perfeita': ('a scholar surrounded by hundreds of floating memories shaped like old photographs', 'nostalgic'),
    'Pausa de Um Segundo': ('a hero standing perfectly still while raindrops and a falling coffee cup freeze in midair', 'intimate'),
    'Estômago de Aço': ('a hero happily eating a strange glowing sandwich straight from an old refrigerator', 'playful'),
    'Atravessar Paredes': ('a translucent hero walking halfway through a brick wall', 'playful'),
    'Visão Noturna': ('a hero with glowing green eyes walking calmly through a pitch black forest', 'gritty'),
    'Controle de Plantas': ('a gardener conducting giant ferns and vines that dance around her like an orchestra', 'playful'),
    'Ímã de Gatos': ('a man walking down a street followed by dozens of cats of every color', 'playful'),
    'Superagilidade': ('an acrobat dodging a flying slipper with an impossible backflip', 'playful'),
    'Bolhas Indestrutíveis': ('a child bouncing down a hill inside a giant unbreakable soap bubble', 'playful'),
    'Origami Vivo': ('a person folding paper cranes and a paper dragon that come alive and fly away', 'intimate'),
    'Tinta Viva': ('a painter whose freshly painted fox leaps out of the canvas', 'playful'),
    'Sintonia de Rádio': ('a person with radio antennae on their head hearing every station at once, sound waves swirling', 'playful'),
    'Pele Espelhada': ('a hero with chrome mirror skin reflecting a startled crowd', 'playful'),
    'Controle de Areia': ('a beachgoer raising a towering sandcastle with a single wave of the hand', 'playful'),
    'Faro Canino': ('a detective sniffing the air and following a glowing scent trail toward a cheese bread', 'playful'),
    'Dobrar Metal': ('a strongman bending steel spoons into an elegant sculpture', 'playful'),
    'Mãos de Lava': ('a hero with glowing molten hands accidentally melting a doorknob', 'playful'),
    'Hálito Congelante': ('a man blowing frost onto a soda can, snowflakes forming in the air', 'playful'),
    'Neblina Portátil': ('a person disappearing into their own small personal cloud of fog', 'melancholic'),
    'Choque Estático': ('two friends hugging while static sparks crackle between them and their hair stands up', 'playful'),
    'Ilusão Óptica': ('a magician standing among impossible staircases and looping optical illusions', 'playful'),
    'Relógio Interno': ('a punctual hero with brass clock gears visible inside their chest', 'nostalgic'),
    'Gravidade Leve': ('a person floating two centimeters above the floor while calmly reading a book', 'intimate'),
    'Escudo de Energia': ('a hero holding up a glowing dome shield against a heavy hailstorm', 'epic'),
    'Ondas de Calor': ('a hero radiating shimmering heat waves that melt nearby ice cubes and bend the air', 'playful'),
    'Drone Companheiro': ('a kid with a tiny loyal robot drone beeping happily on their shoulder', 'playful'),
    'Café Infinito': ('a sleepy office worker holding an enormous steaming coffee mug that pours an endless river of coffee around the room', 'playful'),
}

HERO = {
    'Fúria Esmeralda': ('a mild scientist mid-transformation into a towering stone-skinned brute with glowing green veins, torn shirt, clenched fists', 'epic'),
    'Anel da Vontade': ('a young pilot whose glowing ring projects a giant hammer made of pure light', 'epic'),
    'Reino Quântico': ('a hero in a sleek helmet shrinking into a swirling subatomic world of glowing particles', 'ethereal'),
    'Armadura de Reator': ('an inventor in a sleek riveted copper exosuit with a glowing core, welding sparks around', 'epic'),
    'Escudo Estelar': ('a soldier hero throwing a round bronze shield that ricochets between walls', 'epic'),
    'Regeneração Sarcástica': ('a scarred mercenary in a black hoodie grinning while their wounds close on their own', 'playful'),
    'Sabre de Plasma': ('a hooded knight igniting a humming beam sword in a dark hangar', 'epic'),
    'Força Mística': ('a robed hermit lifting a crashed starship out of a swamp with one outstretched hand', 'epic'),
    'Respiração do Sol': ('a young swordsman in a flowing haori slashing in an arc of swirling flames', 'epic'),
    'Caderno do Destino': ('a pale student writing in a black notebook while a tall shadowy figure watches over their shoulder', 'gritty'),
    'Bola de Chi': ('a martial artist in a white gi thrusting both palms forward, releasing a blue ball of energy', 'epic'),
    'Cogumelo Gigante': ('a young gardener in overalls growing to giant size after eating a glowing spotted mushroom', 'playful'),
    'Pistola de Portais': ('a scientist firing a strange device that opens two swirling portals on opposite walls', 'playful'),
    'Cinto de Utilidades': ('a caped vigilante pulling the perfect gadget from a utility belt on a rainy rooftop at night', 'gritty'),
    'Laço da Verdade': ('an amazon warrior in armor swinging a glowing golden lasso around a nervous liar', 'epic'),
    'Velocidade Azul': ('a spiky-haired runner in bright sneakers blazing through loops on a green hillside, a trail of golden sparks', 'playful'),
    'Tridente das Marés': ('a bearded sea king raising a golden trident as a giant wave rises behind him', 'epic'),
    'Visão Laser': ('a hero with glowing eyes firing twin red beams that cut through a steel beam', 'epic'),
    'Rainha do Inverno': ('a queen with flowing silver hair raising a crystal ice palace with a sweep of her hands', 'ethereal'),
    'Formigamento do Perigo': ('a teenage hero sensing danger, ghostly warning lines radiating from the back of the head', 'playful'),
    'Máscara do Caos': ('a man wearing a carved wooden trickster mask whose body turns elastic and cartoonish, spinning like a tornado', 'playful'),
    'Pó de Fada': ('a boy in green flying over a night city with a tiny glowing fairy and a trail of golden dust', 'ethereal'),
    'Bolso do Futuro': ('a chubby round robot companion pulling an impossible gadget out of a magic belly pocket', 'playful'),
    'Oito Portões': ('a martial artist in a training gi bursting with steaming red aura as eight inner gates open', 'epic'),
    'Alquimia Equivalente': ('a young alchemist clapping hands and transmuting the ground into a stone spear inside a glowing circle', 'epic'),
    'Poder Herdado': ('a determined student with lightning crackling through veins, a passed torch of power glowing in the fist', 'epic'),
    'Espírito de Combate': ('a tall stern fighter with a muscular ghostly guardian spirit throwing a barrage of punches behind him', 'epic'),
    'Cabine do Tempo': ('an eccentric traveler stepping out of an old blue telephone booth into a swirling time vortex', 'nostalgic'),
    'Carro a 88 por Hora': ('a vintage silver sports car leaving fiery tire tracks as it vanishes into a flash of time', 'nostalgic'),
    'Simbionte Faminto': ('a living black goo creature with glowing violet eyes wrapping around its startled host', 'gritty'),
    'Motoqueiro em Chamas': ('a biker with a flaming skull riding a burning motorcycle on a desert highway at night', 'gritty'),
    'Canção de Ninar': ('a small fluffy cloud-like creature singing a lullaby while everyone around falls asleep', 'playful'),
    'Bochechas Elétricas': ('a fluffy orange squirrel-like creature with a lightning-shaped tail crackling with static electricity', 'playful'),
    'Esfera de Captura': ('a young trainer throwing a glowing capsule that opens with a beam of light as a creature materializes', 'playful'),
    'Cajado do Mago Cinzento': ('an old wizard in grey robes standing on a narrow stone bridge raising a glowing staff against a fiery demon', 'epic'),
    'Anel da Invisibilidade': ('a small hooded traveler slipping a plain golden ring onto a finger, half of the body already fading', 'melancholic'),
    'Asas de Anjo Caído': ('a fallen angel with black feathered wings kneeling on a ruined cathedral roof', 'melancholic'),
    'Martelo Cartoon': ('a cartoon hero pulling a gigantic wooden mallet out of nowhere and bonking a villain', 'playful'),
    'Vassoura de Corrida': ('a young witch racing on a broomstick through a sky stadium full of cheering crowds', 'playful'),
    'Transformação Lunar': ('a magical girl transforming under a full moon amid ribbons and sparkles', 'ethereal'),
    'Combo Infinito': ('a street fighter landing a never-ending combo of kicks, motion trails looping around the opponent', 'epic'),
    'Mecha Gigante': ('a pilot climbing into a giant teal and ivory robot standing over a city at sunset', 'epic'),
    'Ninja das Sombras': ('a ninja creating a crowd of smoke clones on a moonlit rooftop', 'playful'),
}

COSMIC = {
    'Buraco Negro Portátil': ('a figure holding a small black hole in an open hand, light and stars spiraling into it', 'epic'),
    'Supernova Interior': ('a hero exploding like a star, rings of fire and light bursting from the chest', 'epic'),
    'Tecelagem da Realidade': ('a weaver pulling a single glowing thread that unravels a city into strands of light', 'ethereal'),
    'Onipresença': ('the same calm figure standing in dozens of places at once across a vast landscape', 'ethereal'),
    'Paradoxo Vivo': ('a person shaking hands with an older version of themselves inside a looping clock', 'ethereal'),
    'Multiversalidade': ('a hero facing a mirror hall of infinite alternate versions of themselves, each different', 'epic'),
    'Coração de Estrela': ('a hero holding a burning miniature sun where the heart should be', 'epic'),
    'Entropia Reversa': ('ruins of a temple reassembling themselves stone by stone around a meditating figure', 'ethereal'),
    'Nome Verdadeiro': ('a sorcerer speaking a glowing true name that binds a dragon in chains of light', 'epic'),
    'Vácuo Absoluto': ('a lone figure standing in an absolute black void, light bending away around them', 'melancholic'),
    'Fênix Eterna': ('a woman rising from ashes as a colossal phoenix of fire', 'epic'),
    'Leviatã Abissal': ('an immense sea leviathan whose body forms an entire ocean, a tiny ship on its back', 'epic'),
    'Inverno Cósmico': ('a frost titan freezing a planet in space, ice spreading across its surface', 'epic'),
    'Relâmpago Primordial': ('the first bolt of lightning splitting a primordial sky above a newborn world', 'epic'),
    'Mente Colmeia Galáctica': ('thousands of glowing beings linked by threads of light into one giant cosmic brain', 'ethereal'),
    'Gênese Verde': ('a goddess planting a seed that grows a forest across the surface of a barren moon', 'ethereal'),
    'Singularidade Tecnológica': ('a towering machine intelligence dreaming galaxies inside its glass circuitry', 'epic'),
    'Ressonância Planetária': ('a hero punching the ground so hard that rings of shockwaves ripple across the whole planet', 'epic'),
    'Cronofagia': ('a shadowy creature devouring golden clock hands that drip like honey', 'gritty'),
    'Arquiteto de Dimensões': ('an architect drafting entire universes as blueprints floating in the air', 'ethereal'),
    'Instinto Prateado': ('a calm fighter with silver hair and a silver aura dodging every blow without looking', 'epic'),
    'Infinito Entre Nós': ('a calm sorcerer wearing a silk blindfold as fists stop in midair, an invisible infinite gap around him', 'epic'),
    'Rei das Sombras Erguidas': ('a hooded hunter raising an army of shadow soldiers from the ground with one command', 'epic'),
    'Espada Que Corta o Destino': ('a swordswoman slicing through the glowing threads of fate that bind the world', 'epic'),
    'Titã Fundador': ('a colossal titan roaring as countless giants awaken inside massive walls', 'epic'),
    'Olhar Medusa Estelar': ('a gorgon with serpent hair turning falling stars into stone with a single gaze', 'gritty'),
    'Guardião do Multiverso': ('a watcher in a hooded robe gazing at countless glowing timelines branching like a tree', 'ethereal'),
    'Último Bit': ('a figure pulling the last glowing bit out of a vast simulated world that dissolves into code', 'ethereal'),
    'Aurora Infinita': ('a figure walking on an endless ribbon of aurora light across the night sky', 'ethereal'),
    'Maré do Fim do Mundo': ('a tidal wave the size of a continent rising over a tiny lighthouse', 'epic'),
}

# Cartas assinatura (Krea 3). As 3 que já têm arte (Super Força, Mente, Código) ficam de fora.
SIGS = [
    ('Super Força', 0, 'a skinny kid proudly lifting a small car over their head on a sunny street, neighbors staring', 'chibi anime illustration, bold clean outlines, bright pastel colors', 'playful'),
    ('Invisibilidade', 1, 'a kid whose lower half is fading into dotted outlines while the upper half waves hello', 'cozy slice-of-life anime illustration, soft afternoon light, pastel colors', 'playful'),
    ('Mente do Mundo Invertido', 2, 'a quiet girl with short hair and a nosebleed lifting objects with her mind while string lights flicker in a dark room', '1980s retro anime still, cel shading, red and teal lighting, film grain', 'gritty'),
    ('Código Verde', 3, 'a hacker in a long black coat and small sunglasses seeing the world as falling green code, bullets frozen in the air', '1990s cyberpunk anime still, cel shading, green monochrome lighting, rain', 'gritty'),
    ('Guardião Espectral', 4, 'a young wizard summoning a giant translucent silver-blue stag made of light over a misty lake at night', 'fantasy anime film still, soft glow, deep blue night palette', 'ethereal'),
    ('Teia Urbana', 5, 'a masked acrobat hero in a charcoal and brick-red suit swinging between skyscrapers on a glowing silk thread at dusk', 'dynamic shonen anime key visual, speed lines, warm sunset rim light', 'playful'),
    ('Garras de Metal Vivo', 6, 'a feral hero in a battered bomber jacket with long steel claws extended from each fist, standing in the rain', 'gritty seinen anime illustration, heavy ink shadows, muted colors', 'gritty'),
    ('Velocista Escarlate', 7, 'a runner in a crimson suit tearing through a city avenue, red lightning trails and blown-back newspapers behind him', 'dynamic shonen anime key visual, motion streaks, vivid cel shading', 'urgent'),
    ('Punho de Meteoro', 8, 'a bald hero in a plain white tracksuit and a short cape throwing one calm punch that splits the clouds in half', 'minimalist anime illustration, flat colors, deadpan expression, huge sky', 'epic'),
    ('Martelo da Tempestade', 9, 'a bearded Norse warrior raising a stone hammer crackling with lightning on a cliff above a stormy sea', 'epic anime movie key visual, storm light, dramatic clouds', 'epic'),
    ('Corpo de Borracha', 10, 'a cheerful young sailor with a wide grin stretching his rubbery arm across a huge ocean wave toward a ship', 'bright adventure anime illustration, summer light, vivid blues', 'playful'),
    ('Portais Arcanos', 11, 'a sorcerer in a deep blue coat opening a circular portal of golden sparks above a folding city', 'fantasy anime key visual, gold and indigo palette, ornate magic circles', 'ethereal'),
    ('Olho Espiral Carmesim', 12, 'a swordsman with a glowing crimson spiral iris as black feathers scatter around him', 'dark anime illustration, ink wash shadows, single crimson accent', 'melancholic'),
    ('Onda Espiritual Concentrada', 13, 'a martial artist firing a massive blue energy beam from cupped hands across a rocky wasteland', 'cinematic shonen anime key visual, volumetric blue light, flying debris', 'epic'),
    ('Despertar Dourado Final', 14, 'a fighter screaming as his hair turns spiky and golden inside a crackling aura, rocks levitating', 'epic shonen anime key visual, golden light against a dark stormy sky', 'epic'),
    ('Rei dos Kaiju Atômico', 15, 'a colossal reptilian sea monster with glowing blue dorsal spines rising from the harbor at night beside a lit city', 'cinematic anime film still, rain and mist, cold blue light', 'epic'),
    ('Titã Colossal das Muralhas', 16, 'an enormous giant wreathed in steam peering over a medieval stone wall at tiny soldiers', 'dark fantasy anime key visual, smoke and embers, muted earthy palette', 'gritty'),
    ('Mestre dos Quatro Elementos', 17, 'a young monk in flowing robes floating inside a sphere of water, fire, earth and air, eyes glowing', 'epic anime film still, soft gold light, sweeping wind', 'epic'),
    ('Domínio Absoluto', 18, 'a sorcerer with closed eyes standing inside an endless void domain of stars and floating hands', 'surreal anime key visual, deep indigo and white, symmetrical composition', 'ethereal'),
    ('Joia do Tempo Quebrado', 19, 'a cracked green gem floating above an open hand, each shard reflecting a different moment in time', 'surreal anime illustration, glowing shards, dark background', 'ethereal'),
    ('Devorador de Mundos', 20, 'a giant cosmic being in ornate armor holding a planet like a fruit, galaxies behind him', 'epic anime movie key visual, cosmic scale, painterly nebula sky', 'epic'),
    ('Estalo das Seis Gemas', 21, 'an armored hand with six glowing jewels snapping its fingers as half of the stars turn to dust', 'epic anime movie key visual, dramatic chiaroscuro, gold and violet palette', 'epic'),
    ('Big Bang de Bolso', 22, 'a tiny universe bursting into existence in the palm of an open hand, galaxies spiraling outward', 'epic anime movie key visual, cosmic light, awe-inspiring scale', 'ethereal'),
    ('O Apagador da Existência', 23, 'a faceless figure erasing reality like a pencil eraser, a white void spreading across a city', 'surreal anime illustration, sketchy unfinished line art bleeding into the void', 'melancholic'),
    ('O Autor', 24, 'a giant hand with a fountain pen writing the universe on an endless page, anime characters climbing out of the ink', 'surreal anime illustration, ink and watercolor, gold leaf details', 'ethereal'),
]

def main():
    out = {'recraft': [], 'krea': []}
    for i, (name, (subj, mood)) in enumerate(BASIC.items()):
        out['recraft'].append({'power': name, 'file': f'p-{slug(name)}.webp', 'prompt': f'{subj[0].upper()}{subj[1:]}. {basic_style(i)[0].upper()}{basic_style(i)[1:]}. {TAIL} {mood.capitalize()}.'})
    for i, (name, (subj, mood)) in enumerate(HERO.items()):
        out['recraft'].append({'power': name, 'file': f'p-{slug(name)}.webp', 'prompt': f'{subj[0].upper()}{subj[1:]}, original character design. {hero_style(i)[0].upper()}{hero_style(i)[1:]}. {TAIL} {mood.capitalize()}.'})
    for i, (name, (subj, mood)) in enumerate(COSMIC.items()):
        out['recraft'].append({'power': name, 'file': f'p-{slug(name)}.webp', 'prompt': f'{subj[0].upper()}{subj[1:]}. {cosmic_style(i)[0].upper()}{cosmic_style(i)[1:]}. {TAIL} {mood.capitalize()}.'})
    for name, rarity, subj, style, mood in SIGS:
        out['krea'].append({'signature': name, 'rarity': rarity, 'file': f's-{slug(name)}.webp', 'prompt': f'{subj[0].upper()}{subj[1:]}, original character design. {style[0].upper()}{style[1:]}. {TAIL} {mood.capitalize()}.'})
    p = pathlib.Path(__file__).with_name('art-prompts.json')
    p.write_text(json.dumps(out, ensure_ascii=False, indent=1))
    print(len(out['recraft']), 'recraft;', len(out['krea']), 'krea')

if __name__ == '__main__':
    main()
