-- Level Upper: сервер игры и админки для Supabase.
-- Вставить целиком в SQL Editor и нажать Run. Файл можно запускать повторно:
-- таблицы и данные остаются, функции и права обновляются.
--
-- Данные лежат в схеме game, она не открыта через API. Игре и админке доступны
-- только функции из схемы public, перечисленные в конце файла.

begin;

create schema if not exists game;

-- ---------------------------------------------------------------- таблицы

create table if not exists game.players (
  id          uuid primary key references auth.users (id) on delete cascade,
  code        text not null unique,
  nick        text not null,
  lang        text not null,
  app_version text not null default '',
  created_at  timestamptz not null default now(),
  last_seen   timestamptz not null default now(),
  coins       bigint not null default 0 check (coins >= 0),
  banned      boolean not null default false,
  unlocked    int not null default 1 check (unlocked between 1 and 9999),
  stars       int[] not null default '{0,0,0,0,0,0}',
  upgrades    jsonb not null default '{"damage":0,"health":0,"rate":0,"magnet":0}',
  run_seed    int not null check (run_seed > 0),
  suspicious  text,
  -- до какого момента реального времени уже «израсходованы» забеги
  played_until timestamptz not null default now()
);
create index if not exists players_created on game.players (created_at);
create index if not exists players_seen on game.players (last_seen);

create table if not exists game.coin_log (
  id         bigint generated always as identity primary key,
  player_id  uuid not null references game.players (id) on delete cascade,
  amount     bigint not null,
  balance    bigint not null,
  source     text not null check (source in ('run', 'shop', 'admin', 'gift', 'purchase', 'ad')),
  ref        text,
  created_at timestamptz not null default now()
);
create index if not exists coin_log_player on game.coin_log (player_id, id desc);

create table if not exists game.runs (
  player_id   uuid not null references game.players (id) on delete cascade,
  run_id      uuid not null,
  level       int not null,
  result      text,
  coins_added int,
  duration    real,
  started_at  timestamptz,
  finished_at timestamptz,
  primary key (player_id, run_id)
);

-- Пределы одного забега; действует строка с наибольшим level_from <= уровня. Это только
-- настройки (пересчитываются из раскладок игры), поэтому таблица каждый раз создаётся заново.
--  win_sec*        - победа не быстрее: обычный уровень / с мини-боссом / с боссом (уровни 7+)
--  reach_seconds   - самое быстрое прохождение всей дороги без боёв
--  rate*           - монет в секунду, больше которых забеги подряд не приносят
--  curve[t]        - сколько монет можно собрать в самом забеге за t секунд
drop table if exists game.limits;
create table game.limits (
  level_from    int primary key,
  win_sec       int not null,
  win_sec_mini  int not null,
  win_sec_boss  int not null,
  reach_seconds numeric not null,
  rate          numeric not null,
  rate_mini     numeric not null,
  rate_boss     numeric not null,
  curve         int[] not null
);
insert into game.limits values
  (1, 70, 70, 70, 61.8, 3.0, 3.0, 3.0,
   '{0,10,16,23,23,23,23,26,33,33,33,33,33,36,43,43,43,46,46,46,49,49,49,49,53,56,56,56,56,59,63,63,63,63,63,63,63,66,72,79,79,82,82,82,82,82,82,82,82,92,92,92,92,96,102,102,106,112}'),
  (2, 85, 85, 85, 69.1, 2.8, 2.8, 2.8,
   '{0,10,16,23,23,23,23,23,26,26,26,26,26,26,26,30,30,33,33,33,33,36,39,39,39,39,43,46,46,46,46,64,64,67,74,80,80,80,80,83,83,83,87,90,97,97,97,97,97,97,100,100,100,100,100,100,100,110,110,110,110,117,120}'),
  (3, 85, 85, 85, 67, 3.0, 3.0, 3.0,
   '{0,10,16,23,23,23,23,23,26,26,26,26,26,26,30,30,33,33,33,33,36,39,39,39,39,43,46,46,46,46,46,46,46,46,46,46,67,67,70,77,77,77,80,83,83,83,83,83,83,83,83,93,93,93,93,93,97,97,97,97,100,107,113}'),
  (4, 98, 98, 98, 82.1, 3.0, 3.0, 3.0,
   '{0,10,16,23,23,23,23,23,26,26,26,26,26,26,26,30,30,33,33,33,33,36,39,39,39,39,43,46,46,46,46,46,46,46,70,70,70,70,70,74,74,74,77,77,77,77,77,77,77,77,87,87,90,90,93,93,93,93,93,93,93,93,93,97,97,97,97,97,97,103,107,110,110,110,110,110,113,120}'),
  (5, 103, 103, 103, 88.4, 3.4, 3.4, 3.4,
   '{0,10,16,23,23,23,23,23,26,26,26,26,26,26,26,30,30,33,33,33,33,36,39,39,39,39,43,43,43,46,49,49,49,49,49,49,49,49,49,77,77,77,83,87,87,90,90,90,93,93,93,93,93,93,93,93,103,103,103,103,107,107,110,110,110,110,110,110,110,113,113,113,113,113,113,123,123,126,126,126,126,126,130,136,143}'),
  (6, 104, 104, 104, 88.6, 3.4, 3.4, 3.4,
   '{0,10,16,23,23,23,23,23,26,26,26,26,26,26,26,30,30,33,33,33,33,36,39,39,39,39,43,43,43,46,49,49,49,49,49,49,49,80,80,80,80,80,83,83,83,83,83,83,83,83,93,93,97,97,100,100,100,100,100,100,100,100,100,103,103,103,103,103,103,110,113,113,113,113,117,117,120,120,120,120,123,123,123,130,133}'),
  (7, 59, 68, 78, 59.2, 7.5, 6.0, 5.5,
   '{0,13,26,39,39,39,39,46,59,59,72,92,92,99,99,106,112,112,125,132,145,145,145,145,152,158,158,158,165,171,185,185,185,185,191,198,198,198,205,211,211,211,218,224,231,231,231,231,238,244,244,251,251,251,251,251,251,257}'),
  (11, 59, 68, 78, 60.7, 7.5, 6.0, 5.5,
   '{0,14,30,45,45,45,45,53,68,68,83,107,107,114,114,122,130,130,137,145,160,176,176,176,176,184,199,199,199,199,207,214,214,214,214,222,243,243,243,266,281,281,281,281,289,289,289,289,289,297,312,312,328,335,351,351,351,351,351,351,351,351,353,366,374,374,374,382,397,397,397,397,397,397,399,399,405,405,405,405,405,405,412,412,412,420}');

