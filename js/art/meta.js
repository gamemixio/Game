// Справочники оружия, тем и иконок. Пути относительные (GitHub Pages в подпапке).
import { t } from '../i18n/index.js';

const w = id => `assets/icons/weapon-${id}.svg`;

export const WEAPON_IDS = ['stone', 'spear', 'bow', 'crossbow', 'boomerang', 'shotgun', 'freezer', 'lightning', 'mortar', 'laser'];

// Названия берутся из переводов при каждом чтении — смена языка действует сразу.
const weapon = (id, color) => ({ get name() { return t('weapon.' + id); }, icon: w(id), color });
export const WEAPON_META = {
  stone: weapon('stone', '#a9b4c6'),
  spear: weapon('spear', '#d99a4e'),
  bow: weapon('bow', '#7ccf4a'),
  crossbow: weapon('crossbow', '#2fc7b0'),
  boomerang: weapon('boomerang', '#ffb02e'),
  shotgun: weapon('shotgun', '#ff5c3d'),
  freezer: weapon('freezer', '#a6e4ff'),
  lightning: weapon('lightning', '#9d5cff'),
  mortar: weapon('mortar', '#4a6fd8'),
  laser: weapon('laser', '#2fe6ff'),
};

const theme = (id, accent) => ({ get name() { return t('theme.' + id); }, accent, get bossName() { return t('boss.' + id); } });
export const THEMES = {
  meadow: theme('meadow', '#5fd13b'),
  desert: theme('desert', '#ffb52e'),
  snow: theme('snow', '#5cc8ff'),
  city: theme('city', '#8e7bff'),
  lava: theme('lava', '#ff6a2b'),
  space: theme('space', '#c25bff'),
};

const i = n => `assets/icons/${n}.svg`;
export const ICONS = {
  xp: i('xp'), health: i('health'), damage: i('damage'), rate: i('rate'), magnet: i('magnet'),
  coin: i('coin'), skull: i('skull'), star: i('star'), starOff: i('star-off'), play: i('play'),
  pause: i('pause'), home: i('home'), retry: i('retry'), shop: i('shop'), levels: i('levels'),
  music: i('music'), sound: i('sound'), back: i('back'), next: i('next'), lock: i('lock'),
  zombie: i('zombie'), crown: i('crown'), hand: i('hand'),
};
