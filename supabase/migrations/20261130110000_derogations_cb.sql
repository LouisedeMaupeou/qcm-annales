-- =============================================================================
-- Dérogations par élève sur une épreuve blanche
-- =============================================================================
-- Retour de test du concours blanc de Noël 2026, sur le modèle de Moodle : un
-- élève en tiers-temps compose plus longtemps et peut n'être attendu que sur
-- une partie des questions ; un élève absent ou coupé le jour J passe dans
-- une autre fenêtre ; un incident se rattrape par une nouvelle tentative.
--
-- Une ligne par (épreuve, élève). Chaque colonne vide laisse la règle de
-- l'épreuve : la dérogation ne dit que ce qui change pour cet élève.
--   - duree_minutes : remplace la durée (tiers-temps : durée × 4/3) ;
--   - fenetre_debut, fenetre_fin : remplacent la fenêtre de passage ;
--   - reponses_maximum : remplace « N réponses comptées au plus » — c'est le
--     nombre de questions attendues de l'élève, sur lequel sa note se calcule ;
--   - tentatives_accordees : nombre de nouvelles tentatives accordées, pour
--     la trace (la copie précédente est effacée à chaque fois).
--
-- Aucune politique élève : le serveur lit la dérogation quand il autorise
-- l'accès, calcule l'échéance et corrige. L'équipe peut lire.

create table public.derogations_cb (
  id                    uuid primary key default gen_random_uuid(),
  epreuve_cb_id         uuid not null references public.epreuves_cb (id) on delete cascade,
  user_id               uuid not null references public.users (id) on delete cascade,
  duree_minutes         integer check (duree_minutes between 5 and 720),
  fenetre_debut         timestamptz,
  fenetre_fin           timestamptz,
  reponses_maximum      integer check (reponses_maximum > 0),
  tentatives_accordees  integer not null default 0,
  commentaire           text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  unique (epreuve_cb_id, user_id),
  check (fenetre_debut is null or fenetre_fin is null or fenetre_debut < fenetre_fin)
);

comment on table public.derogations_cb is
  'Dérogation d''un élève sur une épreuve blanche : durée (tiers-temps), '
  'fenêtre, réponses comptées, nouvelles tentatives. Colonne vide : règle de '
  'l''épreuve.';

create index derogations_cb_eleve_idx on public.derogations_cb (user_id);

alter table public.derogations_cb enable row level security;

create policy derogations_cb_staff_lecture on public.derogations_cb
  for select to authenticated using (public.is_staff());
