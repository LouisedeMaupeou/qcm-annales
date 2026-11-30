-- =============================================================================
-- Compte rendu de la semaine, par professeur et par matière
-- =============================================================================
-- Réorganisation du back-office, étape 3. Chaque semaine, le professeur d'une
-- matière dans une cohorte remplit un compte rendu : séances faites,
-- chapitres traités, travail donné, remarques générales, puis une fiche par
-- élève — quatre critères notés sur une échelle simple, absences et retards,
-- point fort, priorité, objectif, et une case « Au bilan ».
--
-- Les comptes rendus restent internes à l'équipe. Seules les fiches cochées
-- « Au bilan » d'un compte rendu publié remontent dans le bilan de session,
-- section « Le suivi en classe », que la responsable peut retoucher avant
-- l'envoi.
--
-- Écriture par le serveur (clé de service) après contrôle du rôle et de la
-- portée ; lecture : l'équipe.

create table public.comptes_rendus (
  id             uuid primary key default gen_random_uuid(),
  cohorte_id     uuid not null references public.cohortes (id) on delete cascade,
  matiere        text not null,
  -- Le lundi de la semaine.
  semaine        date not null check (extract(isodow from semaine) = 1),
  auteur_id      uuid references public.users (id) on delete set null,
  seances        integer check (seances between 0 and 30),
  chapitres      text,
  travail_donne  text,
  remarques      text,
  statut         text not null default 'brouillon' check (statut in ('brouillon', 'publie')),
  publie_le      timestamptz,
  created_at     timestamptz not null default now(),
  maj_le         timestamptz not null default now(),
  unique (cohorte_id, matiere, semaine)
);

create index comptes_rendus_semaine_idx on public.comptes_rendus (cohorte_id, semaine desc);

create trigger comptes_rendus_touch_maj
  before update on public.comptes_rendus
  for each row execute function public.touch_maj_le();

create table public.compte_rendu_eleves (
  compte_rendu_id   uuid not null references public.comptes_rendus (id) on delete cascade,
  user_id           uuid not null references public.users (id) on delete cascade,
  participation     text check (participation     in ('tres_bien', 'bien', 'fragile', 'insuffisant')),
  travail_personnel text check (travail_personnel in ('tres_bien', 'bien', 'fragile', 'insuffisant')),
  devoirs           text check (devoirs           in ('tres_bien', 'bien', 'fragile', 'insuffisant')),
  comportement      text check (comportement      in ('tres_bien', 'bien', 'fragile', 'insuffisant')),
  absences          integer not null default 0 check (absences between 0 and 30),
  retards           integer not null default 0 check (retards between 0 and 30),
  point_fort        text,
  a_travailler      text,
  objectif          text,
  au_bilan          boolean not null default false,
  primary key (compte_rendu_id, user_id)
);

create index compte_rendu_eleves_user_idx on public.compte_rendu_eleves (user_id);

comment on column public.compte_rendu_eleves.au_bilan is
  'Fiche reprise dans « Le suivi en classe » du bilan de session.';

alter table public.comptes_rendus      enable row level security;
alter table public.compte_rendu_eleves enable row level security;

create policy comptes_rendus_equipe on public.comptes_rendus
  for select to authenticated using (public.is_staff() or public.is_professeur());
create policy compte_rendu_eleves_equipe on public.compte_rendu_eleves
  for select to authenticated using (public.is_staff() or public.is_professeur());