create table if not exists game.admins (
  user_id  uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);

-- без внешнего ключа на игрока и без ника: после удаления игрока в журнале остаётся только ID
create table if not exists game.admin_log (
  id          bigint generated always as identity primary key,
  admin_id    uuid not null,
  action      text not null,
  player_id   uuid,
  player_code text,
  amount      bigint,
  item_id     text,
  gift_id     bigint,
  created_at  timestamptz not null default now()
);

-- каталог предметов (задел под скины), пока пустой
create table if not exists game.items (
  id         text primary key,
  kind       text not null default 'skin',
  title      jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table if not exists game.inventory (
  player_id   uuid not null references game.players (id) on delete cascade,
  item_id     text not null references game.items (id),
  source      text not null,
  acquired_at timestamptz not null default now(),
  primary key (player_id, item_id)
);

-- player_id null - подарок всем, кто зарегистрирован на момент отправки
create table if not exists game.gifts (
  id         bigint generated always as identity primary key,
  player_id  uuid references game.players (id) on delete cascade,
  coins      bigint not null default 0 check (coins >= 0),
  message    text not null default '',
  item_id    text references game.items (id),
  created_by uuid not null,
  created_at timestamptz not null default now()
);
create index if not exists gifts_player on game.gifts (player_id);

-- строка есть = подарок уже начислен этому игроку
create table if not exists game.gift_claims (
  gift_id    bigint not null references game.gifts (id) on delete cascade,
  player_id  uuid not null references game.players (id) on delete cascade,
  claimed_at timestamptz not null default now(),
  read_at    timestamptz,
  primary key (gift_id, player_id)
);
create index if not exists gift_claims_player on game.gift_claims (player_id);

alter table game.players     enable row level security;
alter table game.coin_log    enable row level security;
alter table game.runs        enable row level security;
alter table game.limits      enable row level security;
alter table game.admins      enable row level security;
alter table game.admin_log   enable row level security;
alter table game.items       enable row level security;
alter table game.inventory   enable row level security;
alter table game.gifts       enable row level security;
alter table game.gift_claims enable row level security;

-- ---------------------------------------------------------------- служебное

-- цены мастерской, как в js/game/config.js (SHOP)
create or replace function game.prices() returns jsonb language sql immutable set search_path = '' as $$
  select '{"damage":[50,80,120,170,230,300,380,470,570,700],
           "health":[40,70,100,140,190,250,320,400,500,620],
           "rate":[60,100,150,210,280,360,450,560],
           "magnet":[40,80,130,190,260]}'::jsonb
$$;

create or replace function game.fail(code text) returns void language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = 'P0001', message = code;
end $$;

create or replace function game.uid() returns uuid language plpgsql stable set search_path = '' as $$
declare u uuid := auth.uid();
begin
  if u is null then perform game.fail('AUTH_REQUIRED'); end if;
  return u;
end $$;

