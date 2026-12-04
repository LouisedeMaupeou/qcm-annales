# Mémoire de projet — Admissible

Ce document conserve dans le dépôt ce qui ne se lit ni dans le code, ni dans les
specs, ni dans l'historique git : **l'état réel des imports de contenu concours
par concours, les pièges rencontrés, et les décisions prises hors specs**. Il a
été écrit le **27/11/2026** à partir de la mémoire de travail accumulée en
session, pour qu'elle survive au changement de compte ; **mis à jour le
04/12/2026** (réorganisation du back-office, planning, nouveau bilan).

Il ne remplace pas les sources de vérité : [`README.md`](../README.md) pour la
technique, [les specs du socle](specifications-plateforme-qcm-annales-v1.2.md) et
[celles du module concours blancs](specifications-module-concours-blancs-v1.0.md)
pour le produit, [`CLAUDE.md`](../CLAUDE.md) pour les règles de travail.

> Les dates ci-dessous sont celles des sessions de travail. Les chiffres sont
> ceux constatés en base à ce moment-là : les vérifier en base avant de s'en
> servir pour une décision.

---

## 1. Production et envoi d'emails

Le site est en ligne sur **<https://admissible.parkours.fr>** (Vercel + un projet
Supabase distant ; la référence du projet est dans les variables Vercel).

