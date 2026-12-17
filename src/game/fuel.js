// Fuel from the player's bag into a campfire, the rover or a burner machine with one click.
// Wood goes first, then coal, planks and plant fibre. Fuel cells and crude oil are worth more
// elsewhere, so they go in only when the player puts them there by hand.
import { isFuel } from '../data/items.js';

export const FUEL_ORDER = ['wood', 'coal', 'plank', 'fiber'];

// The fuel the next click adds: more of what is already in there if the bag has some, else the
// first of FUEL_ORDER in the bag. null when the bag has none that fits.
export function nextFuel(bag, fuel) {
  const cur = fuel.slots.find(Boolean);
  for (const id of cur ? [cur.id, ...FUEL_ORDER] : FUEL_ORDER) {
    if (isFuel(id) && bag.count(id) > 0 && fuel.room(id) > 0) return id;
  }
  return null;
}

// What the next click would move: { id, n } with n at most `most`, or null.
export function fuelToAdd(bag, fuel, most = 5) {
  const id = nextFuel(bag, fuel);
  return id ? { id, n: Math.min(most, bag.count(id), fuel.room(id)) } : null;
}

// Moves up to `most` of the next fuel from bag to fuel. Returns { id, n } as moved, or null.
export function addFuel(bag, fuel, most = 5) {
  const f = fuelToAdd(bag, fuel, most);
  if (!f) return null;
  const moved = f.n - fuel.add(f.id, f.n);
  if (moved <= 0) return null;
  bag.remove(f.id, moved);
  return { id: f.id, n: moved };
}

// True when the bag holds any fuel the button would use (to tell "no fuel" from "slot full").
export const hasFuel = (bag, fuel) => [...new Set([...fuel.slots.filter(Boolean).map((s) => s.id), ...FUEL_ORDER])].some((id) => isFuel(id) && bag.count(id) > 0);