-- число из JSON или null, если там не число
create or replace function game.num(v jsonb) returns numeric language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) = 'number' then (v #>> '{}')::numeric end
$$;
create or replace function game.clamp(v numeric, lo numeric, hi numeric, dflt numeric)
returns numeric language sql immutable set search_path = '' as $$
  select case when v is null then dflt else least(hi, greatest(lo, floor(v))) end
$$;

create or replace function game.check_lang(p text) returns text language plpgsql set search_path = '' as $$
begin
  if p is null or p not in ('ru','uk','en','de','es','fr','it','pt','pl','tr') then
    perform game.fail('LANG_INVALID');
  end if;
  return p;
end $$;

create or replace function game.check_version(p text) returns text language plpgsql set search_path = '' as $$
begin
  if coalesce(length(p), 0) > 32 then perform game.fail('INPUT_TOO_LARGE'); end if;
  return coalesce(p, '');
end $$;

-- Ник. Точные «1-20 символов, как видит человек» проверяет игра. Здесь: не больше 300 кодовых
-- точек; эмодзи из нескольких частей считается одним знаком; латиница, кириллица, греческий,
-- цифры и эмодзи - до 20 знаков, остальные письменности (там знак бывает из нескольких) - до 40.
create or replace function game.check_nick(p text) returns text language plpgsql set search_path = '' as $$
declare n text; visible text;
begin
  if p is null or length(p) > 300 or octet_length(p) > 1200 then perform game.fail('NICK_INVALID'); end if;
  n := regexp_replace(p, '^[\s\u00A0\u3000]+|[\s\u00A0\u3000]+$', '', 'g');
  if n ~ '[\u0001-\u001F\u007F-\u009F\u2028\u2029]' then perform game.fail('NICK_INVALID'); end if;
  -- пробелы, невидимые знаки и диакритики без буквы: ник только из них не годится
  if regexp_replace(n, '[\s\u00A0\u00AD\u034F\u061C\u115F\u1160\u1680\u17B4\u17B5\u180B-\u180F\u2000-\u200F\u202A-\u202F\u205F-\u206F\u2800\u3000\u3164\uFE00-\uFE0F\uFEFF\uFFA0\uFFF0-\uFFFB\U0001D173-\U0001D17A\U000E0000-\U000E0FFF\u0300-\u036F\u0483-\u0489\u0591-\u05C7\u064B-\u065F\u1AB0-\u1AFF\u1DC0-\u1DFF\u20D0-\u20FF\uFE20-\uFE2F\u0900-\u0903\u093A-\u093C\u093E-\u094F\u0951-\u0957\u0962\u0963\u0981-\u0983\u09BC\u09BE-\u09CD\u09D7\u0A01-\u0A03\u0A3C-\u0A4D\u0A81-\u0A83\u0ABC\u0ABE-\u0ACD\u0B01-\u0B03\u0B3C\u0B3E-\u0B57\u0B82\u0BBE-\u0BCD\u0BD7\u0C00-\u0C04\u0C3E-\u0C56\u0C81-\u0C83\u0CBC\u0CBE-\u0CD6\u0D00-\u0D03\u0D3E-\u0D4D\u0D57\u0E31\u0E34-\u0E3A\u0E47-\u0E4E\u0EB1\u0EB4-\u0EBC\u0EC8-\u0ECE]', '', 'g') = '' then
    perform game.fail('NICK_INVALID');
  end if;
  visible := regexp_replace(n, '\u200D.', '', 'g');
  visible := regexp_replace(visible, '[\u0300-\u036F\u0591-\u05C7\u064B-\u065F\u0900-\u0903\u093A-\u094F\u0E31\u0E34-\u0E3A\u0E47-\u0E4E\u1AB0-\u1AFF\u1DC0-\u1DFF\u20D0-\u20FF\uFE00-\uFE0F\uFE20-\uFE2F\U0001F3FB-\U0001F3FF\U000E0020-\U000E007F]', '', 'g');
  visible := regexp_replace(visible, '[\U0001F1E6-\U0001F1FF]{2}', 'F', 'g');
  if length(visible) > (case when visible ~ '^[\u0020-\u052F\u1E00-\u2BFF\U0001F000-\U0001FAFF]*$' then 20 else 40 end) then
    perform game.fail('NICK_INVALID');
  end if;
  return n;
end $$;

-- короткий ID без похожих знаков (нет 0 O 1 I L)
create or replace function game.new_code() returns text language sql volatile set search_path = '' as $$
  select string_agg(substr('23456789ABCDEFGHJKMNPQRSTUVWXYZ', 1 + floor(random() * 31)::int, 1), '')
  from generate_series(1, 6)
$$;

-- игрок с блокировкой строки: все изменения одного игрока идут по очереди
create or replace function game.lock_player(p_id uuid) returns game.players language plpgsql set search_path = '' as $$
declare p game.players;
begin
  select * into p from game.players where id = p_id for update;
  if not found then perform game.fail('NOT_REGISTERED'); end if;
  return p;
end $$;

create or replace function game.active_player() returns game.players language plpgsql set search_path = '' as $$
declare p game.players := game.lock_player(game.uid());
begin
  if p.banned then perform game.fail('BANNED'); end if;
  return p;
end $$;

create or replace function game.add_coins(p_id uuid, p_amount bigint, p_source text, p_ref text)
returns bigint language plpgsql set search_path = '' as $$
declare old bigint; new bigint;
begin
  select coins into old from game.players where id = p_id for update;
  new := least(1000000000000, greatest(0, old + p_amount));
  if new <> old then
    update game.players set coins = new where id = p_id;
    insert into game.coin_log (player_id, amount, balance, source, ref) values (p_id, new - old, new, p_source, p_ref);
  end if;
  return new - old;
end $$;

-- начислить ещё не полученные подарки; повторный вызов ничего не добавляет
create or replace function game.claim_gifts(p_id uuid) returns void language plpgsql set search_path = '' as $$
declare p game.players := game.lock_player(p_id); g game.gifts;
begin
  if p.banned then return; end if;
  for g in
    select * from game.gifts x
    where (x.player_id = p_id or (x.player_id is null and x.created_at > p.created_at))
      and not exists (select 1 from game.gift_claims c where c.gift_id = x.id and c.player_id = p_id)
    order by x.id
  loop
    insert into game.gift_claims (gift_id, player_id) values (g.id, p_id) on conflict do nothing;
    if found then
      if g.coins > 0 then perform game.add_coins(p_id, g.coins, 'gift', g.id::text); end if;
      if g.item_id is not null then
        insert into game.inventory (player_id, item_id, source) values (p_id, g.item_id, 'gift') on conflict do nothing;
      end if;
    end if;
  end loop;
end $$;

-- Очистка старой истории одного игрока (без расписания: при входе и сдаче забегов).
-- Вызывать только с заблокированной строкой игрока. Остаются забеги за 30 дней, но не больше
-- 1000; более старые записи журнала о забегах складываются в одну, сумма журнала не меняется.
-- Записи admin, gift, shop не трогаются.
create or replace function game.cleanup(p_id uuid) returns void language plpgsql set search_path = '' as $$
declare edge bigint; keep bigint; total bigint;
begin
  delete from game.runs where player_id = p_id and coalesce(finished_at, started_at) < now() - interval '30 days';
  delete from game.runs where player_id = p_id and run_id in (
    select run_id from game.runs where player_id = p_id and finished_at is not null
    order by finished_at desc offset 1000);

  -- самая новая из записей, которые пора сложить: старше 30 дней или дальше тысячной
  select greatest(
    (select max(id) from game.coin_log where player_id = p_id and source = 'run' and created_at < now() - interval '30 days'),
    (select id from game.coin_log where player_id = p_id and source = 'run' order by id desc offset 1000 limit 1))
  into edge;
  if edge is null then return; end if;
  select max(id), sum(amount) into keep, total from game.coin_log
    where player_id = p_id and source = 'run' and id <= edge;
  if (select count(*) from game.coin_log where player_id = p_id and source = 'run' and id <= edge) > 1 then
    delete from game.coin_log where player_id = p_id and source = 'run' and id < keep;
    update game.coin_log set amount = total, ref = 'summary' where id = keep;
  end if;
end $$;

-- всё, что игре нужно знать об игроке
create or replace function game.state(p_id uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'code', p.code, 'nick', p.nick, 'lang', p.lang, 'coins', p.coins,
    'unlocked', p.unlocked, 'stars', to_jsonb(p.stars), 'upgrades', p.upgrades,
    'run_seed', p.run_seed, 'banned', p.banned,
    'inventory', coalesce((select jsonb_agg(i.item_id order by i.item_id) from game.inventory i where i.player_id = p.id), '[]'),
    'gifts', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'coins', g.coins, 'message', g.message,
        'item_id', g.item_id, 'created_at', g.created_at) order by g.id)
      from game.gift_claims c join game.gifts g on g.id = c.gift_id
      where c.player_id = p.id and c.read_at is null), '[]'))
  from game.players p where p.id = p_id
