-- =============================================================================
-- Bilan : le type de l'erreur que révèle chaque mauvaise proposition
-- =============================================================================
-- Le bilan analyse les fautes par chapitre du programme. Il peut ajouter une
-- tendance — « la plupart de ces fautes relèvent du cours » — quand un type
-- domine nettement. Le type se décide quand on rédige l'erreur d'une
-- proposition : cours (la notion n'est pas sue), méthode (démarche fausse),
-- calcul (erreur en route), lecture (énoncé, schéma ou courbe mal lus).
-- Vide : pas encore classée ; la faute compte, sans type.

alter table public.reponses_possibles
  add column type_erreur text
    check (type_erreur in ('cours', 'methode', 'calcul', 'lecture'));

comment on column public.reponses_possibles.type_erreur is
  'Type de l''erreur de l''élève qui coche cette proposition fausse : cours, '
  'methode, calcul, lecture. Sert à la tendance de l''analyse des fautes du bilan.';
