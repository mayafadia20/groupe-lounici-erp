-- Site vitrine lounici.ca : fréquentation anonyme et prospects venant du formulaire de contact.
-- Réexécutable sans risque. S'appuie sur schema.sql (fonction est_lounici()) et crm.sql (tables crm_*).
-- Les lignes sont écrites par la fonction Edge « site » (clé service) ; le rôle lounici les lit dans le CRM.

create table if not exists public.site_visites (
  id        uuid primary key default gen_random_uuid(),
  quand     timestamptz not null default now(),
  session   text,                                  -- identifiant aléatoire de la session du navigateur, jamais l'adresse IP
  page      text,                                  -- chemin de la page (/, /confidentialite.html…)
  source    text,                                  -- hôte du site d'origine (linkedin.com, google.com…) ou « direct »
  appareil  text check (appareil in ('ordinateur', 'telephone', 'tablette')),
  langue    text,                                  -- langue du navigateur (fr-CA, en-US…)
  fuseau    text,                                  -- fuseau horaire du navigateur (America/Toronto…) : région approximative sans adresse IP
  pays      text                                   -- code pays fourni par la plateforme, si disponible
);
create index if not exists site_visites_quand_idx on public.site_visites (quand desc);

alter table public.site_visites enable row level security;

-- lecture réservée à Groupe Lounici ; aucune règle d'écriture : seule la fonction Edge (clé service) insère
drop policy if exists "site_visites_lounici" on public.site_visites;
create policy "site_visites_lounici" on public.site_visites for select to authenticated using (public.est_lounici());
