import rawAreas from '../../config/areas.json';

/** One enemy line in an area: which config id and how many. */
export interface AreaEnemy {
  id: string;
  count: number;
}

export interface AreaDef {
  name?: string;
  enemies: AreaEnemy[];
}

interface AreasFile {
  areas?: AreaDef[];
}

const raw = rawAreas as unknown as AreasFile;

/** Areas map onto rooms in order: area 1 is the first background, and so on. */
export const areas: AreaDef[] = (raw.areas ?? []).map((a) => ({
  name: a.name,
  enemies: (a.enemies ?? []).filter((e) => typeof e.id === 'string' && e.id.length > 0),
}));

export function areaAt(index: number): AreaDef | null {
  return areas[index] ?? null;
}

export function areaCount(): number {
  return areas.length;
}
