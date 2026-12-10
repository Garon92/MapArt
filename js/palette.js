// Barvy map v Minecraftu (MapColor, Java Edition 1.17 až 26.x; Bedrock je ukazuje stejně).
// Bajt v datech mapy = id * 4 + odstín. Bajty 0–3 jsou průhledné.
// Odstín násobí základní barvu celočíselně jako hra: 0 = ×180/255, 1 = ×220/255, 2 = ×255/255, 3 = ×135/255.

/** [id, klíč ve hře, česky, typický blok, r, g, b] */
export const BASE_COLORS = [
  [1, 'GRASS', 'tráva', 'grass_block', 127, 178, 56],
  [2, 'SAND', 'písek', 'sand', 247, 233, 163],
  [3, 'WOOL', 'pavučina', 'cobweb', 199, 199, 199],
  [4, 'FIRE', 'oheň', 'redstone_block', 255, 0, 0],
  [5, 'ICE', 'led', 'packed_ice', 160, 160, 255],
  [6, 'METAL', 'železo', 'iron_block', 167, 167, 167],
  [7, 'PLANT', 'listí', 'oak_leaves', 0, 124, 0],
  [8, 'SNOW', 'sníh', 'snow_block', 255, 255, 255],
  [9, 'CLAY', 'jíl', 'clay', 164, 168, 184],
  [10, 'DIRT', 'hlína', 'coarse_dirt', 151, 109, 77], // hrubá hlína: tráva z vedlejších bloků na ni nepřeroste (na obyčejnou ano)
  [11, 'STONE', 'kámen', 'stone', 112, 112, 112],
  [12, 'WATER', 'voda', 'water', 64, 64, 255],
  [13, 'WOOD', 'dub', 'oak_planks', 143, 119, 72],
  [14, 'QUARTZ', 'křemen', 'quartz_block', 255, 252, 245],
  [15, 'COLOR_ORANGE', 'oranžová', 'orange_wool', 216, 127, 51],
  [16, 'COLOR_MAGENTA', 'purpurová', 'magenta_wool', 178, 76, 216],
  [17, 'COLOR_LIGHT_BLUE', 'světle modrá', 'light_blue_wool', 102, 153, 216],
  [18, 'COLOR_YELLOW', 'žlutá', 'yellow_wool', 229, 229, 51],
  [19, 'COLOR_LIGHT_GREEN', 'limetková', 'lime_wool', 127, 204, 25],
  [20, 'COLOR_PINK', 'růžová', 'pink_wool', 242, 127, 165],
  [21, 'COLOR_GRAY', 'šedá', 'gray_wool', 76, 76, 76],
  [22, 'COLOR_LIGHT_GRAY', 'světle šedá', 'light_gray_wool', 153, 153, 153],
  [23, 'COLOR_CYAN', 'tyrkysová', 'cyan_wool', 76, 127, 153],
  [24, 'COLOR_PURPLE', 'fialová', 'purple_wool', 127, 63, 178],
  [25, 'COLOR_BLUE', 'modrá', 'blue_wool', 51, 76, 178],
  [26, 'COLOR_BROWN', 'hnědá', 'brown_wool', 102, 76, 51],
  [27, 'COLOR_GREEN', 'zelená', 'green_wool', 102, 127, 51],
  [28, 'COLOR_RED', 'červená', 'red_wool', 153, 51, 51],
  [29, 'COLOR_BLACK', 'černá', 'black_wool', 25, 25, 25],
  [30, 'GOLD', 'zlato', 'gold_block', 250, 238, 77],
  [31, 'DIAMOND', 'diamant', 'diamond_block', 92, 219, 213],
  [32, 'LAPIS', 'lapis', 'lapis_block', 74, 128, 255],
  [33, 'EMERALD', 'smaragd', 'emerald_block', 0, 217, 58],
  [34, 'PODZOL', 'podzol', 'podzol', 129, 86, 49],
  [35, 'NETHER', 'netherrack', 'netherrack', 112, 2, 0],
  [36, 'TERRACOTTA_WHITE', 'bílá terakota', 'white_terracotta', 209, 177, 161],
  [37, 'TERRACOTTA_ORANGE', 'oranžová terakota', 'orange_terracotta', 159, 82, 36],
  [38, 'TERRACOTTA_MAGENTA', 'purpurová terakota', 'magenta_terracotta', 149, 87, 108],
  [39, 'TERRACOTTA_LIGHT_BLUE', 'světle modrá terakota', 'light_blue_terracotta', 112, 108, 138],
  [40, 'TERRACOTTA_YELLOW', 'žlutá terakota', 'yellow_terracotta', 186, 133, 36],
  [41, 'TERRACOTTA_LIGHT_GREEN', 'limetková terakota', 'lime_terracotta', 103, 117, 53],
  [42, 'TERRACOTTA_PINK', 'růžová terakota', 'pink_terracotta', 160, 77, 78],
  [43, 'TERRACOTTA_GRAY', 'šedá terakota', 'gray_terracotta', 57, 41, 35],
  [44, 'TERRACOTTA_LIGHT_GRAY', 'světle šedá terakota', 'light_gray_terracotta', 135, 107, 98],
  [45, 'TERRACOTTA_CYAN', 'tyrkysová terakota', 'cyan_terracotta', 87, 92, 92],
  [46, 'TERRACOTTA_PURPLE', 'fialová terakota', 'purple_terracotta', 122, 73, 88],
  [47, 'TERRACOTTA_BLUE', 'modrá terakota', 'blue_terracotta', 76, 62, 92],
  [48, 'TERRACOTTA_BROWN', 'hnědá terakota', 'brown_terracotta', 76, 50, 35],
  [49, 'TERRACOTTA_GREEN', 'zelená terakota', 'green_terracotta', 76, 82, 42],
  [50, 'TERRACOTTA_RED', 'červená terakota', 'red_terracotta', 142, 60, 46],
  [51, 'TERRACOTTA_BLACK', 'černá terakota', 'black_terracotta', 37, 22, 16],
  [52, 'CRIMSON_NYLIUM', 'karmínové nylium', 'crimson_nylium', 189, 48, 49],
  [53, 'CRIMSON_STEM', 'karmínový stonek', 'crimson_stem', 148, 63, 97],
  [54, 'CRIMSON_HYPHAE', 'karmínové hyfy', 'crimson_hyphae', 92, 25, 29],
  [55, 'WARPED_NYLIUM', 'zkroucené nylium', 'warped_nylium', 22, 126, 134],
  [56, 'WARPED_STEM', 'zkroucený stonek', 'warped_stem', 58, 142, 140],
  [57, 'WARPED_HYPHAE', 'zkroucené hyfy', 'warped_hyphae', 86, 44, 62],
  [58, 'WARPED_WART_BLOCK', 'zkroucená bradavice', 'warped_wart_block', 20, 180, 133],
  [59, 'DEEPSLATE', 'břidlice', 'deepslate', 100, 100, 100],
  [60, 'RAW_IRON', 'surové železo', 'raw_iron_block', 216, 175, 147],
  [61, 'GLOW_LICHEN', 'světélkující lišejník', 'glow_lichen', 127, 167, 150],
];

