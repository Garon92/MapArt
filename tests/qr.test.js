import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { qrEncode } from '../js/qr.js';

const rows = (q) => {
  const out = [];
  for (let y = 0; y < q.size; y++) out.push(Array.from(q.modules.subarray(y * q.size, (y + 1) * q.size)).join(''));
  return out.join('\n');
};
const hash = (q) => createHash('sha256').update(rows(q)).digest('hex').slice(0, 24);

test('QR kód bod po bodu jako nezávislá knihovna (python qrcode, bajtový režim, daná maska)', () => {
  // [text, oprava chyb, maska, verze, otisk matice z python qrcode]
  const cases = [
    ['https://example.com', 'M', 2, 2, '74d9360c7e51b43c69bef31f'],
    ['Ahoj světe ♥', 'H', 5, 3, 'd0608a3ea4aff3bda426c5f9'],
    ['https://discord.gg/AbCdEf12', 'Q', 7, 3, '261b3592150711216fbd7c35'],
    ['x'.repeat(140), 'L', 0, 7, '095fcd0a1fbb86ebbeb140c6'], // od verze 7 i informace o verzi
    ['Žluťoučký kůň '.repeat(8), 'M', 3, 9, 'ad030f90e0e1d2dd89a1833c'],
    ['w'.repeat(600), 'Q', 6, 23, 'c3697e4ed4005619abfdd173'], // délka na 16 bitů, víc bloků
  ];
  for (const [text, ecl, mask, version, want] of cases) {
    const q = qrEncode(text, { ecl, boost: false, mask });
    assert.equal(q.version, version, `${text.slice(0, 12)}: verze`);
    assert.equal(q.size, version * 4 + 17);
    assert.equal(hash(q), want, `${text.slice(0, 12)} ${ecl}/${mask}: matice`);
  }
});

test('QR kód: nejmenší verze, oprava chyb navíc, když se vejde, a co se nevejde', () => {
  const a = qrEncode('https://example.com');
  assert.equal(a.version, 2);
  assert.equal(a.ecl, 'Q', 've verzi 2 se vejde i oprava Q');
  assert.ok(a.mask >= 0 && a.mask < 8);
  assert.equal(qrEncode('').version, 1);
  assert.equal(qrEncode('x'.repeat(2331), { ecl: 'M' }).version, 40);
  assert.equal(qrEncode('x'.repeat(2332), { ecl: 'M' }), null, 'víc než verze 40 unese');
  // rohové vzory jsou vždy na místě
  const q = qrEncode('Mapa ♥');
  const at = (x, y) => q.modules[y * q.size + x];
  for (const [cx, cy] of [[3, 3], [q.size - 4, 3], [3, q.size - 4]]) {
    assert.equal(at(cx, cy), 1);
    assert.equal(at(cx + 2, cy), 0);
    assert.equal(at(cx + 3, cy), 1);
  }
  assert.equal(at(8, q.size - 8), 1, 'tmavý bod vedle levého dolního rohu');
});
