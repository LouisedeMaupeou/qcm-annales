-- =============================================================================
-- Bilans : commentaire des professeurs et avis « prêt pour le concours »
-- =============================================================================
-- Retour de la responsable des prépas (30/11/2026) sur « En quelques mots » :
-- y ajouter un commentaire des professeurs, et un avis global sur la
-- préparation de l'élève.
--
-- L'avis est choisi par le professeur dans une liste ; la plateforme en
-- suggère un d'après la moyenne des écrits (≥ 12 : prêt ; ≥ 8 : presque
-- prêt ; sinon : pas encore prêt). Colonne vide : la suggestion s'affiche.
-- Les deux champs se modifient avec le reste du bilan, et passent par le
-- journal des modifications comme « En quelques mots ».

alter table public.bilans
  add column commentaire_profs text,
  add column avis_concours text
    check (avis_concours in ('pret', 'presque_pret', 'pas_encore_pret'));

comment on column public.bilans.commentaire_profs is
  'Commentaire des professeurs, affiché sous « En quelques mots ».';
comment on column public.bilans.avis_concours is
  'Avis global choisi par le professeur : pret, presque_pret, pas_encore_pret. '
  'Vide : la suggestion calculée d''après la moyenne s''affiche.';