export const SHADES = [180, 220, 255, 135];
export const SHADE_NAMES = ['tmavá', 'střední', 'světlá', 'nejtmavší'];

/** Režimy palety: které odstíny jsou povolené. */
export const PALETTE_MODES = {
  all: { shades: [0, 1, 2, 3], label: 'Všechny barvy mapy (244)' },
  staircase: { shades: [0, 1, 2], label: 'Tři odstíny, dá se postavit schody (183)' },
  flat: { shades: [1], label: 'Jeden odstín, plochá stavba (61)' },
};

export function shadeRgb(r, g, b, shade) {
  const m = SHADES[shade];
  return [Math.floor((r * m) / 255), Math.floor((g * m) / 255), Math.floor((b * m) / 255)];
}

/** Všechny barvy: { byte, id, shade, key, name, block, rgb } seřazené podle bajtu. */
export const COLORS = BASE_COLORS.flatMap(([id, key, name, block, r, g, b]) =>
  [0, 1, 2, 3].map((shade) => ({ byte: id * 4 + shade, id, shade, key, name, block, rgb: shadeRgb(r, g, b, shade) })),
);

const BY_BYTE = new Map(COLORS.map((c) => [c.byte, c]));
const BLOCK_OF = new Map(BASE_COLORS.map(([id, , , block]) => [id, block]));

