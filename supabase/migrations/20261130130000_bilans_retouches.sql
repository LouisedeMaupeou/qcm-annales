-- =============================================================================
-- Bilans : retouches à la main
-- =============================================================================
-- Retour de la responsable des prépas (30/11/2026) : tout le bilan doit
-- pouvoir être retouché, en cas d'erreur ou de donnée fausse — chiffres du
-- tableau compris. Une valeur retouchée remplace la valeur calculée à
-- l'écran, dans le PDF et dans le mail ; les copies, elles, ne changent pas.
--
-- Un seul objet JSON, vide par défaut :
--   colonnes       : { <epreuve_cb_id>: { noteSur20, moyenneGroupe, rang, … } }
--   sections       : { <intitulé de section du plan>: { commentaire } }
--   points         : { <section|intitulé du point>: { libelle, fautes, commentaire, masque } }
--   fautesMasquees : [ <section|clé de la faute>, … ]  (question mal corrigée)
-- Chaque enregistrement passe par le journal des modifications du bilan.

alter table public.bilans
  add column retouches jsonb not null default '{}'::jsonb;

comment on column public.bilans.retouches is
  'Retouches à la main du bilan (chiffres du tableau, plan de travail, fautes '
  'masquées) : remplacent les valeurs calculées. Vide : tout est calculé.';
