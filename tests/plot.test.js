import test from 'node:test';
import assert from 'node:assert/strict';
import { nearestByte } from '../js/convert.js';
import { PLOT_LIMIT, plotDrawing } from '../js/plot.js';

function checkShape(command, rows) {
  const expected = Uint8Array.from(rows.join(''), (c) => c === '#' ? 34 : 0);
  assert.deepEqual(plotDrawing(command, rows[0].length, rows.length), expected, command);
}

test('kreslení přijme české příkazy, více bodů, hex barvy i komentáře', () => {
  const text = [
    '  // pozadí', '', 'OBDÉLNÍK 247 0 0 3 2',
    'bod 4 0 0 1 1 // krajní barvy', 'bod\t#FfFfFf 2 +0', 'bod #eEAA13 1 0',
  ].join('\r\n');
  assert.deepEqual(plotDrawing(text, 3, 2), new Uint8Array([4, nearestByte('all', 238, 170, 19), 34, 247, 4, 247]));
  assert.deepEqual(plotDrawing(' // jen poznámka', 1, 1), new Uint8Array(1));
});

test('souvislá čára a body se oříznou na obou okrajích bez přetečení na další řádek', () => {
  const rows = ['..#...', '.#.#.#', '#...#.', '......', '..#...'];
  for (const cmd of ['čára', 'cara', 'ČÁRA'.normalize('NFD')]) {
    checkShape(`${cmd} 34 -2 4 2 0 4 2 7 -1\nbod 34 2 4 -1 4 6 2 2 5`, rows);
  }
});

test('obdélník vyplní přesné rozměry a nic mimo plátno', () => {
  checkShape('obdelnik 34 -2 -1 4 3\nobdélník 34 3 2 4 2\nobdelnik 34 -8 0 1 3', ['##..', '##..', '...#']);
});

test('elipsa obsahuje krajní body, funguje na okraji i s nulovým poloměrem', () => {
  checkShape('elipsa 34 3 2 3 2', ['..###..', '.#####.', '#######', '.#####.', '..###..']);
  checkShape('elipsa 34 0 0 3 2', ['####.', '###..', '##...', '.....']);
  checkShape('elipsa 34 2 1 0 1\nelipsa 34 2 1 2 0\nelipsa 34 0 0 0 0', ['#.#..', '#####', '..#..']);
});

test('plocha má uzavřený obrys a vyplní i vydutý mnohoúhelník přes okraj', () => {
  checkShape('plocha 34 0 4 3 1 6 4', ['.......', '...#...', '..###..', '.#####.', '#######']);
  checkShape('plocha 34 -2 0 6 0 6 5 4 5 4 2 2 2 2 5 -2 5', ['#######', '#######', '#######', '###.###', '###.###']);
  checkShape('plocha 34 -5 -5 5 -5 5 5 -5 5', ['###', '###']);
});

test('chyby kresby uvádějí původní číslo řádku, neplatné barvy a nesmyslné rozměry odmítne', () => {
  for (const bad of [
    'bod 3 1 1', 'bod 248 0 0', 'bod #FFF 0 0', 'bod 34.0 0 0', 'bod 34 1e1 0', 'bod 34 0.1 0',
    'bod 34 2', 'bod 34 1 2 3', 'čára 34 0 0', 'obdélník 34 0 0 1 0', 'obdelnik 34 1 1 2 3 4',
    'elipsa 34 0 0 -2 1', 'plocha 34 0 0 2 2', 'čára 34 1 1 99999999999 0', 'alert(1)', 'constructor 34 0 0',
  ]) {
    assert.throws(() => plotDrawing('// poznámka\r\n\r\nbod 34 0 0\r\n' + bad, 1, 1), /Řádek 4/, bad);
  }
  for (const width of [0, -1, 2.5, 1025, NaN, Infinity]) {
    assert.throws(() => plotDrawing('', width, 1), /velikost plátna/);
  }
});

test('kresba omezuje počet znaků i skutečnou práci s body a průsečíky', () => {
  assert.throws(() => plotDrawing(' '.repeat(PLOT_LIMIT + 1), 1, 1), /znaků/);
  assert.throws(() => plotDrawing('obdelnik 34 0 0 1024 1024\n'.repeat(100), 1024, 1024), /příliš složitá/);
  const polygon = 'plocha 34 ' + '0 0 1 1024 '.repeat(4000);
  assert.throws(() => plotDrawing(polygon, 1, 1024), /příliš složitá/);
});
