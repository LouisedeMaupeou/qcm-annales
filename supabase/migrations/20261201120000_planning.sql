-- =============================================================================
-- Planning de la semaine de prépa
-- =============================================================================
-- Les concours blancs ont lieu pendant la semaine de prépa (Noël 2026 : du
-- lundi 28 décembre au samedi 2 janvier), chaque épreuve sur un créneau
-- précis : la fenêtre de l'épreuve (fenetre_debut, fenetre_fin) devient ce
-- créneau. Le planning l'affiche à l'élève et à l'équipe.
--
-- Deux informations manquaient pour le dessiner :
-- - les dates de la semaine de prépa d'une session, que le calendrier du mois
--   surligne (elle contient aussi des jours sans épreuve) ;
-- - le créneau des oraux blancs, qui n'avaient jusqu'ici aucune date.
-- Toutes facultatives : sans elles, le planning se contente des épreuves.

alter table public.sessions_cb
  add column prepa_debut date,
  add column prepa_fin   date,
  add constraint sessions_cb_prepa_ordre
    check (prepa_debut is null or prepa_fin is null or prepa_debut <= prepa_fin);

comment on column public.sessions_cb.prepa_debut is
  'Premier jour de la semaine de prépa de la session (planning).';
comment on column public.sessions_cb.prepa_fin is
  'Dernier jour de la semaine de prépa de la session (planning).';

alter table public.epreuves_orales
  add column creneau_debut timestamptz,
  add column creneau_fin   timestamptz,
  add constraint epreuves_orales_creneau_ordre
    check (creneau_debut is null or creneau_fin is null or creneau_debut < creneau_fin);

comment on column public.epreuves_orales.creneau_debut is
  'Début du créneau des oraux blancs de cette épreuve (planning). Vide : pas encore placé.';
