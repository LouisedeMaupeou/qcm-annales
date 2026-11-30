-- =============================================================================
-- Copies manuscrites : photos des feuilles d'un élève (GEIPI)
-- =============================================================================
-- Retour de test du concours blanc de Noël 2026. Les problèmes rédigés de
-- GEIPI se composent sur papier, dans les cadres du document-réponse : des
-- formules, un schéma, une courbe à tracer (physique, I-10). Une zone de texte
-- ne permet ni l'un ni l'autre. L'élève photographie donc ses feuilles et les
-- dépose dans sa copie avant la remise ; la correctrice les voit dans la file
-- de correction manuelle, à côté de la réponse attendue de chaque question.
--
-- Une photo appartient à une copie officielle (`passages`) : elle disparaît
-- avec elle. Son fichier vit dans un compartiment privé à part, rangé par
-- copie (`<passage_id>/<uuid>.jpg`).
--
-- Aucune politique élève, ni sur la table ni sur le compartiment : comme pour
-- les réponses, c'est le serveur qui vérifie la copie, l'échéance et l'auteur,
-- puis délivre une URL de dépôt signée à usage unique. L'équipe peut lire.

create table public.passage_photos (
  id          uuid primary key default gen_random_uuid(),
  passage_id  uuid not null references public.passages (id) on delete cascade,
  -- Chemin dans le compartiment `copies-manuscrites`.
  chemin      text not null unique,
  -- Ordre de dépôt : l'ordre des pages tel que l'élève les a photographiées.
  ordre       integer not null default 0,
  created_at  timestamptz not null default now()
);

comment on table public.passage_photos is
  'Photos des feuilles manuscrites d''une copie officielle (GEIPI : problèmes '
  'rédigés). Déposées par l''élève avant la remise, lues par la correctrice.';

create index passage_photos_passage_idx on public.passage_photos (passage_id, ordre);

alter table public.passage_photos enable row level security;

create policy passage_photos_staff_lecture on public.passage_photos
  for select to authenticated using (public.is_staff());

-- Compartiment privé : aucune lecture ni écriture par l'API publique. Les
-- photos de téléphone sont réduites dans le navigateur avant l'envoi (≈ 1 Mo) ;
-- 10 Mo laissent de la marge à un scan.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'copies-manuscrites',
  'copies-manuscrites',
  false,
  10485760,                       -- 10 Mo par photo
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;
