/** Ukázka pro první vyzkoušení. Výřez 3 × 2 s chalupou a vodopádem vpravo na úvodním obrázku. */
export function sampleLandscape(S = 768, img = null) {
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const x = c.getContext('2d');
  if (img) {
    const h = img.naturalHeight, w = Math.round(h * 1.5);
    c.width = Math.round(S * 1.5);
    x.drawImage(img, img.naturalWidth - w, 0, w, h, 0, 0, c.width, S);
    return c;
  }
  // Bez obrázku nakreslíme vlastní čtvercovou krajinu se stejným náhodným semínkem.
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const k = S / 768;
  const sky = x.createLinearGradient(0, 0, 0, 470 * k);
  sky.addColorStop(0, '#2c64c8'); sky.addColorStop(0.5, '#7fb3ea'); sky.addColorStop(0.85, '#f3d3a4'); sky.addColorStop(1, '#f7c58e');
  x.fillStyle = sky; x.fillRect(0, 0, S, S);
  const sun = x.createRadialGradient(560 * k, 330 * k, 0, 560 * k, 330 * k, 260 * k);
  sun.addColorStop(0, 'rgba(255,252,228,1)'); sun.addColorStop(0.17, 'rgba(255,246,200,1)'); sun.addColorStop(0.2, 'rgba(255,232,170,0.7)');
  sun.addColorStop(0.5, 'rgba(255,214,150,0.25)'); sun.addColorStop(1, 'rgba(255,214,150,0)');
  x.fillStyle = sun; x.fillRect(0, 0, S, S);
  // mraky z průsvitných elips, ať mají měkké okraje
  const cloud = (cx, cy, w) => {
    for (let i = 0; i < 26; i++) {
      const dx = (rnd() - 0.5) * w, dy = (rnd() - 0.5) * w * 0.18, r = w * (0.12 + rnd() * 0.14);
      const g = x.createRadialGradient(cx + dx, cy + dy, 0, cx + dx, cy + dy, r);
      g.addColorStop(0, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.beginPath(); x.ellipse(cx + dx, cy + dy, r, r * 0.6, 0, 0, 7); x.fill();
    }
  };
  cloud(190 * k, 130 * k, 300 * k); cloud(600 * k, 95 * k, 230 * k); cloud(420 * k, 210 * k, 160 * k);
  // hory ve třech vrstvách: vzdálenější světlejší a modřejší
  const ridge = (base, amp, color, top, snow) => {
    const pts = [];
    let y = base;
    for (let px = -20 * k; px <= S + 20 * k; px += 12 * k) {
      y += (rnd() - 0.5) * amp * 0.5;
      y = Math.max(base - amp, Math.min(base + amp * 0.3, y));
      pts.push([px, y]);
    }
    const g = x.createLinearGradient(0, base - amp, 0, base + 120 * k);
    g.addColorStop(0, top); g.addColorStop(1, color);
    x.fillStyle = g;
    x.beginPath(); x.moveTo(-20 * k, S);
    for (const [px, py] of pts) x.lineTo(px, py);
    x.lineTo(S + 20 * k, S); x.fill();
    if (snow) {
      x.fillStyle = 'rgba(250,250,255,0.85)';
      for (let i = 1; i < pts.length - 1; i++) {
        const [px, py] = pts[i];
        if (py < base - amp * 0.55 && py <= pts[i - 1][1] && py <= pts[i + 1][1]) {
          x.beginPath(); x.moveTo(px - 22 * k, py + 16 * k); x.lineTo(px, py); x.lineTo(px + 22 * k, py + 16 * k); x.fill();
        }
      }
    }
  };
  ridge(380 * k, 110 * k, '#8d96c4', '#b5b9d8', true);
  ridge(440 * k, 80 * k, '#5f7298', '#7c86ad', false);
  ridge(500 * k, 50 * k, '#4f6b55', '#64806a', false);
  // louka
  const meadow = x.createLinearGradient(0, 500 * k, 0, S);
  meadow.addColorStop(0, '#79a845'); meadow.addColorStop(1, '#3d7a2c');
  x.fillStyle = meadow; x.beginPath(); x.moveTo(0, 520 * k);
  x.bezierCurveTo(250 * k, 490 * k, 520 * k, 540 * k, S, 505 * k); x.lineTo(S, S); x.lineTo(0, S); x.fill();
  // tráva: krátká stébla světlejší i tmavší zelené, vzadu menší
  for (let i = 0; i < 2600; i++) {
    const gy = 515 * k + rnd() ** 1.4 * (S - 515 * k), gx = rnd() * S, h = (3 + 9 * (gy - 500 * k) / (268 * k)) * k;
    const l = rnd();
    x.strokeStyle = l < 0.5 ? `rgba(40,90,30,${0.25 + l * 0.4})` : `rgba(170,210,90,${0.15 + (l - 0.5) * 0.4})`;
    x.lineWidth = 1.4 * k;
    x.beginPath(); x.moveTo(gx, gy); x.lineTo(gx + (rnd() - 0.5) * h * 0.6, gy - h); x.stroke();
  }
  // kytičky na louce
  for (let i = 0; i < 70; i++) {
    const gy = 560 * k + rnd() * (S - 560 * k), gx = rnd() * S;
    if (Math.hypot((gx - 470 * k) / 230, (gy - 655 * k) / 62) < k) continue; // ne do jezera
    x.fillStyle = ['#f4e04d', '#ffffff', '#e86a9a', '#f4e04d'][i % 4];
    x.beginPath(); x.arc(gx, gy, (1.5 + rnd() * 2.5) * k * (gy / S), 0, 7); x.fill();
  }
  // jezero s odrazem oblohy
  const lake = x.createLinearGradient(0, 610 * k, 0, 700 * k);
  lake.addColorStop(0, '#8fbfe8'); lake.addColorStop(1, '#3f78c4');
  x.fillStyle = lake; x.beginPath(); x.ellipse(470 * k, 655 * k, 210 * k, 48 * k, 0, 0, 7); x.fill();
  x.fillStyle = 'rgba(255,240,200,0.5)'; x.fillRect(500 * k, 640 * k, 70 * k, 4 * k); x.fillRect(520 * k, 656 * k, 40 * k, 3 * k);
  // smrky
  const tree = (tx, ty, h) => {
    x.fillStyle = '#5a3b22'; x.fillRect(tx - h * 0.04, ty - h * 0.12, h * 0.08, h * 0.14);
    const g = x.createLinearGradient(tx - h * 0.3, 0, tx + h * 0.3, 0);
    g.addColorStop(0, '#1f4a2a'); g.addColorStop(1, '#2f6b3a');
    x.fillStyle = g;
    for (let i = 0; i < 4; i++) {
      const w = h * (0.34 - i * 0.07), y0 = ty - h * 0.1 - i * h * 0.21;
      x.beginPath(); x.moveTo(tx - w, y0); x.lineTo(tx, y0 - h * 0.36); x.lineTo(tx + w, y0); x.fill();
    }
  };
  for (const [tx, ty, h] of [[70, 590, 190], [150, 560, 140], [225, 575, 120], [700, 560, 170], [640, 540, 110], [300, 548, 80], [740, 600, 120]]) tree(tx * k, ty * k, h * k);
  // jemné zrno jako u fotky
  const im = x.getImageData(0, 0, S, S), d = im.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rnd() - 0.5) * 14;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  x.putImageData(im, 0, 0);
  return c;
}