/** Další bloky se stejnou barvou na mapě (každý ověřený na mapě ve hře 26.3). Výchozí blok je v BASE_COLORS. */
const MORE_BLOCKS = {
  1: ['slime_block'],
  2: ['birch_planks', 'sandstone', 'end_stone', 'glowstone', 'bone_block'],
  3: ['mushroom_stem'],
  5: ['blue_ice'],
  7: ['spruce_leaves', 'birch_leaves', 'jungle_leaves', 'acacia_leaves', 'dark_oak_leaves', 'mangrove_leaves', 'azalea_leaves'],
  8: ['white_wool', 'white_concrete', 'white_carpet'],
  10: ['granite', 'polished_granite', 'jungle_planks', 'packed_mud'],
  11: ['cobblestone', 'andesite', 'polished_andesite', 'stone_bricks', 'smooth_stone', 'gravel'],
  14: ['diorite', 'polished_diorite', 'pale_oak_planks', 'sea_lantern'],
  15: ['orange_concrete', 'orange_carpet', 'acacia_planks', 'terracotta', 'pumpkin', 'red_sand', 'red_sandstone', 'honeycomb_block'],
  16: ['magenta_concrete', 'magenta_carpet', 'purpur_block'],
  17: ['light_blue_concrete', 'light_blue_carpet'],
  18: ['yellow_concrete', 'yellow_carpet', 'hay_block', 'bamboo_planks'],
  19: ['lime_concrete', 'lime_carpet', 'melon'],
  20: ['pink_concrete', 'pink_carpet', 'cherry_leaves', 'pearlescent_froglight'],
  21: ['gray_concrete', 'gray_carpet'],
  22: ['light_gray_concrete', 'light_gray_carpet'],
  23: ['cyan_concrete', 'cyan_carpet', 'prismarine'],
  24: ['purple_concrete', 'purple_carpet', 'amethyst_block'],
  25: ['blue_concrete', 'blue_carpet'],
  26: ['brown_concrete', 'brown_carpet', 'dark_oak_planks', 'soul_sand', 'soul_soil'],
  27: ['green_concrete', 'green_carpet', 'moss_block', 'dried_kelp_block'],
  28: ['red_concrete', 'red_carpet', 'bricks', 'nether_wart_block', 'red_mushroom_block', 'mangrove_planks'],
  29: ['black_concrete', 'black_carpet', 'coal_block', 'obsidian', 'blackstone'],
  30: ['raw_gold_block'],
  31: ['prismarine_bricks'],
  34: ['spruce_planks'],
  35: ['nether_bricks', 'red_nether_bricks'],
  36: ['cherry_planks', 'calcite'],
  43: ['tuff'],
  44: ['mud_bricks'],
  48: ['dripstone_block'],
  53: ['crimson_planks'],
  54: ['stripped_crimson_hyphae'],
  56: ['warped_planks'],
  57: ['stripped_warped_hyphae'],
  59: ['cobbled_deepslate', 'polished_deepslate', 'deepslate_bricks', 'deepslate_tiles'],
  61: ['verdant_froglight'],
};

/**
 * Sady bloků pro stavbu v survivalu: které barvy (id) mapa vynechá.
 * Drahé jsou barvy, které jdou postavit jen z bloků z devíti drahých surovin (nebo z mořského chrámu).
 */
export const BLOCK_SETS = {
  all: { label: 'Všechny bloky', off: [] },
  common: { label: 'Bez drahých bloků (o 7 barev méně)', off: [4, 6, 30, 31, 32, 33, 60] },
  wool: { label: 'Jen vlna a koberce (16 barev)', off: BASE_COLORS.map(([id]) => id).filter((id) => id !== 8 && (id < 15 || id > 29)) },
};
export const setAllows = (set, id) => !(BLOCK_SETS[set]?.off ?? []).includes(id);
/** Bajty (všechny odstíny) barev, které sada vynechá. */
export const setOffBytes = (set) => (BLOCK_SETS[set]?.off ?? []).flatMap((id) => [id * 4, id * 4 + 1, id * 4 + 2, id * 4 + 3]);

/** Bloky, ze kterých jde barvu postavit, výchozí první. */
export const blockChoices = (id) => [BLOCK_OF.get(id), ...(MORE_BLOCKS[id] ?? [])];