**Resend : seul le domaine `admissible.parkours.fr` est vérifié.** Le domaine
racine `parkours.fr` est en statut « failed » → tout envoi depuis une adresse
`@parkours.fr` est refusé, et **fait échouer l'inscription** : le code annule le
compte si l'email de confirmation ne part pas
(`src/app/inscription/actions.ts`). Donc `EMAIL_EXPEDITEUR` doit rester sur
`admissible.parkours.fr` (l'adresse n'a pas besoin d'être une vraie boîte).

Autres points de configuration qui ont coûté du temps :

- `NEXT_PUBLIC_SITE_URL` = l'URL publique, de type « Config » sur Vercel et non
  « Sensitive ».
- **Toujours redéployer après avoir modifié une variable d'environnement.**

L'inscription en double opt-in a été testée de bout en bout le **27/08/2026** :
formulaire → email de confirmation → activation → connexion. Champs
obligatoires : prénom, nom, date de naissance, ville, établissement, email, mot
de passe, email et téléphone du parent.

**Reste à surveiller :** la délivrabilité réelle (tester une vraie adresse Gmail
ou Outlook, envisager DMARC et un `Reply-To` vers la boîte de la prépa).

### Travailler depuis une session cloud, sans le PC (depuis le 27/11/2026)

L'utilisateur accède difficilement au PC qui portait jusqu'ici les migrations et
les scripts. Une session Claude Code cloud peut désormais tout faire :

- **Environnement cloud « qcm-annales »** (personnel) : hôtes autorisés
  `cdn.sheetjs.com` (sans lui, `npm ci` échoue sur `xlsx`) et l'hôte du projet
  Supabase (`<ref>.supabase.co`, la référence se lit avec
  `GET https://api.supabase.com/v1/projects`).
- **Jeton d'accès personnel Supabase** enregistré comme secret réseau pour
  `api.supabase.com` (jamais dans le dépôt ni dans le chat). Il donne l'API de
  gestion : `POST /v1/projects/<ref>/database/query` exécute du SQL.
- **Migrations** : appliquer le fichier dans une transaction, **et** l'inscrire
  dans `supabase_migrations.schema_migrations (version, name, statements)`,
  sinon un futur `supabase db push` la rejouerait. Toujours lire l'historique
  avant, pour vérifier que la base est au niveau de `main`.
- **Faire tourner le site sur les vraies données** (aperçus de bilans) : les clés
  s'obtiennent par `GET /v1/projects/<ref>/api-keys?reveal=true`, écrites dans
  `.env.local` (ignoré par git) sans jamais les afficher ; lancer `next dev` avec
  `NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt`, sinon le
  `fetch` de Node ne passe pas par le proxy et la base semble vide. Les pages
  d'aperçu temporaires se placent sous `/auth/…` (préfixe public du proxy
  d'authentification) et ne se commitent jamais. **`src/app/auth/` contient
  aussi la vraie route `confirmer/`** (confirmation des emails) : ne supprimer
  que le sous-dossier d'aperçu (`src/app/auth/zz-…`), jamais `src/app/auth`
  entier — c'est arrivé le 27/11, rattrapé avant la mise en ligne.
- **Le jeton Supabase expire** (« Invalid access token », constaté le
  04/12/2026). Le renouveler dans les secrets réseau de l'environnement ; en
  attendant, les **lectures et écritures de données** passent par un script
  Node temporaire à la racine du dépôt (`zz-….mjs`, supprimé après usage) qui
  crée un client `@supabase/supabase-js` avec la clé de service de
  `.env.local` (lancé avec `set -a; . ./.env.local` et les deux variables de
  proxy ci-dessus). **Une migration, elle, exige le jeton** (SQL brut).
- **Captures d'écran** : `require('playwright')` ne marche qu'en CommonJS — un
  script `.cjs` (un `.mjs` dans le dossier temporaire ne trouve pas le paquet).
- **Déploiement** : un push sur `main` déploie en production (deux projets
  Vercel, « qcm-annales » et « admissibleparkours »). L'utilisateur valide chaque
  mise en ligne explicitement ; le travail avance sur une branche en attendant.
  L'état du déploiement se lit sans accès Vercel :
  `gh api repos/LouisedeMaupeou/qcm-annales/commits/<sha>/status`.

---

## 2. Module concours blancs (prépa Parkours)

Spécifications : [`docs/specifications-module-concours-blancs-v1.0.md`](specifications-module-concours-blancs-v1.0.md),
étapes 9 à 15 (suite du §12 du socle).

Au **28/10/2026** : étapes **9** (cohortes et rôle `responsable_prepa`), **10**
(importeur CSV/XLSX au format Parkours), **11** (sessions et épreuves blanches)
et **12** (passage élève) écrites. **490 questions et 257 figures en
production**, dont une centaine en file de relecture. Les étapes 9 à 11 sont
fusionnées dans `main`. Restaient alors les étapes **13 à 15** : correction,
bilans au format V10, oraux. L'historique git depuis cette date porte la suite du
travail (correction, bilans, oraux, résultats aux familles) : le lire plutôt que
se fier à ce paragraphe.

Import : `node --env-file=.env.local scripts/importer-concours-blancs.mjs <csv> <zips...> [--simulation]`,
idempotent sur `id_question_externe`.

Le piège structurel à ne jamais casser (isolation de l'entraînement libre) est
décrit dans [`CLAUDE.md`](../CLAUDE.md).

**Après le bilan (27/11/2026, demande de la responsable des prépas)** : dès que
le bilan d'une session est envoyé à un élève, chacune de ses épreuves se
rouvre. Il relit sa copie corrigée (`/concours-blancs/<épreuve>/corrige` :
réponse cochée, bonne réponse, chapitre, notion, correction) et refait
l'épreuve **à volonté**, sans limite de temps, avec le corrigé **à la fin
seulement**. Les reprises vivent dans `reprises_cb` / `reprise_reponses`, jamais
dans `passages` : rien de ce qui calcule une note, un rang ou un bilan ne les
lit. Elles sont notées par la même règle que la copie officielle
(`chargerCadreCorrection`), et servies par le même chemin expurgé
(`chargerQuestionsJouables`). Une rédaction n'est pas notée en reprise : on
montre l'attendu.

**Bilan V11 (27/11/2026, retours de la responsable des prépas sur les bilans
de Noël).** Écran (`src/components/bilan-v10.tsx`) et PDF (`src/lib/bilan-pdf.tsx`)
ont la même structure ; le calcul est dans `src/lib/bilan-cb.ts`, testé.

- **Hiérarchie du référentiel SÉSAME** : domaine = « Chapitre / compétence »
  (`questions.chapitre`), chapitre = « Notion commune » (`sous_chapitre`),
  notion = « Sous-notion précise » (`notions`), erreur commise = « Feedback
  réponse X » de la proposition cochée (`reponses_possibles.retroaction`),
  à reprendre = « Révision ciblée » (`travail_a_realiser`), méthode =
  « Méthode de résolution » (`questions.methode`). Chargés en base le 27/11 pour
  la session de Noël (220 questions, 876 retours ; 4 propositions réécrites
  depuis le référentiel n'ont pas de retour, volontairement).
- **Page 1** : bandeau, « En quelques mots », tableau de synthèse — une ligne
  par épreuve : note, moyenne du groupe, place, questions attendues /
  réussies / ratées / sans réponse (« sans réponse » n'est pas « ratée »),
  acquis, à reprendre. Toutes filières. Portrait, police **Rubik**.
- **Un thème n'est classé qu'à partir de 3 questions.** Acquis : ≥ 3
  réussites et ≥ 75 %, au plus 4. À reprendre : faux plus de 2 fois. Constat
  sur Noël : 10 chapitres de maths sur 11 n'ont qu'une ou deux questions — en
  maths, presque rien n'est classable ; **les prochains référentiels devraient
  viser 3 questions par chapitre**.
- **Langues** (FR, ANG, DE, ES) : analyse par **domaine** (Grammaire, Lexique,
  Compréhension, Civilisation…) et non par chapitre, pour que « Grammaire »
  apparaisse dès 3 fautes toutes notions confondues. Décision « à tester »
  de la responsable.
- **Plan de travail** : une section **par matière** (voir « Retours du test de
  Noël » ci-dessous) — une matière d'une seule épreuve (commerce) garde sa
  section d'épreuve, dans l'ordre du tableau ; les **3 points** les plus fautifs, **2 exemples** chacun (notion,
  erreur, à reprendre, méthode). Sans point faux plus de 2 fois : les fautes
  en « points à surveiller » (ambre). Constats calculés une fois
  (`constatsEpreuve`) : épreuve non traitée, aucune faute, > 25 % sans
  réponse. **Aucune faute ne disparaît** : à l'écran, chaque point déplie
  toutes ses fautes ; le PDF renvoie au bilan en ligne. Tout détailler donnait
  20 pages pour un élève en difficulté.
- **Oraux à la fin**, après le plan. « À travailler en priorité » supprimé
  (doublon du plan).
- **« En quelques mots »** se pré-remplit depuis le tableau (résultat,
  points solides, à reprendre — maths et français d'abord —, alerte sans
  réponse). Un texte enregistré par la responsable le remplace ; vider le
  champ pour revenir au calcul.
- **Back-office** : bouton « Bilans » sur chaque fiche cohorte →
  `/admin/prepa/<cohorte>/bilans` (Voir / modifier, PDF).

### Concours blancs ingénieurs de Noël, et retours du test (27–30/11/2026)

Session « Noel Test Ingéneiur », cohorte « Noël test cohorte 1 », dix épreuves
publiées jusqu'au 27/12/2026 : maths Avenir 60, Advance 50, Puissance Alpha 64,
GEIPI 32 ; physique-chimie Avenir 40, Puissance Alpha 28, GEIPI 24 ; anglais
Advance 60, Avenir 45, Puissance Alpha 25. Détail des imports au §3.

**Règles de notation** (`baremeOfficiel`, `src/lib/epreuves-cb.ts`, testées) :
- Avenir : +3 / −1 ; sciences : `reponses_maximum: 30` (30 premières réponses,
  dans l'ordre du sujet) ; maths : +1 / −1 et `reponses_maximum: 45`.
- Puissance Alpha (+1 / −0,5) : physique, `blocs_au_choix` 0 + 6 « premiers » ;
  maths, 4 fondamentaux toujours comptés + 4 « premiers » ; anglais : aucune
  règle d'exercice.
- GEIPI : `plancher_par_bloc`, `chrono_partage: "GEIPI"`, copie manuscrite.
- Pendant l'épreuve officielle, **aucun compteur** : un rappel seulement à la
  remise. Les compteurs restent en reprise. « Non comptée » dans la copie
  corrigée.

**Chronomètre partagé** (`regles.chrono_partage`, `src/lib/chrono-partage.ts`) :
les épreuves d'une même session qui portent le même code partagent leur temps
— GEIPI maths + physique = 3 h à répartir librement. Il court dès l'ouverture
de la première copie du groupe ; à l'échéance, les copies sœurs encore
ouvertes sont ramassées avec leurs réponses. Champ « Chronomètre partagé
(code) » sur la carte d'épreuve.

**Copie manuscrite** (`regles.copie_manuscrite`, `regles.document_reponse`,
`src/lib/copie-manuscrite.ts`, table `passage_photos`, compartiment privé
`copies-manuscrites`) : l'élève télécharge le document-réponse (rangé dans
`concours-blancs/<ÉPREUVE>/document-reponse.pdf`), compose sur papier, dépose
les photos (réduites à 2 200 px dans le navigateur, puis envoyées directement
au stockage par URL signée : Vercel limite le corps d'une requête à 4,5 Mo).
La correctrice les voit dans la file de correction manuelle. Activé sur GEIPI
maths (grille QCM + spécialité) et physique (pages 7 à 9 du sujet).

**Dérogations par élève** (table `derogations_cb`, `src/lib/derogation-cb.ts`,
page « Dérogations » de chaque session) : tiers-temps (durée × 4/3, épreuve par
épreuve), durée libre, fenêtre propre, réponses comptées réduites, nouvelle
tentative (efface la copie, réponses et photos comprises). Une colonne vide =
règle de l'épreuve. La dérogation est appliquée à la ligne d'épreuve dès sa
lecture côté serveur (accès, échéance, chrono partagé, liste élève,
correction).

**Plan de travail par matière** (`planParMatiere`, `src/lib/bilan-cb.ts`) :
une matière composée sur plusieurs concours a une seule section ; chaque
libellé de concours est rattaché à un chapitre du programme de terminale
(table `PROGRAMME`), classé par fautes × gravité. Gravité **validée par la
responsable le 30/11/2026** : socle ×3 (calcul et équations, grammaire
anglaise), cœur de terminale ×2 (suites, limites, dérivation et convexité,
exp et ln, probabilités ; mécanique, acide-base, ondes ; compréhension
écrite), complément ×1 (complexes, logique et algorithmique, équations
différentielles ; radioactivité, circuit RC ; vocabulaire). Un libellé inconnu
reste un chapitre à part, compté « cœur » : **ajouter tout nouveau libellé de
concours à `PROGRAMME`**. Le tableau de synthèse reste par épreuve.

**Écran d'épreuve** : titre « Exercice N » à chaque exercice ; dossier
« Agrandir » (plein écran) et pièces ouvrables dans un nouvel onglet (aussi
dans la copie corrigée) ; image d'exercice à gauche des affirmations sur grand
écran quand il n'y a pas de dossier (GEIPI et maths Puissance Alpha).

**Fiches de chapitre** (`src/lib/fiches-chapitre.ts`, 30/11/2026) : une fiche
« marche à suivre » par chapitre de `PROGRAMME` — à savoir, méthode, piège,
plan, test pour savoir si c'est acquis (pas de « pourquoi d'abord » : refusé
par la responsable). Décision : elles vivent **dans le code** (seul le
développement les modifie) et se **consultent au back-office** en lecture
seule (Prépa › Fiches de chapitre). Brouillons rédigés par l'assistant, **à
faire relire par un enseignant**. Un test vérifie que chaque chapitre a sa
fiche.

**Forme du plan de travail** (historique — tranché le 02/12, voir plus bas
« Bilan en trois parties »). Maquettes comparées le
30/11 sur les copies de Beatriz : (A + C) marche à suivre calculée et
stratégie de réponse — jugée « trop style IA, vague » ; (B) fiche par
chapitre — retenue sur le fond ; puis trois formes : 1. tableau « Tes
priorités » + fiches en annexe, 2. **deux documents — le bilan PDF pour la
famille (priorités en une ligne) et un carnet de travail en ligne pour
l'élève (fiches, fautes, boutons « Refaire »)**, 3. fiche raccourcie
(méthode + test). Préférence provisoire de la responsable : **option 2**,
à confirmer après des tests sur de vraies copies (celles de Beatriz sont
répondues au hasard). Le branchement des fiches dans le bilan (fiche complète
sous chaque chapitre prioritaire, fautes repliées, une faute en exemple dans
le PDF) est prêt sur la branche **`bilan-fiches`**, **non publié** : point de
départ si l'option 2 est retenue. En production, le plan reste « par
matière, liste de fautes ».

**Envoi d'un bilan à l'élève seulement** : bouton « Envoyer à l'élève
seulement » (contour bleu) sur la fiche du bilan, pour les tests et les
renvois ; il lève l'embargo comme l'envoi normal. Le bouton plein envoie
aussi au parent — le 30/11, le bilan de test de Beatriz est parti aussi à
son adresse parent.

**Copie corrigée et reprises** : pour les ingénieurs comme pour les commerces,
elles n'apparaissent qu'**une fois le bilan de la session envoyé** à l'élève.

### Back-office réorganisé, planning et bilan en trois parties (01–04/12/2026)

**Back-office en trois espaces** (`src/app/admin/navigation.tsx`) : Prépa
(sessions, correction, bilans, comptes rendus, planning), Contenu (sujets,
relecture, imports), Équipe (comptes). L'accueil `/admin` est un tableau
« À faire » (`src/lib/a-faire.ts`) ; deux pastilles au menu : copies à corriger
(Correction) et bilans à relire ou à envoyer (Sessions). **Une réponse
rédigée garde le statut `a_corriger` une fois notée** : « à corriger » se
compte sur `points is null` (corrigé le 04/12, les copies GEIPI notées
restaient comptées pour toujours).

**Sujets** (`/admin/sujets`, `src/lib/sujets-cb.ts`) : toutes les questions des
concours blancs, par session et épreuve, en vue élève ou corrigé ; fiche
modifiable (énoncé, chapitre, correction, méthode, « Ton erreur » et **type
d'erreur** par mauvaise proposition), historique dans `question_modifications`,
recorrection automatique des copies remises si la bonne réponse change.

**Comptes et rôles** (`src/lib/equipe.ts`, table `equipe_affectations`) : deux
rôles ajoutés, `coordinateur` (pilote ses cohortes, n'invite personne) et
`jury_oral` (note les oraux de ses cohortes). Un professeur est rattaché à une
matière dans une cohorte ; chaque garde du back-office applique la portée.
Pour tester un compte prof avec sa propre boîte : alias Gmail
`prenom+prof@gmail.com`.

**Comptes rendus de la semaine** (`/admin/comptes-rendus`, tables
`comptes_rendus` et `compte_rendu_eleves`) : chaque professeur remplit sa
semaine (séances, chapitres, travail donné, une fiche par élève). Les fiches
cochées « Au bilan » d'un compte rendu publié remontent dans « Le suivi en
classe » du bilan. Tous les comptes rendus de test ont été supprimés le 04/12 :
la table est vide.

**Planning** (`/admin/planning`, `/concours-blancs/planning`,
`src/lib/planning.ts`) : vue semaine « comme Moodle » et vue mois. Placer une
épreuve **réécrit sa fenêtre** (`fenetre_debut`/`fenetre_fin`) : c'est le même
réglage que la carte d'épreuve. Colonnes `sessions_cb.prepa_debut/prepa_fin`
(semaine de prépa surlignée) et `epreuves_orales.creneau_debut/creneau_fin`.
**Décisions de la responsable** : les concours blancs n'ont lieu que pendant la
semaine de prépa ; Noël 2026 = lundi 28/12 au samedi 02/01 (1er janvier férié) ;
ingénieurs jeudi 31 à partir de 13 h 30 puis samedi 2 toute la journée ;
commerce jeudi après-midi seulement, oraux blancs le samedi. Les testeurs ont
une dérogation « fenêtre propre » ouverte jusqu'au 30/12 23 h 59 (une
dérogation sans fenêtre propre décale `fenetre_fin` du tiers-temps).

**Bilan en trois parties, aligné sur la « maquette v3 »** (validée le
02/12/2026 ; `BilanV10` à l'écran, `bilan-pdf.tsx` en pièce jointe, toujours
ensemble) :
1. *Diagnostic* : avis et justification en trois ou quatre phrases
   (`syntheseDuBilan` : étendue des notes, meilleur taux, chapitres en cause,
   renvoi en ligne — un texte saisi par la responsable le remplace), une carte
   par matière (solide ≥ 60 % de bonnes réponses, fragile ≥ 35 %, deux
   chapitres « à reprendre d'abord »), « Ce qui t'a coûté des points » (fausses
   réponses qui effacent les bonnes), « Ce qu'il faut faire d'abord », mot des
   professeurs.
2. *Résultats* : tableau réduit aux chiffres (note, moyenne, place, questions,
   réussies, ratées, sans réponse), puis oraux (seulement si l'un est noté) et
   suivi en classe.
3. *Analyse des fautes* par chapitre du programme : « X fautes sur N questions
   (r % de réussite) · gravité », notions, « Tes erreurs » (une par concours
   d'abord), un « → À reprendre », et le **type de faute seulement s'il
   domine** (≥ 6 fautes typées, > 60 % du même type). À l'écran, tout le
   détail se déplie ; le PDF en donne une version condensée (deux erreurs par
   chapitre).

Ordre des matières partout : maths, physique, français, puis le reste
(`rangMatiere`). **Refusés par la responsable** : le temps passé (« pas
pertinent » : un élève peut aller vite exprès), et un classement cours /
méthode faute par faute (« un peu aléatoire » sur un QCM). La colonne
`reponses_possibles.type_erreur` (`cours`, `methode`, `calcul`, `lecture`)
sert à la seule tendance ; 185 valeurs remplies (maths Puissance Alpha et une
partie d'Avenir). La branche `bilan-fiches` (fiches de chapitre dans le bilan)
n'a pas été retenue.

**Côté élève** : encadré « Prépa Parkours · cohorte » en tête de « Ma
progression » (`src/components/encadre-prepa.tsx`, `rappel-concours-blancs.ts`)
— semaine de prépa, épreuves passées sur le total, épreuves ouvertes et leur
date limite, bouton vers « Mes concours blancs » ; il disparaît quand tout est
passé. Fond uni (sans la photo du site) pendant une épreuve. Bouton « Se
connecter » à côté de « Je me lance ! » sur l'accueil.

**Écran d'épreuve GEIPI** : photos de la copie en bas de page, une question
rédigée compte comme traitée dès qu'une photo existe (plus de « 24 questions
sans réponse »), lien « Grille vierge à imprimer » (le document-réponse est une
grille vide, sans corrigé). Numérotation : pas de lettre devant une question
déjà numérotée (« I-1 — »).

**Contenu ajouté** : une méthode par question en physique Avenir (40), GEIPI
(24) et Puissance Alpha (28) (`scripts/methodes/*.json`,
`scripts/corrections/AV-PHY-NOEL26.json`) ; une correction et un type d'erreur
par affirmation en maths Puissance Alpha (`PA-MAT-NOEL26.json`, A = Vrai,
B = Faux, clés vérifiées). Restent à écrire : erreurs des maths Advance,
erreurs génériques de physique et d'anglais Puissance Alpha à réécrire, textes
« à reprendre » de l'anglais, type d'erreur du reste d'Avenir.

**Données de test en production (04/12/2026)** :
- Copies GEIPI de Paul notées à la main d'après ses photos (physique 1,25/20,
  maths 0,76/20) ; son bilan ingé de Noël est envoyé.
- Beatriz est passée dans la cohorte « TEST - NOEL INGE » de
  la session « Test 2 : concours blancs Prépa ingénieurs - Noël 2026 »
  (épreuves ouvertes jusqu'aux 10–11/12, pas de semaine de prépa fixée).
- Raph n'a composé aucune épreuve ingé : sa ligne de bilan, créée par erreur,
  a été supprimée. Le bouton « Générer les bilans » crée un bilan pour chaque
  élève de la cohorte, même sans copie (proposé : l'ignorer dans les
  pastilles ; non fait).
- La session « Toussaint test commerce/ingé » est gardée à la demande de la
  responsable (« pas tout de suite »).
- **Import d'élèves** : le fichier des testeurs Parkours avait ses en-têtes
  « Nom » et « prenom » inversés, et deux noms aux accents abîmés ; corrigé en
  base (7 comptes). Vérifier les en-têtes avant tout import.

---

## 3. État des imports, concours par concours

Règle commune : une question issue d'une source dégradée entre en statut
`a_verifier` / `statut_extraction a_verifier` → visible dans `/admin/relecture`,
**invisible à l'entraînement** tant qu'un humain ne l'a pas validée.

Les PDF sources sont hors dépôt, dans `C:\Users\paul\OneDrive\Bureau\Annales\`.

### Concours blancs ingénieurs de Noël 2026 (27–30/11/2026)

Sources : le référentiel `REFERENTIEL_CONCOURS_INGENIEURS_NOEL.csv` (clés,
chapitres, retours) et les sujets PDF, convertis par
`scripts/convertir-referentiel-ingenieurs.mjs` (physique, anglais),
`scripts/convertir-reponses-maths.mjs` (maths, depuis le classeur réponses et
chapitres) ; images des questions découpées dans les PDF par
`scripts/decouper-questions-pdf.py` (modes `qcm`, `affirmations`, `titres`,
`exercices`). Les textes d'anglais protégés (articles de presse) ne sont
**pas** dans le dépôt : ils ont été posés depuis le dossier temporaire de
session.

- **Physique Avenir** : clés vérifiées sur le sujet, 4 clés du référentiel
  corrigées (AVE-PC-14 à 16, 19 : axe y vers le bas sur la figure du pendule).
  Le sujet numérote deux questions « 33 » : la seconde (AVE-PC-34) est
  **retirée** (`EXCLUES`, dépubliée), la suite garde le numéro du sujet. Textes
  abîmés par la transcription (dernière proposition collée à l'exercice
  suivant, symboles v₀, α, h perdus, I₁ = 10⁻¹⁰ USI perdu) rétablis par
  `TEXTES_CORRIGES`. 40 questions.
- **Physique GEIPI** : 24 questions rédigées, correction manuelle ; II-7 en
  relecture au départ.
- **Maths Puissance Alpha** : clés des exercices 13 à 16 **établies faute de
  corrigé** (13 FVVF, 14 VFFV, 15 FVVV, 16 VVFV) — **à valider**. GEIPI
  spécialité : réponses attendues et points **à valider**.
- **Anglais Advance** : le **corrigé officiel se trompe à partir de la
  question 45** (la grille ne correspond plus aux questions) — les clés du
  référentiel sont retenues ; les copies notées avec l'ancien corrigé
  seraient à recorriger. La proposition E « No correct answer » a été
  rétablie aux questions 45 à 55 et 58 ; aux questions 56, 57, 59 et 60, le
  sujet lui-même la place en d) (à trancher).
- **Anglais Avenir** : pas de corrigé transmis ; les 45 clés confrontées une à
  une au sujet. Article en paragraphes numérotés (questions 41, 43, 44).
- **Anglais Puissance Alpha** : sujet sans corrigé, **clés établies le
  27/11/2026, à valider**. Textes en paragraphes numérotés ; la question 22
  renvoie au « paragraph 3 » (le sujet disait « line 6 »).

### Méthode de transcription (valable pour tous les concours)

Les PDF de maths et de sciences ont souvent une couche texte, mais la **notation
2D ne survit pas à l'extraction brute** (racines, fractions, exposants aplatis).
La méthode qui a marché : rendre chaque page en PNG avec **poppler `pdftoppm`**
(binaire installé dans le dossier temporaire de session depuis
`oschwartz10612/poppler-windows`), puis **transcrire visuellement** page par page
avec la notation de l'application (`^` exposant, `_` indice, `Σ_(...)^(...)`,
`√(...)`). Les bonnes réponses sont assignées par index depuis les corrigés
officiels. Les questions dont la compréhension dépend d'une figure portent
`⚠ FIGURE REQUISE` ou sont écartées.

### GEIPI Polytech

**QCM de maths 2023–2026 importé le 04/08/2026** : 115 questions, 33 exercices,
publiées, `origine=extraite`. (Une ancienne version du README le classait parmi
les concours non importés ; c'est corrigé.)

- Périmètre : **le QCM de maths seulement**. Les épreuves maths-problèmes, NSI,
  PC, SI, SVT sont rédactionnelles (type `redaction`, V2).
- Modélisation retenue, dite **« option B »** : chaque affirmation = une question
  `choix_unique` à deux propositions « Vrai »/« Faux », notée indépendamment ;
  les affirmations d'un même exercice sont réunies dans un **bloc** (tiré entier,
  §2.2). Préférée à un `vrai_faux` multi-propositions pour que le barème +1/−1
  s'applique **par affirmation** — un `vrai_faux` score « tout ou rien » sur
  l'exercice entier.
- Barème GEIPI : **+1 / −1 / 0**. Le plancher par exercice de GEIPI (le total
  d'un exercice ne descend jamais sous 0) **n'est pas exprimable dans le modèle**
  — écart assumé.
- **À confirmer :** l'année **2024** vient d'un `QCM-Correction-V1.pdf` qui ne
  porte aucune année en interne ; attribuée à 2024 par élimination.

**Sciences GEIPI — QCM dérivés (08/2026)** : les épreuves NSI / PC / SI / SVT
sont des problèmes rédigés à réponse libre (« Document réponses »), donc
inimportables telles quelles. L'utilisateur a choisi d'en **dériver des QCM
inédits** : **97 questions Vrai/Faux rédigées** (`origine=manuelle`), inspirées
des thèmes réels de chaque annale, en relecture, dans quatre nouvelles épreuves
— Physique-Chimie 30, SVT 23, NSI 24, Sciences de l'ingénieur 20, réparties sur
2023–2026. Script `scripts/importer-geipi-sciences.mjs`. **Ce ne sont pas les
annales originales** mais de l'entraînement dérivé. Un vrai type « exercice
rédactionnel » reste à développer (V2) pour charger les problèmes d'origine.

### Concours Avenir

Importé le **27/08/2026**. Total de l'épreuve Avenir : **Anglais 90,
Mathématiques 171, Physique 120, NSI 80, SI 74, SVT 75**.

- Les trois sujets de maths (A 2026, A 2025, B 2025) sont regroupés sous **une
  seule épreuve « Mathématiques »** : à la demande de l'utilisateur, pas de
  distinction A/B, pas d'année dans les libellés ni les commentaires. L'année ne
  subsiste que dans le badge « Avenir 20xx » de la liste de relecture (colonne
  `annales.annee`, `NOT NULL`, partagée avec l'anglais) et dans le texte de
  certains énoncés, où elle est légitime.
- L'épreuve « Sciences A » a été **éclatée en quatre épreuves** par discipline
  (Physique, NSI, SI, SVT) ; les **20 questions dépendant d'une figure ont été
  supprimées**.
- Scripts : `scripts/importer-avenir-maths.mjs`,
  `scripts/importer-avenir-sciences.mjs` (idempotents, relisent les JSON de
  transcription).
- Barème Avenir : +1 / −1 / 0.
- **Advance maths reste non importé** : PDF scannés, OCR impossible ici.

### ACCÈS

- **Anglais (08/2026) : 274 questions** Vrai/Faux à 4 items, importées en
  relecture depuis 5 PDF (cahiers 2021–2024 + annale 2025). Deux parseurs,
  parce que les formats diffèrent : `scripts/parser-acces-anglais.mjs` (annale
  2025, « VRAI FAUX + 4 items ») et `scripts/parser-acces-anglais-cahier.mjs`
  (cahiers, « ■■ Question N / A) B) C) D) » + « Tableau des bonnes réponses »).
  Import : `scripts/importer-acces-anglais.mjs`. Répartition : 2021 = 40,
  2022 = 50, 2023 = 50, 2024 = 75, 2025 = 59. Grammaire et compréhension écrite
  (le passage est inclus dans l'énoncé).
  - **10 anciennes questions d'anglais** (2025, Q1–Q10) font doublon avec cette
    relecture mais **ont été jouées en session** → non supprimables (clé
    étrangère `session_questions`). À retirer manuellement si besoin.
- **Maths** (« Raisonnement logique et mathématiques ») : complètes. Les manques
  sont les questions à figure, volontairement écartées.
  - **Décalage d'un an des cahiers** : un « Cahier d'entraînement ACCÈS AAAA »
    contient le concours **AAAA−1**. Donc cahier-2022 = concours 2021, etc., et
    seul le **cahier-2021 = concours 2020** était absent de la base. Ses 10
    questions (5 logique, 5 mathématique) ont été importées en relecture sous une
    **annale 2020** (`scripts/importer-acces-maths-2020.mjs`). Le problème
    Q11–Q15 (plan d'un terrain) n'est pas importé : figure essentielle.

### Puissance Alpha

Commencé le **04/08/2026**.

- **Droits :** chaque PDF porte « © {année} Puissance Alpha — toute utilisation
  même partielle dans un cadre autre que Puissance Alpha est interdite
  (art. L111-1 CPI) ». L'utilisateur a **explicitement confirmé disposer des
  droits de reproduction** — **à documenter par écrit avant toute mise en ligne
  publique** (§8.9), comme pour Avenir.
- **Filières séparées** : « Mathématiques – QCM (générale) » et
  « Mathématiques – QCM (technologique) » sont deux épreuves distinctes. Barème
  officiel **+1 / −0,5 / 0**.
- **Choix d'import « partiel fiable » (option A)** : n'importer que les
  affirmations reconstruites **sans ambiguïté** depuis sujet + corrigé, écarter
  et lister le reste. Modélisation option B comme GEIPI. Tout en relecture, vu la
  source dégradée.
- Maths : 2024 technologique (24 affirmations gardées sur 36), puis maths
  générale complétées (124 questions en base, par saisie XLSX lors de sessions
  ultérieures).
- **Sciences appliquées, filière générale (08/2026)**, séparées en trois
  épreuves — « NSI – QCM (générale) », « SVT – QCM (générale) »,
  « Physique-Chimie – QCM (générale) » ; SI non importé (hors demande). Script
  `scripts/importer-pa-sciences.mjs`. **Total 125 questions en relecture**
  (NSI 33, SVT 51, Physique-Chimie 41) :
  - **2025 générale** (couche texte exploitable) : NSI 23, SVT 36,
    Physique-Chimie 22 = 81. Le tronc commun est réparti par thème (IA → NSI,
    drépanocytose et climat → SVT, réseau électrique et ozone → Physique).
  - **2022 générale** (sciences en images, donc rendu poppler + transcription) :
    NSI 10, SVT 15, Physique-Chimie 19 = 44. Beaucoup d'affirmations écartées
    (graphes, montages, profils sismiques, courbes de titrage, photos MET).
    Pièges des corrigés 2022 : **les corrigés NSI ne couvrent pas les exercices
    1 à 3**, la physique commence à l'exercice 22, et le **corrigé SVT de
    l'exercice 19 (sauge) est un copier-coller erroné de l'exercice 20** → ex. 19
    non importé.
  - 2024 technologique : parties STI2D/STAV/STL, hors périmètre de la demande.
- **Bloqué :** le **QCM de maths 2022 et 2025 filière générale** est
  **entièrement en images**, sujet comme corrigé (le texte n'extrait que les
  titres d'exercices). À reprendre avec un OCR, ou depuis une transcription
  fournie par l'utilisateur (§8.9).

### SÉSAME

En base : « SESAME – Raisonnement & compétences (aptitudes numériques) —
entraînement » (60 questions, antérieure, non touchée), plus deux épreuves
créées en **08/2026** sous l'**annale 2026** (concours blanc 2025-2026), type
`choix_unique`, en relecture : **« Enjeux contemporains » (40)** et
**« Français » (40)**. Script `scripts/importer-sesame-qcm.mjs`.

**Les corrigés ne sont pas fournis dans les PDF.** L'utilisateur a choisi « je
détermine les réponses » et « ignorer les scannés » : les réponses ont donc été
**déterminées automatiquement**, et `commentaire_extraction` le signale
(« RÉPONSE DÉTERMINÉE AUTOMATIQUEMENT … À VÉRIFIER »).

- **Français** : grammaire, orthographe, vocabulaire, littérature → réponses
  fiables car objectives. Sauf **Q17** (pluriels composés, réforme de 1990 :
  plusieurs formes acceptables) et **Q20** (deux phrases correctes), ambiguës.
- **Enjeux contemporains** (actualité, 38 questions restantes) : **réponses peu
  fiables**, marquées « ⚠ à confirmer en priorité » pour Q1, Q5, Q22, Q23, Q25,
  Q26, Q29, Q37. Deux questions défectueuses (Q34 Nobel de littérature 2024 et
  Q35 Emmy 2025 — la bonne réponse était absente des options) ont été
  **supprimées** à la demande de l'utilisateur.

Note technique : la table `epreuves` utilise **`ordre_affichage`**, pas `ordre`.

---

## 4. Pièges techniques déjà payés

- **Supprimer des lignes avec `.in("id", [des centaines d'UUID])` dépasse la
  limite d'URL de PostgREST et échoue en silence** — d'où une accumulation de
  doublons. Supprimer par lots de 100 au plus, ou par `.eq(colonne, …)`.
- **Une question déjà jouée n'est pas supprimable** : `session_questions` la
  référence.
- **Une copie de concours blanc retient l'identifiant de la proposition
  cochée** (`passage_reponses.reponse.reponseId`), sans clé étrangère. Jusqu'au
  27/11/2026, l'import concours blancs supprimait et recréait les propositions :
  un réimport après une session détachait silencieusement les copies de leurs
  réponses (les points déjà calculés restaient, mais plus moyen de dire quelle
  réponse l'élève avait cochée). L'import met désormais à jour en place, rang
  par rang. Pour compléter une session passée, préférer
  `scripts/enrichir-referentiel-sesame.mjs`, qui vérifie aussi les copies
  orphelines.
- **`next dev` ne type-checke pas** : voir la règle 1 de [`CLAUDE.md`](../CLAUDE.md).
- **Aucun contrôle local du SQL** : voir la règle 3 de [`CLAUDE.md`](../CLAUDE.md),
  avec le piège des `$$` et de `String.replace()`.
- **Le rendu d'images de PDF n'est pas disponible par défaut** sur cette machine :
  il faut installer poppler dans le dossier temporaire de session. (En session
  cloud, `pdftoppm` est présent.)
- **@react-pdf : un bloc insécable (`wrap={false}`) dans un bloc sécable fait
  superposer le texte en bas de page.** Rendre insécable la carte entière.
- **Polices du PDF** : la version « latin » de Rubik n'a ni flèches, ni grec,
  ni opérateurs (√, ≤, ℝ) — repli sur Noto Sans Math ; exposants, indices et
  « ≠ » restent mal rendus par les deux et sont réécrits par `pourPdf`
  (u(n+1), x^(-1)). Les fichiers sont lus sur disque au rendu : ils doivent
  figurer dans `outputFileTracingIncludes` (`next.config.ts`), sinon Vercel ne
  les déploie pas.
- **Un CSV sans BOM UTF-8 est lu en Latin-1 par SheetJS** : accents abîmés à
  l'import (« RÃ©soudre »). Les XLSX ne sont pas touchés. Non corrigé.
- **JSX : l'espace en bord de ligne disparaît.** « seuls les{" "}↵{n} premiers »
  s'affichait « 8premiers » ; un texte qui suit une expression à la ligne perd
  aussi son espace (« ensemble.Tu »). Écrire une phrase qui mêle texte et
  valeurs dans **une seule chaîne** (gabarit `` `…${n}…` ``) et la vérifier à
  l'écran.
- **Turbopack garde en cache les routes d'aperçu supprimées** (`.next/dev`) :
  `next dev` plante ensuite (« Failed to write app endpoint /auth/zz-… »).
  Supprimer `.next/dev` avant de relancer.
- **En session cloud, `next build` échoue parfois sur `next/font/google`**
  (« queries have exactly one entry ») : c'est le téléchargement de la police ;
  relancer le build.
- **Modules purs de `src/lib`** : un import de valeur entre deux modules avec
  l'extension `.ts` casse `tsc`, sans extension il casse `node --test`. Mettre
  la logique pure partagée dans le même module (ex. `PROGRAMME` dans
  `bilan-cb.ts`), ou ne s'importer qu'en `import type`.
- **`passage_reponses.statut = 'a_corriger'` ne veut pas dire « en attente »** :
  la réponse garde ce statut une fois notée. « En attente » = `points is null`.
- **PostgREST, deux clés étrangères vers `users`** (ex. `comptes_rendus`) :
  l'embed `users(…)` est ambigu (PGRST201) ; nommer la clé,
  `users!comptes_rendus_auteur_id_fkey(prenom, nom)`.
- **Fichiers volumineux venant du navigateur** (photos) : jamais par une Server
  Action (4,5 Mo maximum sur Vercel) — URL de dépôt signée à usage unique,
  vérifiée côté serveur avant et après.

---

## 5. Points juridiques et produit en suspens

- **Documenter par écrit les droits de reproduction** obtenus auprès des
  concours (Puissance Alpha et Avenir au minimum) **avant toute publication
  publique** de leurs questions — §8.9 des specs du socle.
- **Concours blancs ingénieurs de Noël — à valider par la responsable** : clés
  d'anglais Puissance Alpha et de maths Puissance Alpha (ex. 13 à 16), réponses
  attendues de la spécialité GEIPI, recorrection éventuelle de l'anglais
  Advance, « No correct answer » en d) aux questions 56, 57, 59, 60 d'Advance ;
  test de la photo depuis un vrai téléphone (GEIPI).
- **Copies restées « en cours »** : un élève qui ferme l'onglet avant
  l'échéance et ne revient jamais laisse une copie « en cours », que le bilan
  compte absente alors qu'elle porte des réponses. À ramasser à la génération
  des bilans (proposé, non fait).
- **Fiches de chapitre** (`fiches-chapitre.ts`) : à faire relire par un
  enseignant ; non branchées dans le bilan.
- **GEIPI tout en QCM ?** Demande d'une testeuse (supprimer la copie
  manuscrite) : décision de la responsable en attente.
- **Maths Puissance Alpha, question 12** (maths expertes) : laissée telle
  quelle, elle fait partie des exercices au choix ; mention éventuelle à
  décider.
- **Autodiagnostic des fautes par l'élève** dans la copie corrigée : proposé,
  non retenu à ce jour.
- **Vérifier en relecture** toutes les réponses déterminées automatiquement, en
  priorité celles d'« Enjeux contemporains » de SÉSAME.
- La liste complète de ce qui reste avant une vraie mise en production est dans
  le README, section « À faire avant une mise en production réelle ».
