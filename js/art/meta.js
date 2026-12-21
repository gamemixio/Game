// Справочники оружия, тем и иконок. Пути относительные (GitHub Pages в подпапке).
const w = id => `assets/icons/weapon-${id}.svg`;

export const WEAPON_IDS = ['stone', 'spear', 'bow', 'crossbow', 'blunderbuss', 'minigun', 'rocket', 'laser', 'plasma'];

export const WEAPON_META = {
  stone:       { name: 'Камень',   icon: w('stone'),       color: '#a9b4c6' },
  spear:       { name: 'Копьё',    icon: w('spear'),       color: '#d99a4e' },
  bow:         { name: 'Лук',      icon: w('bow'),         color: '#7ccf4a' },
  crossbow:    { name: 'Арбалет',  icon: w('crossbow'),    color: '#2fc7b0' },
  blunderbuss: { name: 'Мушкет',   icon: w('blunderbuss'), color: '#ffb02e' },
  minigun:     { name: 'Пулемёт',  icon: w('minigun'),     color: '#5b8cff' },
  rocket:      { name: 'Ракетница', icon: w('rocket'),     color: '#ff5c5c' },
  laser:       { name: 'Лазер',    icon: w('laser'),       color: '#ff4fd8' },
  plasma:      { name: 'Плазма',   icon: w('plasma'),      color: '#39e6ff' },
};

export const THEMES = {
  meadow: { name: 'Лужайка',       accent: '#5fd13b', bossName: 'Пень-Великан' },
  desert: { name: 'Пустыня',       accent: '#ffb52e', bossName: 'Царь Скорпион' },
  snow:   { name: 'Снежные горы',  accent: '#5cc8ff', bossName: 'Ледяной Йети' },
  city:   { name: 'Город',         accent: '#8e7bff', bossName: 'Мега-Робот' },
  lava:   { name: 'Вулкан',        accent: '#ff6a2b', bossName: 'Лавовый Голем' },
  space:  { name: 'Космос',        accent: '#c25bff', bossName: 'Космо-Осьминог' },
};

const i = n => `assets/icons/${n}.svg`;
export const ICONS = {
  xp: i('xp'), health: i('health'), damage: i('damage'), rate: i('rate'), magnet: i('magnet'),
  coin: i('coin'), skull: i('skull'), star: i('star'), starOff: i('star-off'), play: i('play'),
  pause: i('pause'), home: i('home'), retry: i('retry'), shop: i('shop'), levels: i('levels'),
  music: i('music'), sound: i('sound'), back: i('back'), next: i('next'), lock: i('lock'),
  zombie: i('zombie'), crown: i('crown'), hand: i('hand'),
};