/** České názvy bloků, jak je píše Minecraft. */
export const BLOCK_NAMES = {
  acacia_leaves: "Akáciové listí",
  acacia_planks: "Akáciová prkna",
  amethyst_block: "Ametystový blok",
  andesite: "Andezit",
  azalea_leaves: "Listí azalky",
  bamboo_planks: "Bambusová prkna",
  birch_leaves: "Březové listí",
  birch_planks: "Březová prkna",
  black_carpet: "Černý koberec",
  black_concrete: "Černý beton",
  black_terracotta: "Černá terakota",
  black_wool: "Černá vlna",
  blackstone: "Černokámen",
  blue_carpet: "Modrý koberec",
  blue_concrete: "Modrý beton",
  blue_ice: "Modrý led",
  blue_terracotta: "Modrá terakota",
  blue_wool: "Modrá vlna",
  bone_block: "Kostní blok",
  bricks: "Cihly",
  brown_carpet: "Hnědý koberec",
  brown_concrete: "Hnědý beton",
  brown_terracotta: "Hnědá terakota",
  brown_wool: "Hnědá vlna",
  calcite: "Kalcit",
  cherry_leaves: "Třešňové listí",
  cherry_planks: "Třešňová prkna",
  clay: "Blok jílu",
  coal_block: "Uhelný blok",
  coarse_dirt: "Hrubá hlína",
  cobbled_deepslate: "Břidlicové kamenivo",
  cobblestone: "Kamení",
  cobweb: "Pavučina",
  crimson_hyphae: "Karmínová stélka",
  crimson_nylium: "Karmínové podhoubí",
  crimson_planks: "Karmínová prkna",
  crimson_stem: "Karmínová třeň",
  cyan_carpet: "Azurový koberec",
  cyan_concrete: "Azurový beton",
  cyan_terracotta: "Azurová terakota",
  cyan_wool: "Azurová vlna",
  dark_oak_leaves: "Listí tmavého dubu",
  dark_oak_planks: "Prkna z tmavého dubu",
  deepslate: "Břidlice",
  deepslate_bricks: "Břidlicové cihly",
  deepslate_tiles: "Břidlicová dlažba",
  diamond_block: "Diamantový blok",
  diorite: "Diorit",
  dried_kelp_block: "Balík sušených chaluh",
  dripstone_block: "Blok krápníku",
  emerald_block: "Smaragdový blok",
  end_stone: "Enderit",
  glass: "Sklo",
  glow_lichen: "Světélkující lišejník",
  glowstone: "Světlit",
  gold_block: "Blok zlata",
  granite: "Žula",
  grass_block: "Trávník",
  gravel: "Štěrk",
  gray_carpet: "Šedý koberec",
  gray_concrete: "Šedý beton",
  gray_terracotta: "Šedá terakota",
  gray_wool: "Šedá vlna",
  green_carpet: "Zelený koberec",
  green_concrete: "Zelený beton",
  green_terracotta: "Zelená terakota",
  green_wool: "Zelená vlna",
  hay_block: "Balík slámy",
  honeycomb_block: "Blok medových pláství",
  iron_block: "Blok železa",
  jungle_leaves: "Tropické listí",
  jungle_planks: "Prkna z tropického dřeva",
  lapis_block: "Blok lazuritu",
  light_blue_carpet: "Světle modrý koberec",
  light_blue_concrete: "Světle modrý beton",
  light_blue_terracotta: "Světle modrá terakota",
  light_blue_wool: "Světle modrá vlna",
  light_gray_carpet: "Světle šedý koberec",
  light_gray_concrete: "Světle šedý beton",
  light_gray_terracotta: "Světle šedá terakota",
  light_gray_wool: "Světle šedá vlna",
  lime_carpet: "Světle zelený koberec",
  lime_concrete: "Světle zelený beton",
  lime_terracotta: "Světle zelená terakota",
  lime_wool: "Světle zelená vlna",
  magenta_carpet: "Purpurový koberec",
  magenta_concrete: "Purpurový beton",
  magenta_terracotta: "Purpurová terakota",
  magenta_wool: "Purpurová vlna",
  mangrove_leaves: "Kořenovníkové listí",
  mangrove_planks: "Kořenovníková prkna",
  melon: "Meloun",
  moss_block: "Blok mechu",
  mud_bricks: "Vepřovice",
  mushroom_stem: "Třeň",
  nether_bricks: "Netherové cihly",
  nether_wart_block: "Blok bradavičníku",
  netherrack: "Netherová suť",
  oak_leaves: "Dubové listí",
  oak_planks: "Dubová prkna",
  obsidian: "Obsidián",
  orange_carpet: "Oranžový koberec",
  orange_concrete: "Oranžový beton",
  orange_terracotta: "Oranžová terakota",
  orange_wool: "Oranžová vlna",
  packed_ice: "Hutný led",
  packed_mud: "Hutné bahno",
  pale_oak_planks: "Prkna z bledého dubu",
  pearlescent_froglight: "Perleťový žabosvit",
  pink_carpet: "Růžový koberec",
  pink_concrete: "Růžový beton",
  pink_terracotta: "Růžová terakota",
  pink_wool: "Růžová vlna",
  podzol: "Podzol",
  polished_andesite: "Leštěný andezit",
  polished_deepslate: "Leštěná břidlice",
  polished_diorite: "Leštěný diorit",
  polished_granite: "Leštěná žula",
  prismarine: "Prismarín",
  prismarine_bricks: "Prismarínové cihly",
  pumpkin: "Dýně",
  purple_carpet: "Fialový koberec",
  purple_concrete: "Fialový beton",
  purple_terracotta: "Fialová terakota",
  purple_wool: "Fialová vlna",
  purpur_block: "Blok purpuru",
  quartz_block: "Blok křemene",
  raw_gold_block: "Blok vytěženého zlata",
  raw_iron_block: "Blok vytěženého železa",
  red_carpet: "Červený koberec",
  red_concrete: "Červený beton",
  red_mushroom_block: "Muchomůrkový blok",
  red_nether_bricks: "Rudé netherové cihly",
  red_sand: "Rudý písek",
  red_sandstone: "Rudý pískovec",
  red_terracotta: "Červená terakota",
  red_wool: "Červená vlna",
  redstone_block: "Redstonový blok",
  sand: "Písek",
  sandstone: "Pískovec",
  sea_lantern: "Mořská lucerna",
  slime_block: "Blok slizu",
  smooth_stone: "Hladký kámen",
  snow_block: "Blok sněhu",
  soul_sand: "Písek duší",
  soul_soil: "Půda duší",
  spruce_leaves: "Smrkové jehličí",
  spruce_planks: "Smrková prkna",
  stone: "Kámen",
  stone_bricks: "Kamenné cihly",
  stripped_crimson_hyphae: "Oloupaná karmínová stélka",
  stripped_warped_hyphae: "Oloupaná přízračná stélka",
  terracotta: "Terakota",
  tuff: "Tuf",
  verdant_froglight: "Nazelenalý žabosvit",
  warped_hyphae: "Přízračná stélka",
  warped_nylium: "Přízračné podhoubí",
  warped_planks: "Přízračná prkna",
  warped_stem: "Přízračná třeň",
  warped_wart_block: "Blok přízračného bradavičníku",
  water: "Voda",
  white_carpet: "Bílý koberec",
  white_concrete: "Bílý beton",
  white_terracotta: "Bílá terakota",
  white_wool: "Bílá vlna",
  yellow_carpet: "Žlutý koberec",
  yellow_concrete: "Žlutý beton",
  yellow_terracotta: "Žlutá terakota",
  yellow_wool: "Žlutá vlna",
};

