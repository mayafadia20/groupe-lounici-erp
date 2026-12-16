-- Personal Growth (ERP Groupe Lounici) — dimensions, matrice de décision, valeurs, besoins et convictions. À coller dans SQL Editor du projet « Lens Diagnostic », puis Run.
-- Réexécutable sans risque. Chaque personne connectée ne voit et ne modifie que ses propres décisions (user_id = auth.uid()).

create table if not exists public.pg_decisions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  decision    text not null,
  dimension   text not null,               -- une des dimensions de la page Dimensions
  type        text not null check (type in ('forte_probabilite', 'a_construire', 'pari_audacieux')),
  principes   boolean not null,            -- Est-ce que cette décision respecte mes principes et valeurs ?
  sources     text[] not null default '{}', -- Quelle est la source qui me pousse à cette décision ? (étiquettes)
  priere      boolean not null,            -- Ai-je fait une prière sur cette décision ?
  reponse     text,                        -- Réponse reçue sur cette décision
  resultat    text check (resultat in ('reussie', 'non_reussie')), -- Résultat, une fois la décision vécue
  strategie   text,                        -- page de stratégie (HTML, avec les images)
  fait        boolean not null default false, -- cochée dans le tableau quand c'est fait
  cree_le     timestamptz not null default now()
);
-- migration : résultat et stratégie
alter table public.pg_decisions
  add column if not exists resultat text check (resultat in ('reussie', 'non_reussie')),
  add column if not exists strategie text;
-- migration : « Fait » (cercle coché dans le tableau ; la décision reste inscrite)
alter table public.pg_decisions add column if not exists fait boolean not null default false;
-- migration depuis la première version (colonne « source » texte libre) : étiquettes dans « sources »
do $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'pg_decisions' and column_name = 'source') then
    alter table public.pg_decisions add column if not exists sources text[] not null default '{}';
    update public.pg_decisions set sources = array[source] where source is not null and source <> '' and sources = '{}';
    alter table public.pg_decisions drop column source;
  end if;
end $$;
-- migration : la colonne « categorie » (Professionnelle / Relationnelle / Personnelle) devient « dimension »
do $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'pg_decisions' and column_name = 'categorie') then
    alter table public.pg_decisions drop constraint if exists pg_decisions_categorie_check;
    alter table public.pg_decisions rename column categorie to dimension;
  end if;
end $$;
create index if not exists pg_decisions_user_idx on public.pg_decisions (user_id, cree_le desc);

alter table public.pg_decisions enable row level security;
drop policy if exists "pg_decisions_moi" on public.pg_decisions;
create policy "pg_decisions_moi" on public.pg_decisions for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.pg_decisions to authenticated;

-- ───── Valeurs : une valeur et cinq questions Oui / Non ─────
create table if not exists public.pg_valeurs (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null default auth.uid() references auth.users(id) on delete cascade,
  valeur    text not null,
  dimension text,               -- une des dimensions de la page Dimensions
  origine   text,               -- d'où vient cette valeur, en une phrase
  q1        boolean not null,   -- Est-ce que je continuerais à la valoriser si personne ne m'observait ?
  q2        boolean not null,   -- Est-ce que sa violation provoque un sentiment profond de désalignement en moi ?
  q3        boolean not null,   -- Suis-je disposée à faire des sacrifices pour la préserver ?
  q4        boolean not null,   -- Est-ce que j'admire cette valeur chez les autres ?
  q5        boolean not null,   -- Est-ce qu'elle donne du sens à mes décisions ?
  q1_n      int check (q1_n between 1 and 5),   -- à quel point (1 = un peu, 5 = tout à fait)
  q2_n      int check (q2_n between 1 and 5),
  q3_n      int check (q3_n between 1 and 5),
  q4_n      int check (q4_n between 1 and 5),
  q5_n      int check (q5_n between 1 and 5),
  cree_le   timestamptz not null default now()
);
-- migration : table créée avant l'ajout de l'échelle 1-5
alter table public.pg_valeurs
  add column if not exists q1_n int check (q1_n between 1 and 5),
  add column if not exists q2_n int check (q2_n between 1 and 5),
  add column if not exists q3_n int check (q3_n between 1 and 5),
  add column if not exists q4_n int check (q4_n between 1 and 5),
  add column if not exists q5_n int check (q5_n between 1 and 5),
  add column if not exists origine text,
  add column if not exists dimension text;
create index if not exists pg_valeurs_user_idx on public.pg_valeurs (user_id, cree_le desc);
alter table public.pg_valeurs enable row level security;
drop policy if exists "pg_valeurs_moi" on public.pg_valeurs;
create policy "pg_valeurs_moi" on public.pg_valeurs for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.pg_valeurs to authenticated;

-- ───── Convictions : une conviction et sa dimension ─────
create table if not exists public.pg_convictions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  conviction  text not null,
  dimension   text not null,   -- une des dimensions de la page Dimensions
  cree_le     timestamptz not null default now()
);
-- migration : anciens noms de colonnes ramenés aux dimensions
update public.pg_convictions set dimension = 'Identité' where dimension = 'Personnelle';
update public.pg_convictions set dimension = 'Sociale et Famille' where dimension = 'Sociale';
update public.pg_convictions set dimension = 'Intellectuelle et créative' where dimension = 'Intellectuelle';
create index if not exists pg_convictions_user_idx on public.pg_convictions (user_id, cree_le desc);
alter table public.pg_convictions enable row level security;
drop policy if exists "pg_convictions_moi" on public.pg_convictions;
create policy "pg_convictions_moi" on public.pg_convictions for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.pg_convictions to authenticated;

-- ───── Besoins : un besoin et sa description ─────
create table if not exists public.pg_besoins (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  besoin       text not null,
  dimension    text,            -- une des dimensions de la page Dimensions
  description  text,
  cree_le      timestamptz not null default now()
);
alter table public.pg_besoins add column if not exists dimension text;
create index if not exists pg_besoins_user_idx on public.pg_besoins (user_id, cree_le desc);
alter table public.pg_besoins enable row level security;
drop policy if exists "pg_besoins_moi" on public.pg_besoins;
create policy "pg_besoins_moi" on public.pg_besoins for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.pg_besoins to authenticated;
