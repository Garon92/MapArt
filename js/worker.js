// Převod barev ve vlastním vlákně, ať se stránka u velkých obrázků nesekne. Stejná funkce jako v náhledu.
import { quantize } from './convert.js';

self.onmessage = (e) => {
  const { id, rgba, W, H, opts } = e.data;
  const bytes = quantize(rgba, W, H, opts);
  self.postMessage({ id, bytes }, [bytes.buffer]);
};
