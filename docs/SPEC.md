# LEVEL UPPER — техническое задание

3D-раннер для телефона (вертикальный экран) в духе Timeline Up: герой сам бежит вперёд, игрок ведёт пальцем
влево/вправо. Собирает сферы опыта, проходит ворота, берёт оружие, эволюционирует через эпохи, в конце босс.
Аудитория — дети 6+: ярко, мягкие формы, крупные кнопки, минимум текста, без крови (зомби лопаются в конфетти).
Весь арт, музыка и названия — свои, из Timeline Up ничего не копируем. Язык интерфейса — русский, название — LEVEL UPPER.

Технологии: чистые ES-модули, без сборки, three.js лежит в `vendor/`. Хостинг GitHub Pages в подпапке `/Game/`,
поэтому ВСЕ пути относительные. Никаких запросов к внешним сайтам (шрифты, CDN) — игра работает офлайн.
importmap в index.html: `three` -> `./vendor/three.module.min.js`, `three/addons/` -> `./vendor/addons/`.

## Роли и владение файлами
| Роль | Владеет | Не трогает |
|---|---|---|
| designer | `index.html` (разметка), `css/`, `js/art/`, `assets/`, `preview.html`, `docs/DESIGN.md` | `js/game/`, `tests/` |
| developer | `js/game/`, `sw.js`, `manifest.webmanifest` | файлы designer, `tests/` |
| tester | `tests/`, `docs/TEST_REPORT.md` | весь код игры |

## Геймплей
- Дорога шириной 9 (x от -4.5 до 4.5), герой бежит в сторону -Z, автоматически стреляет вперёд. Управление:
  перетаскивание пальцем/мышью (относительное), стрелки и A/D. Камера сзади-сверху.
- Герой: здоровье, уровень (опыт из сфер), оружие. Уровень повышает урон и макс. здоровье. Эпоха меняется
  по уровню: 1 — каменный век, 4 — рыцарь, 8 — современный герой, 12 — кибер-герой. Смена эпохи = яркий эффект + звук.
- Оружие (id, от слабого к сильному): `stone, spear, bow, crossbow, blunderbuss, minigun, rocket, laser, plasma`.
  Отличаются уроном, темпом, видом снаряда (разлёт у blunderbuss, взрыв у rocket, пробивание у laser).
  Подобранное слабее текущего оружие не заменяет его, а даёт немного опыта.
- Ворота парами (или одни): бонус — синие/зелёные (+опыт, +здоровье, +урон, +темп, x2 опыт);
  анти-бонус — красные (-опыт, -здоровье, -урон, -темп). Плюс сферы опыта, монеты, анти-сферы (фиолетовый череп).
- РАЗВИЛКА — главная механика. Дорога делится барьером на две полосы. Над каждой щит: иконка оружия + число зомби.
  Одна сторона: большая толпа и сильное оружие; другая: маленькая толпа и слабое оружие. Стороны чередуются случайно.
  Щиты видны заранее. Толпа ведёт себя честно: риск зависит от текущей силы, нет варианта, который всегда лучше.
  Зомби при контакте отнимает здоровье и лопается.
- Мини-босс в середине уровня (со 2-го уровня), босс на арене в конце. На арене герой не бежит, двигается вбок,
  уклоняется от атак с понятным предупреждением (красная зона на земле ≥0.9 с), стреляет автоматически. Полоска здоровья босса.
- 6 уровней: meadow, desert, snow, city, lava, space — у каждого свой босс и окружение. Длина забега 45–75 с + бой 15–30 с.
  Уровень 1 — обучающий (рука-подсказка «веди пальцем»), пройти легко. Дальше сложнее; плохие решения ведут к проигрышу.
- Победа: 1–3 звезды (по остатку здоровья), монеты, кнопка «ДАЛЬШЕ». Поражение: монеты сохраняются, «ЕЩЁ РАЗ».
  После 6-го уровня поздравление и возможность переиграть любой уровень.
- Мастерская за монеты (постоянная прокачка): урон, здоровье, темп, магнит. Проигрыш всегда приближает к победе.
- Сохранение в localStorage (`levelupper.save.v1`), устойчиво к битым данным.

