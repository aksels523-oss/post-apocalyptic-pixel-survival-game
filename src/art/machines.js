// Machine & automation sprites (logistics, production, power) + their icons.
import { beltTile } from './machine_belts.js';

export function register(S) {
  for (const key of ['conveyor', 'conveyor_fast']) {
    for (let rot = 0; rot < 4; rot++) for (const sh of ['s', 'l', 'r']) for (let f = 0; f < 8; f++) {
      const p = beltTile(key, rot, sh, f);
      S.add(`s:${key}:${rot}:${sh}:${f}`, p, 0, 0);
    }
  }
}
