-- =============================================================================
-- Sujets : historique des modifications d'une question
-- =============================================================================
-- L'espace « Sujets » (module concours blancs, back-office) permet de relire et
-- de corriger toute question d'un concours blanc : énoncé, propositions, bonne
-- réponse, corrections, méthode, chapitre. Une bonne réponse changée recorrige
-- les copies déjà remises ; il faut donc pouvoir dire après coup qui a changé
-- quoi, et quand — comme le journal des bilans le fait pour les bilans.
--
-- Une ligne par champ modifié. `champ` vaut par exemple « enonce »,
-- « correction », « proposition B — texte », « bonne réponse ».
-- `copies_recorrigees` n'est renseigné que sur la ligne « bonne réponse ».
--
-- Écriture : uniquement par le serveur (clé de service), après contrôle du
-- rôle. Lecture : l'équipe.

create table public.question_modifications (
  id                 uuid primary key default gen_random_uuid(),
  question_id        uuid not null references public.questions (id) on delete cascade,
  auteur_id          uuid references public.users (id) on delete set null,
  champ              text not null,
  avant              text,
  apres              text,
  copies_recorrigees integer,
  le                 timestamptz not null default now()
);

create index question_modifications_question_idx
  on public.question_modifications (question_id, le desc);

alter table public.question_modifications enable row level security;

create policy question_modifications_staff_lecture on public.question_modifications
  for select to authenticated using (public.is_staff());