$$;

-- ---------------------------------------------------------------- функции игрока

-- Регистрация: все начинают с нуля. Повторный вызов ничего не меняет.
drop function if exists public.register_player(text, text, text, jsonb);
create or replace function public.register_player(p_nick text, p_lang text, p_version text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := game.uid(); n text;
begin
  if exists (select 1 from game.players where id = u) then return game.state(u); end if;
  if not exists (select 1 from auth.users where id = u) then perform game.fail('AUTH_REQUIRED'); end if;
  n := game.check_nick(p_nick);
  perform game.check_lang(p_lang);
  perform game.check_version(p_version);

  loop
    insert into game.players (id, code, nick, lang, app_version, run_seed)
    values (u, game.new_code(), n, p_lang, coalesce(p_version, ''), (1 + floor(random() * 2147483646))::int)
    on conflict do nothing;
    -- не вставилось: занят либо короткий ID (пробуем другой), либо игрок уже создан параллельным вызовом
    exit when exists (select 1 from game.players where id = u);
  end loop;
  return game.state(u);
end $$;

-- Вход и синхронизация.
create or replace function public.sync_player(p_lang text, p_version text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := game.uid();
begin
  perform game.lock_player(u);
  update game.players set last_seen = now(), lang = game.check_lang(p_lang), app_version = game.check_version(p_version)
    where id = u;
  perform game.claim_gifts(u);
  perform game.cleanup(u);
  return game.state(u);
end $$;

-- Начало забега (когда есть сеть). Забеги без этого вызова тоже принимаются, а опоздавший
-- вызов ничему не мешает: время ограничивает общий запас в submit_runs.
create or replace function public.start_run(p_run_id uuid, p_level int)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare p game.players := game.active_player();
begin
  if p_run_id is null or p_level is null or p_level < 1 then perform game.fail('BAD_INPUT'); end if;
  if p_level > p.unlocked then perform game.fail('LEVEL_LOCKED'); end if;
  insert into game.runs (player_id, run_id, level, started_at) values (p.id, p_run_id, p_level, now())
    on conflict do nothing;
  -- брошенные забеги не копятся
  delete from game.runs where player_id = p.id and finished_at is null and run_id not in (
    select run_id from game.runs where player_id = p.id and finished_at is null order by started_at desc limit 20);
  return jsonb_build_object('ok', true);
end $$;

-- Сдача забегов пачкой (по порядку прохождения). Элемент:
-- {"id": uuid, "level": 3, "result": "win"|"lose"|"quit", "coins": собрано в забеге без награды,
--  "progress": 0..1, "duration": секунды игры без паузы, "stars": 1..3}
-- Награду за победу или проигрыш считает сервер.
create or replace function public.submit_runs(p_runs jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p game.players := game.active_player();
  r jsonb; out jsonb := '[]'; v_id uuid; v_level numeric; v_coins numeric; v_time numeric; v_result text;
  v_stars int; v_add bigint; why text; lim game.limits; known game.runs; spent timestamptz; cost interval;
  most int; win_min int; rate numeric; reached numeric; secs numeric; kind int;
  out_of_time boolean := false;
begin
  if p_runs is null or jsonb_typeof(p_runs) <> 'array' then perform game.fail('BAD_INPUT'); end if;
  if jsonb_array_length(p_runs) > 100 or octet_length(p_runs::text) > 65536 then perform game.fail('INPUT_TOO_LARGE'); end if;

  for r in select t.value from jsonb_array_elements(p_runs) with ordinality t order by t.ordinality loop
    why := null; v_add := 0; v_id := null;
    if (r ->> 'id') ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
      v_id := (r ->> 'id')::uuid;
    end if;
    v_level := game.num(r -> 'level'); v_coins := game.num(r -> 'coins'); v_time := game.num(r -> 'duration');
    v_result := r ->> 'result';

    if v_id is null or v_level is null or v_coins is null or v_time is null
       or v_result is null or v_result not in ('win', 'lose', 'quit')
       or v_level <> floor(v_level) or v_level < 1 or v_level > 9999
       or v_coins <> floor(v_coins) or v_coins < 0 or v_time < 0 or v_time > 3600 then
      why := 'BAD_RUN';
    else
      select * into known from game.runs where player_id = p.id and run_id = v_id;
      if known.finished_at is not null then
        out := out || jsonb_build_object('id', r ->> 'id', 'status', 'duplicate', 'coins_added', known.coins_added);
        continue;
      end if;
      select * into p from game.players where id = p.id;
      select * into lim from game.limits where level_from <= v_level order by level_from desc limit 1;
      -- 2 - с боссом, 1 - с мини-боссом, 0 - без боёв (на уровнях 1-6 значения одинаковые)
      kind := case when v_level % 5 = 0 then 2 when v_level % 5 = 2 then 1 else 0 end;
      win_min := case kind when 2 then lim.win_sec_boss when 1 then lim.win_sec_mini else lim.win_sec end;
      rate := case kind when 2 then lim.rate_boss when 1 then lim.rate_mini else lim.rate end;
      most := case when v_time <= 0 then 0
                   else lim.curve[least(cardinality(lim.curve), ceil(v_time)::int)] end;
      spent := greatest(p.played_until, now() - interval '12 hours');
      if out_of_time then why := 'TIME_LIMIT';
      elsif v_level > p.unlocked then why := 'LEVEL_LOCKED';
      elsif known.run_id is not null and known.level <> v_level then why := 'BAD_RUN';
      elsif v_result = 'win' and v_time < win_min then why := 'TOO_FAST';
      elsif v_coins > most then why := 'TOO_MANY_COINS';
      end if;
    end if;

    if why is null then
      -- награда; проигрыш раньше 8-й секунды в игре невозможен, дальше дороги не уйти за это время
      reached := least(1, v_time / lim.reach_seconds, greatest(0, coalesce(game.num(r -> 'progress'), 0)));
      v_add := v_coins + case
        when v_result = 'win' then 40 + least(v_level, 10) * 20
        when v_result = 'lose' and v_time >= 8 then round(10 + least(v_level, 10) * 8 * reached)
        else 0 end;
      -- цена забега в реальном времени: сама игра с паузой до следующего, но не дешевле,
      -- чем позволяет темп монет. Забег без награды стоит только своей длительности.
      secs := case when v_add > 0 then greatest(v_time + 2, 8, v_add / rate) else v_time end;
      cost := make_interval(secs => secs::double precision);
      if spent + cost > now() + interval '2 minutes' then why := 'TIME_LIMIT'; end if;
    end if;

    if why is not null then
      if why in ('TOO_FAST', 'TOO_MANY_COINS') then
        update game.players set suspicious = coalesce(suspicious, why) where id = p.id;
      end if;
      -- TIME_LIMIT не окончательный отказ: тот же забег можно прислать позже. Всё, что идёт
      -- в пачке после него, тоже откладывается, иначе следующая победа пропала бы как «уровень закрыт»
      out_of_time := out_of_time or why = 'TIME_LIMIT';
      out := out || jsonb_build_object('id', r ->> 'id', 'status', 'rejected', 'reason', why, 'retry', why = 'TIME_LIMIT');
      continue;
    end if;

    v_stars := game.clamp(game.num(r -> 'stars'), 1, 3, 1);
    update game.players set
      played_until = spent + cost,
      unlocked = case when v_result = 'win' then greatest(unlocked, least(9999, v_level + 1))::int else unlocked end
      where id = p.id;
    if v_result = 'win' and v_level <= 6 then
      update game.players set stars[v_level::int] = greatest(stars[v_level::int], v_stars) where id = p.id;
    end if;
    perform game.add_coins(p.id, v_add, 'run', v_id::text);
    if v_add > 0 then
      insert into game.runs (player_id, run_id, level, result, coins_added, duration, finished_at)
        values (p.id, v_id, v_level, v_result, v_add, v_time, now())
        on conflict (player_id, run_id) do update
          set result = excluded.result, coins_added = excluded.coins_added, duration = excluded.duration, finished_at = now();
    else
      -- забег без награды ничего не меняет при повторе: строку не храним (иначе ими можно забить базу)
      delete from game.runs where player_id = p.id and run_id = v_id;
    end if;
    -- много наградных забегов короче 10 с за час - помечаем
    if v_time < 10 and v_add > 0 and (select count(*) from game.runs where player_id = p.id and duration < 10
        and coins_added > 0 and finished_at > now() - interval '1 hour') > 20 then
      update game.players set suspicious = coalesce(suspicious, 'SHORT_RUNS') where id = p.id;
    end if;
    out := out || jsonb_build_object('id', r ->> 'id', 'status', 'ok', 'coins_added', v_add);
  end loop;
  perform game.cleanup(p.id);
  return jsonb_build_object('results', out, 'player', game.state(p.id));
end $$;

-- Покупка прокачки. p_level - уровень прокачки, который видит игрок сейчас:
-- повтор того же запроса второй раз не спишет монеты.
create or replace function public.buy_upgrade(p_kind text, p_level int)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare p game.players := game.active_player(); list jsonb; cur int; price bigint;
begin
  list := game.prices() -> p_kind;
  if list is null or p_level is null then perform game.fail('BAD_INPUT'); end if;
  cur := coalesce((p.upgrades ->> p_kind)::int, 0);
  if cur <> p_level then perform game.fail('STALE'); end if;
  if cur >= jsonb_array_length(list) then perform game.fail('MAXED'); end if;
  price := (list ->> cur)::bigint;
  if p.coins < price then perform game.fail('NOT_ENOUGH_COINS'); end if;
  perform game.add_coins(p.id, -price, 'shop', p_kind || ':' || (cur + 1));
  update game.players set upgrades = jsonb_set(upgrades, array[p_kind], to_jsonb(cur + 1)) where id = p.id;
  return game.state(p.id);
end $$;

create or replace function public.read_gift(p_gift bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare p game.players := game.active_player();
begin
  update game.gift_claims set read_at = coalesce(read_at, now()) where gift_id = p_gift and player_id = p.id;
  if not found then perform game.fail('NOT_FOUND'); end if;
  return jsonb_build_object('ok', true);
end $$;

-- Удалить свой аккаунт вместе со всеми данными (можно и забаненному).
create or replace function public.delete_account()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := game.uid();
begin
  delete from game.players where id = u;
  -- вход админа не удаляем, даже если он ещё и играл
  if not exists (select 1 from game.admins where user_id = u) then
    delete from auth.users where id = u;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- функции админа

create or replace function game.require_admin() returns uuid language plpgsql stable set search_path = '' as $$
declare u uuid := game.uid();
begin
  if not exists (select 1 from game.admins where user_id = u) then perform game.fail('NOT_ADMIN'); end if;
  return u;
end $$;

create or replace function game.log(p_action text, p_player uuid, p_amount bigint default null,
  p_item text default null, p_gift bigint default null) returns void language sql set search_path = '' as $$
  insert into game.admin_log (admin_id, action, player_id, player_code, amount, item_id, gift_id)
  values (auth.uid(), p_action, p_player, (select code from game.players where id = p_player), p_amount, p_item, p_gift)
$$;

create or replace function public.admin_check()
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform game.require_admin();
  return jsonb_build_object('ok', true);
end $$;

-- p_sort: newest | oldest | seen
create or replace function public.admin_players(p_query text default '', p_lang text default null,
  p_sort text default 'newest', p_limit int default 50, p_offset int default 0)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare q text; c text; result jsonb;
begin
  perform game.require_admin();
  if length(p_query) > 100 then perform game.fail('INPUT_TOO_LARGE'); end if;
  if p_sort is null or p_sort not in ('newest', 'oldest', 'seen') then perform game.fail('BAD_INPUT'); end if;
  if p_lang <> '' then perform game.check_lang(p_lang); end if;
  -- поиск обычной подстрокой: % и _ - простые знаки
  q := lower(btrim(coalesce(p_query, '')));
  c := upper(replace(replace(q, '#', ''), '-', ''));

  with found_rows as (
    select * from game.players p
    where (coalesce(p_lang, '') = '' or p.lang = p_lang)
      and (q = '' or strpos(lower(p.nick), q) > 0 or (c <> '' and strpos(p.code, c) > 0) or p.id::text = q)
  ), page as (
    select * from found_rows
    order by case when p_sort = 'oldest' then created_at end asc,
             case when p_sort = 'newest' then created_at end desc,
             case when p_sort = 'seen' then last_seen end desc, id
    limit least(200, greatest(1, coalesce(p_limit, 50))) offset greatest(0, coalesce(p_offset, 0))
  )
  select jsonb_build_object(
    'total', (select count(*) from found_rows),
    'players', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'code', code, 'nick', nick, 'lang', lang,
      'coins', coins, 'unlocked', unlocked, 'banned', banned, 'suspicious', suspicious,
      'created_at', created_at, 'last_seen', last_seen) order by
        case when p_sort = 'oldest' then created_at end asc,
        case when p_sort = 'newest' then created_at end desc,
        case when p_sort = 'seen' then last_seen end desc, id) from page), '[]'))
  into result;
  return result;
