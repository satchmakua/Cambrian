/**
 * A species in words: what its card says of it. The card on the World screen says them, and so does the
 * postcard that carries the card out of the game, so the two never tell a species differently.
 *
 * Plain functions over a species' profile (sim/evolution.ts): tested headlessly.
 */
import type { SpeciesProfile } from '../sim/evolution';
import { dayNumber } from '../sim/world';

/** What a diet is called. */
export const DIET: Record<string, string> = {
  herbivore: 'a grazer',
  omnivore: 'an omnivore',
  carnivore: 'a hunter',
  filter: 'a filter feeder',
  nectar: 'a nectar feeder',
};

/** Where a habitat is said to be. */
export const HOME: Record<string, string> = { land: 'on land', water: 'in the water', amphibious: 'in and out of the water' };

/**
 * How a species lives, in a phrase: "a grazer, living on land — meadow 62%, wood 30%".
 *
 * @param p - The species' profile.
 * @returns The phrase, with no capital and no full stop.
 */
export function lifeWords(p: Pick<SpeciesProfile, 'diet' | 'habitat' | 'flies' | 'where'>): string {
  const where = p.where.slice(0, 3).map((x) => `${x.biome} ${Math.round(x.share * 100)}%`);
  return `${DIET[p.diet] ?? p.diet}, ${p.flies ? 'flying, ' : ''}living ${HOME[p.habitat]}${where.length > 0 ? ` — ${where.join(', ')}` : ''}`;
}

/** A species' card as lines of words, for a card drawn where there is no page to lay it out. */
export interface CardWords {
  /** how it stands: "43 alive", "died out on day 12", "became rodent β on day 40" */
  status: string;
  /** true where its name has ended (it died out, or its whole line became another) */
  gone: boolean;
  /** its record: "212 born · founded day 3" */
  record: string;
  /** how its body has changed: "Since its founder: longer legs, a heavier body." (null: to the eye, it has not) */
  since: string | null;
  /** how it lives: "A grazer, living on land — meadow 62%, wood 30%." */
  life: string;
  /** what it came from: "Evolved from rodent α." (null: a founding stock) */
  from: string | null;
  /** what is written under its two portraits: its founder's (null where it has not changed), and its own */
  captions: [founder: string | null, now: string];
}

/**
 * A species' card in words, as the card on the World screen says them.
 *
 * @param p - The species' profile.
 * @returns The words.
 */
export function cardWords(p: SpeciesProfile): CardWords {
  const changed = p.differs.length > 0;
  const life = lifeWords(p);
  return {
    status: p.became ? `became ${p.became.name} on day ${dayNumber(p.extinctAt ?? p.founded)}` : p.extinctAt !== null ? `died out on day ${dayNumber(p.extinctAt)}` : `${p.alive} alive`,
    gone: p.became !== null || p.extinctAt !== null,
    record: `${p.born} born · founded day ${dayNumber(p.founded)}`,
    since: changed ? `Since its founder: ${p.differs.join(', ')}.` : null,
    life: `${life.charAt(0).toUpperCase()}${life.slice(1)}.`,
    from: p.parent ? `${p.parent.how === 'evolved' ? 'Evolved from' : p.parent.how === 'bred' ? 'Bred, in the breeder, from' : 'Branched off'} ${p.parent.name}.` : null,
    captions: [changed ? 'its founder' : null, changed ? 'now' : p.extinctAt !== null ? 'its last' : 'unchanged'],
  };
}