export function colorOfByte(byte) {
  return BY_BYTE.get(byte) ?? null;
}

export function isValidByte(byte) {
  return Number.isInteger(byte) && byte >= 0 && byte <= 255 && (byte < 4 || BY_BYTE.has(byte));
}

/** Bajt -> RGBA jako Uint32 (little-endian, rovnou do ImageData). Průhledné = 0. */
export const RGBA32 = (() => {
  const t = new Uint32Array(256);
  for (const c of COLORS) {
    const [r, g, b] = c.rgb;
    t[c.byte] = ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
  }
  return t;
})();

export function colorsForMode(mode) {
  const shades = (PALETTE_MODES[mode] ?? PALETTE_MODES.all).shades;
  return COLORS.filter((c) => shades.includes(c.shade));
}

/** Barva textu v Minecraftu (název předmětu) -> CSS, pro náhled popisku. */
export const TEXT_COLORS = {
  white: '#ffffff', yellow: '#ffff55', gold: '#ffaa00', red: '#ff5555', dark_red: '#aa0000',
  light_purple: '#ff55ff', dark_purple: '#aa00aa', blue: '#5555ff', dark_blue: '#0000aa',
  aqua: '#55ffff', dark_aqua: '#00aaaa', green: '#55ff55', dark_green: '#00aa00',
  gray: '#aaaaaa', dark_gray: '#555555', black: '#000000',
};

export const TEXT_COLOR_NAMES = {
  white: 'bílá', yellow: 'žlutá', gold: 'zlatá', red: 'červená', dark_red: 'tmavě červená',
  light_purple: 'růžová', dark_purple: 'fialová', blue: 'modrá', dark_blue: 'tmavě modrá',
  aqua: 'tyrkysová', dark_aqua: 'tmavě tyrkysová', green: 'zelená', dark_green: 'tmavě zelená',
  gray: 'šedá', dark_gray: 'tmavě šedá', black: 'černá',
};