end $$;

create or replace function public.admin_player(p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare result jsonb;
begin
  perform game.require_admin();
  select (game.state(p.id) - 'gifts') || jsonb_build_object(
    'created_at', p.created_at, 'last_seen', p.last_seen, 'app_version', p.app_version, 'suspicious', p.suspicious,
    'coin_log', coalesce((select jsonb_agg(to_jsonb(l) - 'player_id' order by l.id desc) from
      (select * from game.coin_log where player_id = p.id order by id desc limit 50) l), '[]'),
    'gifts', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'coins', g.coins, 'message', g.message,
      'item_id', g.item_id, 'created_at', g.created_at, 'claimed_at', c.claimed_at, 'read_at', c.read_at) order by g.id desc)
      from game.gifts g left join game.gift_claims c on c.gift_id = g.id and c.player_id = p.id
      where g.player_id = p.id or c.player_id = p.id), '[]'))
  into result from game.players p where p.id = p_id;
  if result is null then perform game.fail('NOT_FOUND'); end if;
  return result;
end $$;

create or replace function game.target(p_id uuid) returns game.players language plpgsql set search_path = '' as $$
declare p game.players;
begin
  select * into p from game.players where id = p_id for update;
  if not found then perform game.fail('NOT_FOUND'); end if;
  return p;