## Контракт HTML (id обязательны; скрытие — класс `hidden`)
`#game` canvas на весь экран. Поверх `#ui`:
- `#screen-loading`
- `#screen-home`: логотип, `#home-coins`, `#btn-play`, `#home-level` («Уровень N»), `#btn-levels`, `#btn-shop`, `#btn-music`, `#btn-sound` (класс `off` = выключено)
- `#screen-levels`: `#levels-grid` (JS создаёт `button.level-card[data-level][data-theme]`, классы `locked`, `current`; внутри `.level-num`, `.level-name`, `.stars` с 3 `<i class="star [on]">`), `#btn-levels-back`
- `#screen-shop`: `#shop-coins`, `#shop-list` (JS создаёт `button.shop-item[data-upgrade=damage|health|rate|magnet]`: `<img>`, `.shop-name`, `.shop-lvl`, `.shop-price`; класс `disabled`/`maxed`), `#btn-shop-back`
- `#hud`: `#hud-progress > .fill` (ширина в %), `#hud-level`, `#hud-xp > .fill`, `#hud-hp > .fill`, `#hud-hp-text`, `#hud-weapon` (`<img>`), `#hud-weapon-name`, `#hud-coins`, `#btn-pause`; `#boss-bar` с `#boss-name`, `#boss-hp > .fill`
- `#toast` (JS ставит текст и перезапускает анимацию классом `show`; варианты `good`, `bad`, `epic`), `#tutorial` (рука), `#warning` («БОСС!»), `#flash` (вспышка экрана; классы `hurt`, `evolve`)
- `#screen-pause`: `#btn-resume`, `#btn-pause-retry`, `#btn-pause-home`, `#btn-pause-music`, `#btn-pause-sound`
- `#screen-win`: `#win-title`, `#win-stars` (3 `<i class="star">`, JS добавляет `on` по очереди), `#win-coins`, `#btn-next`, `#btn-win-home`
- `#screen-lose`: `#lose-tip`, `#lose-coins`, `#btn-retry`, `#btn-lose-shop`, `#btn-lose-home`

Скрипт: `<script type="module" src="./js/game/main.js">`; `<link rel="manifest" href="./manifest.webmanifest">`.

## Контракт арта (`js/art/index.js`, всё экспортируется отсюда)
Модели процедурные, из примитивов three.js. Модель смотрит в сторону +Z при rotation.y=0, стоит на y=0. Единица ≈ метр.
Геометрии/материалы кэшируются и ОБЩИЕ между экземплярами — developer их не dispose.
Анимация: `update(dt, state)`, без выделения памяти в кадре.
- `createHero()` → `{group, setEra(0..3), setWeapon(id), update(dt,{run:0..1, shoot:bool, lean:-1..1, dance:bool, dead:bool}), muzzle: Object3D}`; рост ≈1.8
- `createZombie(kind)` kind `'normal'|'fast'|'tank'` → `{group, update(dt,{walk:0..1}), hit()}`; не более 4 draw call каждый, до 45 на экране
- `createBoss(theme, mini=false)` → `{group, name, update(dt,{state:'idle'|'walk'|'windup'|'attack'|'dead'}), hit()}`; высота ≈5 (мини ≈3)
- `createWeapon(id)` → Object3D (длина ≈1); `createWeaponPickup(id)` → `{group, update(dt)}` (парит и светится на пьедестале)
- `createProjectile(id)` → Object3D малого размера, летит в сторону +Z модели (для пула)
- `createOrb('xp'|'bad'|'coin'|'heart')` → `{group, update(dt)}`
- `createGate({good:bool, label:string, icon:'xp'|'health'|'damage'|'rate', width})` → `{group, update(dt), pop()}`; `label` рисуется крупно на панели
- `createForkSign({weaponId, zombies:number, danger:bool, width})` → `{group}`: щит-арка с иконкой оружия и числом зомби
- `createBarrier(length)` → Object3D вдоль Z от 0 до -length
- `buildEnvironment(theme, length)` → `{group, update(dt, playerZ), sky, fog, lights:[]}`; дорога шириной 9 от z=+20 до z=-length-60, декор по бокам (инстансинг), круглая арена с центром z=-length-18 радиусом ≈12
- `createDangerZone(radius)` → `{group, set(t 0..1)}`
- `WEAPON_META[id]` = `{name, icon:'assets/icons/weapon-<id>.svg', color}`; `THEMES[theme]` = `{name, accent, bossName}`
- `createParticles(scene)` → `{burst(pos,{color,count,speed,size}), confetti(pos,count), update(dt)}` — один Points/InstancedMesh, пул
- `ICONS` = `{xp,health,damage,rate,magnet,coin,skull,...}` — пути к svg
Любые текстуры с иконками рисуются на canvas внутри арт-модуля синхронно (рисовать векторно кодом, не ждать загрузки svg).

Бюджет: ≤200 draw calls в кадре, 60 fps на среднем Android; MeshLambert/Toon/Standard без тяжёлых шейдеров; тень-кружок вместо shadow map.

## Контракт для тестов (`window.__game`, есть всегда)
- `state()` → `{screen, level, hp, maxHp, heroLevel, xp, weapon, x, z, progress, zombiesAlive, boss:{hp,maxHp}|null, coins, era, over:null|'win'|'lose'}`
- `start(level)`, `setPaused(bool)`, `manual(bool)` (отключает rAF-шаги), `step(dt)` (шаг логики без рендера), `setTargetX(x)`
- `upcoming()` → ближайшие объекты `[{type:'gate'|'fork'|'weapon'|'orb'|'zombie'|'danger', x, z, good, weaponId, zombies, radius}]`
- `resetSave()`, `save()` (копия), `giveCoins(n)`, `seed(n)` (детерминированный случай)
- `audio.log` → последние 50 имён сыгранных звуков (заполняется даже если звук выключен или AudioContext недоступен)
