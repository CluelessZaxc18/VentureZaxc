import rawSkillsJson from '../../config/skills.json';
import type { SkillsConfig } from './types';

// config/skills.json is the only source of truth. Nothing is persisted, so an old
// localStorage snapshot (e.g. a saved non-zero pierce) can never resurrect itself.
export const skillsConfig: SkillsConfig = JSON.parse(JSON.stringify(rawSkillsJson)) as SkillsConfig;