end $$;

-- добавить (или убрать отрицательным числом) монеты; баланс не уходит ниже нуля
create or replace function public.admin_add_coins(p_id uuid, p_amount bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare done bigint;
begin
  perform game.require_admin();
  if p_amount is null or p_amount = 0 or abs(p_amount) > 1000000000 then perform game.fail('BAD_INPUT'); end if;
  perform game.target(p_id);
  done := game.add_coins(p_id, p_amount, 'admin', null);
  perform game.log('coins', p_id, done);
  return public.admin_player(p_id);
end $$;

create or replace function public.admin_set_ban(p_id uuid, p_banned boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform game.require_admin();
  if p_banned is null then perform game.fail('BAD_INPUT'); end if;
  perform game.target(p_id);
  update game.players set banned = p_banned where id = p_id;
  perform game.log(case when p_banned then 'ban' else 'unban' end, p_id);
  return public.admin_player(p_id);
end $$;

create or replace function public.admin_delete_player(p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform game.require_admin();
  perform game.target(p_id);
  perform game.log('delete', p_id);
  delete from game.players where id = p_id;
  if not exists (select 1 from game.admins where user_id = p_id) then
    delete from auth.users where id = p_id;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- Подарок или сообщение. Всем: p_player = null и p_all = true.
create or replace function public.admin_send_gift(p_player uuid, p_coins bigint default 0,
  p_message text default '', p_item text default null, p_all boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare a uuid := game.require_admin(); gid bigint; msg text := btrim(coalesce(p_message, ''));
begin
  if (p_player is null) <> coalesce(p_all, false) then perform game.fail('BAD_INPUT'); end if;
  if length(msg) > 500 then perform game.fail('INPUT_TOO_LARGE'); end if;
  if coalesce(p_coins, 0) < 0 or coalesce(p_coins, 0) > 1000000000
     or (coalesce(p_coins, 0) = 0 and msg = '' and p_item is null) then perform game.fail('BAD_INPUT'); end if;
  if p_item is not null and not exists (select 1 from game.items where id = p_item) then perform game.fail('NOT_FOUND'); end if;
  if p_player is not null then perform game.target(p_player); end if;
  insert into game.gifts (player_id, coins, message, item_id, created_by)
    values (p_player, coalesce(p_coins, 0), msg, p_item, a) returning id into gid;
  perform game.log(case when p_player is null then 'gift_all' else 'gift' end, p_player, coalesce(p_coins, 0), p_item, gid);
  -- одному игроку начисляется сразу, всем - при следующем входе каждого
  if p_player is not null then perform game.claim_gifts(p_player); end if;
  return jsonb_build_object('ok', true, 'gift_id', gid);
end $$;

create or replace function public.admin_grant_item(p_id uuid, p_item text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform game.require_admin();
  perform game.target(p_id);
  if not exists (select 1 from game.items where id = p_item) then perform game.fail('NOT_FOUND'); end if;
  insert into game.inventory (player_id, item_id, source) values (p_id, p_item, 'admin') on conflict do nothing;
  if found then perform game.log('item_grant', p_id, null, p_item); end if;
  return public.admin_player(p_id);
end $$;

create or replace function public.admin_revoke_item(p_id uuid, p_item text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform game.require_admin();
  perform game.target(p_id);
  delete from game.inventory where player_id = p_id and item_id = p_item;
  if found then perform game.log('item_revoke', p_id, null, p_item); end if;
  return public.admin_player(p_id);
end $$;

create or replace function public.admin_items()
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform game.require_admin();
  return coalesce((select jsonb_agg(to_jsonb(i) order by i.id) from game.items i), '[]');
end $$;

create or replace function public.admin_log_list(p_limit int default 100, p_offset int default 0)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform game.require_admin();
  return coalesce((select jsonb_agg(x.j order by x.id desc) from (
    select l.id, (to_jsonb(l) - 'admin_id') || jsonb_build_object('nick', p.nick) as j
    from game.admin_log l left join game.players p on p.id = l.player_id
    order by l.id desc limit least(500, greatest(1, coalesce(p_limit, 100))) offset greatest(0, coalesce(p_offset, 0))) x), '[]');
end $$;

-- p_tz - часовой пояс админа, например 'Europe/Berlin': по нему считаются «сегодня» и «7 дней».
-- Если база такого названия не знает, берётся смещение от UTC в минутах
-- (в браузере: -new Date().getTimezoneOffset()).
drop function if exists public.admin_stats(text);
create or replace function public.admin_stats(p_tz text default 'UTC', p_offset_min int default 0)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare day0 timestamptz; week0 timestamptz; shift interval; today timestamp;
begin
  perform game.require_admin();
  if exists (select 1 from pg_catalog.pg_timezone_names where name = p_tz) then
    today := date_trunc('day', now() at time zone p_tz);
    day0 := today at time zone p_tz;
    week0 := (today - interval '6 days') at time zone p_tz;
  else
    shift := make_interval(mins => least(840, greatest(-720, coalesce(p_offset_min, 0))));
    today := date_trunc('day', (now() at time zone 'UTC') + shift);
    day0 := (today - shift) at time zone 'UTC';
    week0 := (today - shift - interval '6 days') at time zone 'UTC';
  end if;
  return (select jsonb_build_object(
    'total', count(*),
    'new_today', count(*) filter (where created_at >= day0),
    'new_week', count(*) filter (where created_at >= week0),
    'active_today', count(*) filter (where last_seen >= day0),
    'active_week', count(*) filter (where last_seen >= week0),
    'banned', count(*) filter (where banned),
    'languages', coalesce((select jsonb_agg(jsonb_build_object('lang', lang, 'count', n) order by n desc, lang)
      from (select lang, count(*) n from game.players group by lang) l), '[]'))
    from game.players);
end $$;

-- ---------------------------------------------------------------- права

revoke all on schema game from public, anon, authenticated;
revoke all on all tables in schema game from public, anon, authenticated;
revoke all on all sequences in schema game from public, anon, authenticated;
revoke all on all functions in schema game from public, anon, authenticated;

-- Supabase по умолчанию даёт выполнять новые функции public всем, поэтому сначала снимаем всё.
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in (
      'register_player', 'sync_player', 'start_run', 'submit_runs', 'buy_upgrade', 'read_gift', 'delete_account',
      'admin_check', 'admin_players', 'admin_player', 'admin_add_coins', 'admin_set_ban', 'admin_delete_player',
      'admin_send_gift', 'admin_grant_item', 'admin_revoke_item', 'admin_items', 'admin_log_list', 'admin_stats')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
  end loop;
end $$;

-- чтобы API сразу увидел новые функции
notify pgrst, 'reload schema';

commit;
