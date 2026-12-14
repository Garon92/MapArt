// Druh obrázku mění vzorkování a rozptyl. Doladění barev funguje nezávisle na něm.
export const PRESETS = {
  photo: { label: 'Fotka', dither: 'floyd', pixelArt: false, hint: 'Jemné tečky doplní odstíny, které na mapě chybí.' },
  drawing: { label: 'Kresba', dither: 'smart', pixelArt: false, hint: 'Čisté plochy, tečky jen v plynulých přechodech.' },
  logo: { label: 'Logo', dither: 'clean', pixelArt: false, hint: 'Jednotné plochy bez teček pro loga a ikony.' },
  pixel: { label: 'Pixel art', dither: 'none', pixelArt: true, hint: 'Ostré hrany bez vyhlazení pro malé obrázky a skiny.' },
};
export const presetOf = (st) => Object.keys(PRESETS).find((k) =>
  PRESETS[k].dither === st.dither && PRESETS[k].pixelArt === st.pixelArt) ?? '';

export const TONES = {
  original: { brightness: 0, contrast: 0, saturation: 0, sharpen: 0 },
  vivid: { brightness: 2, contrast: 12, saturation: 32, sharpen: 15 },
  light: { brightness: 24, contrast: -8, saturation: 8, sharpen: 0 },
  mono: { brightness: 0, contrast: 12, saturation: -100, sharpen: 18 },
};
export const TUNING = {
  brightness: ['Jas', 'Přidej jas, když ve stínech zanikají detaily.'],
  contrast: ['Kontrast', 'Vyšší kontrast víc oddělí světlá a tmavá místa.'],
  saturation: ['Sytost', 'Přidej pro živější barvy. Úplně vlevo zmizí barva z předlohy.'],
  sharpen: ['Ostrost', 'Po zmenšení zvýrazní hrany. Pokud se objeví světlé lemy, uber.'],
  strength: ['Síla v %', 'Slabší rozptyl zklidní zrnitá místa, silnější zjemní barevné přechody.'],
};
export const DITHER_HELP = {
  smart: 'Pruhy na obloze zjemní tečky, jednobarevné plochy zůstanou čisté.',
  clean: 'Sjednotí podobné barvy. Hodí se pro znaky a loga bez stínování.',
  floyd: 'Smíchá sousední barvy do jemných odstínů. Hodí se na fotky.',
  jjn: 'Pozvolné přechody stínů, třeba u portrétů a oblohy.',
  stucki: 'Zachová víc jemných hran v trávě, vlasech a srsti.',
  burkes: 'Kompromis mezi hladkými stíny a výraznými detaily.',
  sierra: 'Lehká zrnitost pro drobné detaily a textury.',
  atkinson: 'Výrazná světla a stíny pro grafický vzhled plakátu.',
  bayer2: 'Drobná pravidelná šachovnice ve stylu starých her.',
  bayer: 'Pravidelný vzor pro retro stíny a přechody.',
  bayer8: 'Jemnější odstíny v pravidelném vzoru na velkých plochách.',
  none: 'Každý bod dostane nejbližší barvu. Bez vyhlazení barevných ploch.',
};

// Přenositelné mezi mapami. Styl nesmí měnit výřez, velikost, nápisy ani kresbu.
const STYLE_KEYS = [...Object.keys(TUNING), 'pixelArt', 'dither', 'mode', 'blockset', 'maxIds'];
export const styleOf = (st) => Object.fromEntries(STYLE_KEYS.map((key) => [key, st[key]]));
