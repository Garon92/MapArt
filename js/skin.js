// Postavička ze skinu Minecraftu: přední pohled na hlavu nebo celou postavu, bod po bodu jako ve hře.
// Čisté funkce bez DOMu (testy v Node). Stažení skinu je dole, to už potřebuje prohlížeč.

/**
 * Přední pohled ze skinu 64 × 64 (nový) nebo 64 × 32 (starý).
 * @param {{width: number, height: number, data: Uint8ClampedArray}} skin RGBA
 * @param {{part?: 'head'|'body', slim?: boolean}} opts slim = tenké ruce (model Alex)
 * @returns {{width: number, height: number, data: Uint8ClampedArray}}
 */
export function frontView(skin, { part = 'head', slim = false } = {}) {
  const legacy = skin.height < 64;
  const width = part === 'head' ? 8 : 16, height = part === 'head' ? 8 : 32;
  const data = new Uint8ClampedArray(width * height * 4);
  const hatOff = legacy && opaqueRegion(skin, 32, 0, 64, 16); // hra plný klobouk starých skinů ignoruje

  // u, v = místo ve skinu; x, y = místo v pohledu
  const copy = (u, v, w, h, x, y, { overlay = false, mirror = false } = {}) => {
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const su = u + (mirror ? w - 1 - i : i), sv = v + j;
        if (su >= skin.width || sv >= skin.height) continue;
        const s = (sv * skin.width + su) * 4, d = ((y + j) * width + x + i) * 4;
        if (!overlay) {
          // spodní vrstva je ve hře vždy neprůhledná
          data[d] = skin.data[s]; data[d + 1] = skin.data[s + 1]; data[d + 2] = skin.data[s + 2]; data[d + 3] = 255;
          continue;
        }
        const a = skin.data[s + 3] / 255;
        if (!a) continue;
        for (let k = 0; k < 3; k++) data[d + k] = Math.round(skin.data[s + k] * a + data[d + k] * (1 - a));
        data[d + 3] = 255;
      }
    }
  };

  if (part === 'head') {
    copy(8, 8, 8, 8, 0, 0);
    if (!hatOff) copy(40, 8, 8, 8, 0, 0, { overlay: true });
    return { width, height, data };
  }
  const aw = slim && !legacy ? 3 : 4;
  copy(8, 8, 8, 8, 4, 0);                 // hlava
  copy(20, 20, 8, 12, 4, 8);              // tělo
  copy(44, 20, aw, 12, 4 - aw, 8);        // pravá ruka (na obrázku vlevo)
  copy(4, 20, 4, 12, 4, 20);              // pravá noha
  if (legacy) {
    copy(44, 20, 4, 12, 12, 8, { mirror: true }); // starý skin má levou ruku a nohu jen zrcadlově
    copy(4, 20, 4, 12, 8, 20, { mirror: true });
  } else {
    copy(36, 52, aw, 12, 12, 8);          // levá ruka
    copy(20, 52, 4, 12, 8, 20);           // levá noha
    copy(20, 36, 8, 12, 4, 8, { overlay: true });        // bunda
    copy(44, 36, aw, 12, 4 - aw, 8, { overlay: true });  // rukávy
    copy(52, 52, aw, 12, 12, 8, { overlay: true });
    copy(4, 36, 4, 12, 4, 20, { overlay: true });        // kalhoty
    copy(4, 52, 4, 12, 8, 20, { overlay: true });
  }
  if (!hatOff) copy(40, 8, 8, 8, 4, 0, { overlay: true });
  return { width, height, data };
}

function opaqueRegion(skin, x0, y0, x1, y1) {
  for (let y = y0; y < Math.min(y1, skin.height); y++) {
    for (let x = x0; x < Math.min(x1, skin.width); x++) if (skin.data[(y * skin.width + x) * 4 + 3] < 128) return false;
  }
  return true;
}

/** Tenké ruce poznám podle prázdného místa za pravou rukou (jen u nových skinů). */
export function looksSlim(skin) {
  return skin.height >= 64 && skin.data[(20 * skin.width + 54) * 4 + 3] === 0;
}

// ---------- stažení ----------
const JAVA_NAME = /^[A-Za-z0-9_]{1,16}$/;

/**
 * Najde skin hráče. Java přes playerdb.co (oficiální textura i model), Bedrock přes GeyserMC.
 * @returns {Promise<{url: string, slim: boolean|null}>}
 */
export async function findSkin(name, bedrock) {
  const clean = name.trim().replace(/^\./, '');
  if (bedrock) {
    if (!clean) throw new Error('Napiš jméno hráče.');
    // server s Floodgate mění mezery ve jménu na podtržítka, Xbox je zná s mezerami
    const tries = clean.includes('_') ? [clean, clean.replaceAll('_', ' ')] : [clean];
    let xuid = null;
    for (const tag of tries) {
      const r = await fetch(`https://api.geysermc.org/v2/xbox/xuid/${encodeURIComponent(tag)}`);
      if (r.ok) { xuid = (await r.json())?.xuid; if (xuid) break; }
    }
    if (!xuid) throw new Error(`Hráče ${clean} z Bedrocku jsem nenašel. Jeho skin zná jen GeyserMC, a to až když se aspoň jednou připojí na server s Geyserem.`);
    const s = await fetch(`https://api.geysermc.org/v2/skin/${encodeURIComponent(xuid)}`);
    const skin = s.ok ? await s.json() : null;
    if (!skin?.texture_id) throw new Error(`Skin hráče ${clean} zatím GeyserMC nemá. Zkus to, až bude hráč chvíli na serveru.`);
    return { url: `https://textures.minecraft.net/texture/${skin.texture_id}`, slim: skin.is_steve === false };
  }
  if (!JAVA_NAME.test(clean)) throw new Error(clean ? 'Jméno v Javě má nejvýš 16 znaků: písmena bez háčků, číslice a podtržítko.' : 'Napiš jméno hráče.');
  let r;
  try {
    r = await fetch(`https://playerdb.co/api/player/minecraft/${encodeURIComponent(clean)}`);
  } catch {
    r = null;
  }
  if (r && r.status === 400) throw new Error(`Hráče ${clean} v Javě nenašel ani Mojang. Je jméno správně?`);
  if (r?.ok) {
    const p = (await r.json())?.data?.player;
    let url = p?.skin_texture ?? null, slim = null;
    try {
      const t = JSON.parse(atob(p.properties.find((x) => x.name === 'textures').value)).textures?.SKIN;
      if (t?.url) url = t.url;
      slim = t ? t.metadata?.model === 'slim' : null;
    } catch { /* bez podrobností o modelu */ }
    if (url) return { url: url.replace(/^http:/, 'https:'), slim };
  }
  // záloha, když playerdb.co nejede
  return { url: `https://mc-heads.net/skin/${encodeURIComponent(clean)}`, slim: null };
}
