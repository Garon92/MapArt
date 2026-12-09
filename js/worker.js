// Doostření, úpravy barev a převod na barvy map ve vlastním vlákně, ať se stránka u velkých obrázků nesekne.
// Stejné funkce jako v náhledu, upravený obrázek se vrací zpátky (pro předlohu a porovnání).
import { quantize, sharpen, adjust } from './convert.js';

self.onmessage = (e) => {
  const { id, rgba, W, H, opts, filters } = e.data;
  sharpen(rgba, W, H, filters.sharpen);
  adjust(rgba, filters);
  const bytes = quantize(rgba, W, H, opts);
  self.postMessage({ id, bytes, rgba }, [bytes.buffer, rgba.buffer]);
};
