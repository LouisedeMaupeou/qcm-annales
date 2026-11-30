-- =============================================================================
-- Comptes et rôles de l'équipe pédagogique
-- =============================================================================
-- Réorganisation du back-office, étape 2. Deux rôles s'ajoutent à ceux qui
-- existent (admin, contributeur, responsable_prepa, professeur) :
--
-- - coordinateur : pilote la prépa d'un site, c'est-à-dire ses cohortes
--   (bilans, dérogations, correction, oraux, sujets), sans inviter personne ;
-- - jury_oral   : note les oraux des élèves des cohortes qu'on lui confie.
--
-- Un membre de l'équipe est rattaché à des cohortes, et le professeur à une
-- matière dans chacune : c'est la table equipe_affectations. Une ligne sans
-- matière vaut pour toute la cohorte (coordinateur, jury d'oral).
--
-- Les droits eux-mêmes sont appliqués par le serveur (gardes du back-office,
-- lectures par la clé de service) ; la base ne fait qu'ouvrir la lecture des
-- affectations à l'équipe et étendre aux deux nouveaux rôles l'accès aux oraux
-- que le professeur avait déjà.

alter type public.user_role add value if not exists 'coordinateur';
alter type public.user_role add value if not exists 'jury_oral';

create table public.equipe_affectations (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.users (id) on delete cascade,
  cohorte_id uuid not null references public.cohortes (id) on delete cascade,
  matiere    text,
  created_at timestamptz not null default now()
);

create unique index equipe_affectations_unique
  on public.equipe_affectations (user_id, cohorte_id, coalesce(matiere, ''));
create index equipe_affectations_cohorte_idx on public.equipe_affectations (cohorte_id);

comment on table public.equipe_affectations is
  'Cohortes (et matière, pour un professeur) dont s''occupe un membre de '
  'l''équipe. Matière vide : toute la cohorte.';

alter table public.equipe_affectations enable row level security;

create policy equipe_affectations_lecture on public.equipe_affectations
  for select to authenticated
  using (public.is_staff() or user_id = (select auth.uid()));

-- Oraux : le professeur y avait seul accès hors responsables. Le coordinateur
-- et le jury d'oral notent aussi. Comparaison sur le texte : les nouvelles
-- valeurs de l'énumération ne sont utilisables qu'après validation de la
-- transaction.
create or replace function public.is_professeur()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    public.auth_role()::text in ('professeur', 'coordinateur', 'jury_oral'),
    false
  );
$$;
