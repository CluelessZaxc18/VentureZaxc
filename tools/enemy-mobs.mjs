/**
 * `Enemy Character Assets/Enemy Mobs/` packs several enemy types into one folder,
 * so it is parsed here instead of by the base enemy mapping: the text before the
 * action word picks the type, the action word picks the clip.
 *
 * Names decide, never guess: an unrecognised mob or action word is reported as
 * unmapped rather than folded into another enemy.
 */

/** Folder name that gets this step instead of the base enemy mapping. */
export const MOB_FOLDER = 'Enemy Mobs';

/** Prefix (before the action word) -> manifest id + display name. */
export const MOB_TYPES = [
  { key: 'first enemy mob', id: 'voidclaw_stalker', name: 'Voidclaw Stalker' },
  { key: 'second enemy mob', id: 'voidshard_wraith', name: 'Voidshard Wraith' },
];

/**
 * Action words in match order (longest/most specific first). Crawling is the
 * mob's locomotion, so it becomes `run`; Levitating is the only locomotion the
 * wraith has, so it is its `run` too. Standing/Idle map by their own word when
 * such art appears.
 */
export const MOB_ACTIONS = [
  ['standing', 'idle'],
  ['attacking', 'attack'],
  ['crawling', 'run'],
  ['levitating', 'run'],
  ['running', 'run'],
  ['jumping', 'jump'],
  ['dying', 'die'],
  ['idle', 'idle'],
];

export function isMobFolder(dirName) {
  return dirName.trim().toLowerCase() === MOB_FOLDER.toLowerCase();
}

/**
 * `First Enemy Mob Attacking Frame 3` -> { type, action: 'attack', frame: 3 }.
 * Returns null when the type or the action word is not in the tables above.
 */
export function parseMobFrameName(stem) {
  const lower = stem.toLowerCase();
  const hit = MOB_ACTIONS.find(([word]) => new RegExp('\\b' + word + '\\b').test(lower));
  if (!hit) return null;
  const num = stem.match(/(\d+)(?!.*\d)/);
  if (!num) return null;
  const cut = lower.search(new RegExp('\\b' + hit[0] + '\\b'));
  const prefix = lower.slice(0, cut).replace(/[^a-z0-9]+/g, ' ').trim();
  const type = MOB_TYPES.find((t) => prefix === t.key || prefix.startsWith(t.key));
  if (!type) return null;
  return { type, action: hit[1], frame: parseInt(num[1], 10) };
}
