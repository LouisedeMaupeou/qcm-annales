/**
 * Fiches « marche à suivre » par chapitre du programme de terminale, pour le
 * plan de travail du bilan (retour de test de Noël 2026, ingénieurs).
 *
 * Une fiche par chapitre de `PROGRAMME` (bilan-cb.ts), sous le même libellé :
 * ce qu'il faut savoir, une méthode en étapes, le piège, un plan, et un test
 * pour savoir si c'est acquis. Écrites une fois, elles valent pour tout élève
 * dont c'est un chapitre prioritaire ; le nombre de fautes et les concours
 * viennent de ses copies.
 *
 * Décision de la responsable (30/11/2026) : les fiches vivent dans le code et
 * se modifient ici. Brouillons à faire relire par un enseignant avant d'être
 * affichés aux familles.
 *
 * Notation : texte brut avec exposants et indices Unicode, lisibles à l'écran
 * comme dans le PDF.
 */

export type FicheChapitre = {
  /** Formules, règles, définitions : ce qu'il faut savoir par cœur. */
  savoir: string[];
  /** Étapes numérotées, dans l'ordre où on les applique. */
  methode: string[];
  /** L'erreur la plus fréquente sur ce chapitre. */
  piege: string;
  /** Combien de temps, à quel rythme. */
  plan: string;
  /** Un exercice court et chronométré : réussi, le chapitre est acquis. */
  test: string;
};

export const FICHES_CHAPITRE: Record<string, FicheChapitre> = {
  // --- Mathématiques ---------------------------------------------------------
  "Calcul et équations": {
    savoir: [
      "Puissances : aᵐ × aⁿ = aᵐ⁺ⁿ ; (aᵐ)ⁿ = aᵐⁿ ; a⁻ⁿ = 1/aⁿ ; aᵐ/aⁿ = aᵐ⁻ⁿ.",
      "Identités remarquables : (a + b)² = a² + 2ab + b² ; (a − b)² = a² − 2ab + b² ; (a + b)(a − b) = a² − b².",
      "Racines : √(ab) = √a × √b ; pour enlever une racine au dénominateur, multiplier par la quantité conjuguée.",
      "Second degré : Δ = b² − 4ac ; racines (−b ± √Δ)/(2a) ; le trinôme a le signe de a à l'extérieur des racines.",
      "Inéquations : multiplier ou diviser par un nombre négatif change le sens ; |x − a| < r ⇔ a − r < x < a + r.",
    ],
    methode: [
      "Simplifier l'expression (factoriser, réduire au même dénominateur) avant de calculer.",
      "Écrire une seule transformation par ligne.",
      "Pour une inéquation, faire un tableau de signes.",
      "Vérifier le résultat en remplaçant x par une valeur simple.",
    ],
    piege: "(a + b)² écrit a² + b², et une solution perdue en simplifiant par x sans vérifier que x ≠ 0.",
    plan: "15 minutes de calcul sans calculatrice chaque jour pendant deux semaines.",
    test: "20 calculs (puissances, fractions, développements, second degré) en 20 minutes, une erreur au plus.",
  },
  Suites: {
    savoir: [
      "Arithmétique : uₙ = u₀ + n r ; somme = nombre de termes × (premier + dernier)/2.",
      "Géométrique : uₙ = u₀ × qⁿ ; somme = premier terme × (1 − q^(nombre de termes))/(1 − q).",
      "Récurrence uₙ₊₁ = a uₙ + b (a ≠ 1) : le point fixe ℓ = b/(1 − a), et vₙ = uₙ − ℓ est géométrique de raison a.",
      "Limites : qⁿ → 0 si |q| < 1, qⁿ → +∞ si q > 1 ; une suite croissante et majorée converge.",
      "Sens de variation : signe de uₙ₊₁ − uₙ.",
    ],
    methode: [
      "Reconnaître le type de suite : arithmétique, géométrique ou récurrente.",
      "Calculer u₀, u₁, u₂ pour voir le comportement.",
      "Pour uₙ₊₁ = a uₙ + b : chercher ℓ, poser vₙ = uₙ − ℓ, montrer que vₙ est géométrique, revenir à uₙ.",
      "Vérifier la formule obtenue sur u₀ et u₁.",
    ],
    piege: "Se tromper dans le nombre de termes d'une somme : de u_p à uₙ, il y en a n − p + 1.",
    plan: "Un exercice type par jour pendant dix jours, en commençant par les suites récurrentes uₙ₊₁ = a uₙ + b.",
    test: "Pour uₙ₊₁ = 3uₙ + 1 et u₀ = 0 : trouver la suite géométrique associée et l'expression de uₙ en 5 minutes.",
  },
  Limites: {
    savoir: [
      "Formes indéterminées : ∞ − ∞, ∞/∞, 0 × ∞, 0/0.",
      "Polynôme ou fraction rationnelle en ±∞ : factoriser par le terme de plus haut degré.",
      "Croissances comparées : eˣ/xⁿ → +∞ et xⁿe⁻ˣ → 0 en +∞ ; ln x/x → 0 en +∞ ; x ln x → 0 en 0.",
      "Racines : multiplier par la quantité conjuguée.",
      "Comparaison et gendarmes : si uₙ ≤ vₙ ≤ wₙ et uₙ, wₙ → ℓ, alors vₙ → ℓ.",
    ],
    methode: [
      "Tenter le calcul direct.",
      "S'il donne une forme indéterminée, la nommer.",
      "Lever l'indétermination : terme dominant, conjugué, ou croissances comparées.",
      "Pour une limite en un point, préciser 0⁺ ou 0⁻ au dénominateur.",
    ],
    piege: "Conclure sur une forme indéterminée sans la lever, et oublier le signe d'un dénominateur qui tend vers 0.",
    plan: "Cinq limites par jour pendant deux semaines, en mélangeant les types.",
    test: "10 limites (fractions, exponentielles, logarithmes, racines) en 15 minutes, sans erreur.",
  },
  "Dérivation et convexité": {
    savoir: [
      "Dérivées composées : (eᵘ)' = u'eᵘ ; (ln u)' = u'/u ; (√u)' = u'/(2√u) ; (uⁿ)' = n u' uⁿ⁻¹.",
      "Produit et quotient : (uv)' = u'v + uv' ; (u/v)' = (u'v − uv')/v².",
      "Tangente en a : y = f'(a)(x − a) + f(a).",
      "Variations : f croissante là où f' ≥ 0.",
      "Convexité : f convexe ⇔ f' croissante ⇔ f'' ≥ 0 ; point d'inflexion là où f'' change de signe.",
    ],
    methode: [
      "Calculer f' au brouillon avant de lire les propositions.",
      "Factoriser f' pour étudier son signe.",
      "Vérifier sur une valeur simple (x = 0 ou x = 1).",
      "Pour la convexité, étudier le signe de f'', pas celui de f'.",
    ],
    piege: "Oublier u' dans une dérivée composée, et confondre « croissante » et « convexe ».",
    plan: "Dix dérivées par jour pendant une semaine (composées d'abord), puis un exercice de convexité tous les deux jours.",
    test: "10 dérivées de fonctions composées en 10 minutes, sans erreur.",
  },
  "Fonctions exp et ln": {
    savoir: [
      "eᵃ⁺ᵇ = eᵃ × eᵇ ; e⁻ᵃ = 1/eᵃ ; eˣ > 0 pour tout x.",
      "ln(ab) = ln a + ln b ; ln(a/b) = ln a − ln b ; ln(aⁿ) = n ln a (a, b > 0).",
      "e^(ln x) = x pour x > 0 ; ln(eˣ) = x pour tout x.",
      "ln u n'existe que si u > 0 ; ln x < 0 sur ]0 ; 1[, ln 1 = 0.",
      "eᵘ = eᵛ ⇔ u = v ; ln u < ln v ⇔ 0 < u < v.",
    ],
    methode: [
      "Écrire le domaine de définition d'abord.",
      "Ramener l'équation à eᵘ = eᵛ ou ln u = ln v.",
      "Résoudre l'équation obtenue.",
      "Garder seulement les solutions qui sont dans le domaine.",
    ],
    piege: "Écrire ln(a + b) = ln a + ln b, et oublier la condition u > 0.",
    plan: "Trois équations ou inéquations par jour pendant dix jours, domaine compris.",
    test: "5 équations et inéquations avec exp et ln en 15 minutes, domaine compris, sans erreur.",
  },
  "Probabilités et dénombrement": {
    savoir: [
      "Probabilité conditionnelle : P_A(B) = P(A ∩ B)/P(A).",
      "Probabilités totales : P(B) = P(A ∩ B) + P(Ā ∩ B), lues sur un arbre pondéré.",
      "Indépendance : P(A ∩ B) = P(A) × P(B). Incompatibles (A ∩ B = ∅) n'est pas indépendants.",
      "Loi binomiale : P(X = k) = C(n, k) pᵏ (1 − p)ⁿ⁻ᵏ ; E(X) = np.",
      "Dénombrement : k-uplets nᵏ ; arrangements n!/(n − k)! (ordre compte) ; combinaisons C(n, k) (ordre ne compte pas).",
    ],
    methode: [
      "Nommer les événements avec des lettres.",
      "Faire un arbre pondéré, branches complètes.",
      "Repérer ce qui est demandé : une intersection ou une probabilité conditionnelle.",
      "En dénombrement : se demander si l'ordre compte, et s'il y a répétition.",
    ],
    piege: "Confondre P_A(B) et P(A ∩ B), et utiliser des combinaisons quand l'ordre compte.",
    plan: "Un exercice d'arbre et un exercice de dénombrement tous les deux jours pendant deux semaines.",
    test: "Un exercice complet (arbre, probabilités totales, conditionnelle inverse) en 15 minutes, sans erreur.",
  },
  "Complexes (maths expertes)": {
    savoir: [
      "Forme algébrique z = a + ib ; conjugué z̄ = a − ib ; z z̄ = a² + b².",
      "Module |z| = √(a² + b²) ; |zz'| = |z| |z'| ; arg(zz') = arg z + arg z'.",
      "Forme exponentielle z = r e^(iθ) ; (e^(iθ))ⁿ = e^(inθ).",
      "az² + bz + c = 0 avec Δ < 0 : z = (−b ± i√(−Δ))/(2a).",
      "Géométrie : |z − a| est la distance du point d'affixe z au point d'affixe a.",
    ],
    methode: [
      "Choisir la forme : algébrique pour additionner, exponentielle pour multiplier ou élever à une puissance.",
      "Pour un quotient, multiplier par le conjugué du dénominateur.",
      "Traduire les questions géométriques en modules et arguments.",
    ],
    piege: "Écrire |z + z'| = |z| + |z'|, et oublier l'angle à 2π près.",
    plan: "Un exercice tous les deux jours pendant deux semaines.",
    test: "Mettre 5 complexes sous forme exponentielle et calculer une puissance, en 10 minutes, sans erreur.",
  },
  "Logique et algorithmique": {
    savoir: [
      "Contraposée de « A ⇒ B » : « non B ⇒ non A », équivalente. La réciproque « B ⇒ A » ne l'est pas.",
      "Négations : non (A et B) = (non A) ou (non B) ; non (∀x, P) = ∃x, non P.",
      "Un seul contre-exemple suffit à montrer qu'une affirmation « pour tout » est fausse.",
      "Condition nécessaire, condition suffisante : A ⇒ B se lit « A suffit pour B » et « B est nécessaire pour A ».",
      "Algorithme : faire tourner à la main avec un tableau des variables, ligne par ligne.",
    ],
    methode: [
      "Réécrire l'affirmation avec ⇒, ∀ et ∃.",
      "Chercher un contre-exemple simple avant de démontrer.",
      "Pour un algorithme : tableau des variables, une ligne par tour de boucle.",
    ],
    piege: "Confondre la réciproque et la contraposée.",
    plan: "Cinq affirmations vrai/faux par jour pendant une semaine, avec justification.",
    test: "10 affirmations vrai/faux justifiées en 15 minutes, sans erreur.",
  },
  "Équations différentielles": {
    savoir: [
      "y' = ay : solutions y = C eᵃˣ.",
      "y' = ay + b (a ≠ 0) : solutions y = C eᵃˣ − b/a.",
      "Une condition initiale y(x₀) = y₀ fixe la constante C.",
    ],
    methode: [
      "Mettre l'équation sous la forme y' = ay + b.",
      "Écrire la solution générale.",
      "Utiliser la condition initiale pour trouver C.",
      "Vérifier en dérivant la solution trouvée.",
    ],
    piege: "Oublier le signe moins dans −b/a, ou appliquer la condition initiale avant d'avoir la solution générale.",
    plan: "Un exercice tous les deux jours pendant une semaine.",
    test: "Résoudre 3 équations avec condition initiale en 10 minutes, vérification comprise.",
  },

  // --- Physique-chimie -------------------------------------------------------
  "Mécanique : mouvement et lois de Newton": {
    savoir: [
      "Lancer : a = g ; x(t) = v₀ cos α × t ; z(t) = −½ g t² + v₀ sin α × t + z₀ ; trajectoire parabolique.",
      "Mouvement circulaire uniforme : vitesse tangente, accélération normale a = v²/R vers le centre (repère de Frenet).",
      "Satellites : v = √(GM/r) ; troisième loi de Kepler T²/r³ = 4π²/(GM).",
    ],
    methode: [
      "Définir le système et le référentiel, faire le schéma.",
      "Faire le bilan des forces.",
      "Écrire la deuxième loi de Newton ΣF = m a.",
      "Projeter sur des axes choisis (cartésiens pour un lancer, Frenet pour un cercle), avec leurs sens.",
      "Intégrer avec les conditions initiales : la vitesse, puis la position.",
    ],
    piege: "Le signe d'une projection quand l'axe n'est pas orienté vers le haut, et l'oubli des conditions initiales.",
    plan: "Un exercice complet tous les deux jours pendant deux semaines, en écrivant toujours les cinq étapes.",
    test: "Refaire en entier un exercice de lancer et un de mouvement circulaire, sans regarder le cours.",
  },
  "Acide-base et titrages": {
    savoir: [
      "pH = −log[H₃O⁺] ; acide fort de concentration c : pH = −log c.",
      "Ke = [H₃O⁺][HO⁻] = 10⁻¹⁴ à 25 °C ; Ka = [A⁻][H₃O⁺]/[AH] et pKa = −log Ka.",
      "Prédominance : AH si pH < pKa, A⁻ si pH > pKa.",
      "Équivalence : réactifs en proportions stœchiométriques ; pour un acide et une base 1 : 1, C_a V_a = C_b V_E.",
      "Indicateur coloré : sa zone de virage doit contenir le pH à l'équivalence. Concentration massique C_m = C × M.",
    ],
    methode: [
      "Écrire l'équation de la réaction de titrage.",
      "Écrire la relation à l'équivalence.",
      "Lire V_E sur la courbe (méthode des tangentes ou maximum de la dérivée).",
      "Calculer, en convertissant les mL en L.",
    ],
    piege: "Confondre le volume versé et le volume du mélange, et oublier de convertir les mL.",
    plan: "Un exercice de titrage tous les deux jours pendant deux semaines.",
    test: "Un titrage complet (équation, V_E, concentration, indicateur) en 15 minutes, sans erreur.",
  },
  Ondes: {
    savoir: [
      "v = λ f ; T = 1/f.",
      "Une onde mécanique a besoin d'un milieu matériel ; le son est une onde mécanique longitudinale.",
      "Niveau sonore : L = 10 log(I/I₀), I₀ = 10⁻¹² W·m⁻² ; pour une source qui émet dans toutes les directions, I est proportionnelle à 1/r².",
      "Diffraction : θ = λ/a.",
      "Interférences : en phase si la différence de marche vaut kλ, en opposition si elle vaut (k + ½)λ.",
    ],
    methode: [
      "Identifier la grandeur demandée et la formule qui la relie aux données.",
      "Convertir toutes les données en unités SI (Hz, m, s).",
      "Écrire la relation littérale, puis l'application numérique.",
      "Vérifier l'ordre de grandeur et l'unité du résultat.",
    ],
    piege: "Confondre fréquence et période, et oublier le logarithme dans le niveau sonore.",
    plan: "Un exercice tous les deux jours pendant deux semaines.",
    test: "5 calculs (λ, f, niveau sonore, distance de détection, diffraction) en 15 minutes, sans erreur.",
  },
  Radioactivité: {
    savoir: [
      "Noyau ᴬ_Z X : A nucléons, Z protons ; conservation de A et de Z dans une désintégration.",
      "α : noyau d'hélium ⁴₂He ; β⁻ : électron ; β⁺ : positon ; γ : photon.",
      "Décroissance : N(t) = N₀ e^(−λt) ; demi-vie t½ = ln 2/λ ; activité A = λN.",
      "La désintégration d'un noyau est aléatoire ; seule la population suit la loi.",
    ],
    methode: [
      "Écrire l'équation de désintégration en conservant A et Z.",
      "Pour une durée, écrire N(t)/N₀ puis isoler t avec ln.",
      "Pour un nombre de demi-vies, diviser N₀ par 2 à chaque demi-vie.",
    ],
    piege: "Croire que l'échantillon a disparu après deux demi-vies (il en reste un quart).",
    plan: "Un exercice tous les deux jours pendant une semaine.",
    test: "Une équation de désintégration et un calcul de durée en 10 minutes, sans erreur.",
  },
  "Circuit RC": {
    savoir: [
      "q = C u_C ; i = dq/dt = C du_C/dt.",
      "Constante de temps τ = RC.",
      "Charge : u_C(t) = E(1 − e^(−t/τ)) ; décharge : u_C(t) = E e^(−t/τ).",
      "À t = τ : 63 % de E à la charge ; à 5τ : régime permanent.",
    ],
    methode: [
      "Appliquer la loi des mailles.",
      "Écrire l'équation différentielle en u_C.",
      "Écrire la solution avec la condition initiale.",
      "Lire τ sur la courbe : tangente à l'origine, ou 63 % (37 % pour la décharge).",
    ],
    piege: "Oublier que le courant change de sens à la décharge.",
    plan: "Un exercice tous les deux jours pendant une semaine.",
    test: "Établir l'équation de charge et lire τ sur une courbe en 10 minutes.",
  },

  // --- Anglais -------------------------------------------------------------
  Grammaire: {
    savoir: [
      "Temps : prétérit pour une action datée (ago, last…) ; present perfect pour un bilan ou une durée (for, since) ; présent après when et if pour un futur.",
      "Modaux et tournures : should, had better, would rather + base verbale ; it's high time et I'd rather you + prétérit.",
      "Conditionnels : if + présent / will ; if + prétérit (were) / would ; if + past perfect / would have.",
      "Verbe + to ou + -ing : stop, remember, regret, go on changent de sens.",
      "Relatifs et quantifieurs : which, who, whom, whose ; most of which ; much / many, few / little.",
    ],
    methode: [
      "Lire toute la phrase avant les propositions.",
      "Repérer l'indice qui commande la lacune : marqueur de temps, auxiliaire, préposition, nom dénombrable ou non.",
      "Éliminer les formes grammaticalement impossibles.",
      "Relire la phrase complétée.",
    ],
    piege: "Choisir la forme qui « sonne bien » sans avoir repéré l'indice.",
    plan: "15 minutes par jour pendant deux semaines : un point par jour (règle + 10 phrases), puis la partie grammaire d'un sujet.",
    test: "La partie grammaire d'un sujet : 70 % de réponses justes, en ne répondant qu'aux questions dont tu es sûr.",
  },
  "Compréhension écrite": {
    savoir: [
      "Une réponse juste est écrite dans le texte, ou s'en déduit directement ; une réponse plausible mais absente du texte est fausse.",
      "Questions « NOT mentioned » : chercher la seule proposition absente du texte.",
      "Vocabulaire en contexte : le sens d'un mot se lit dans sa phrase, pas dans le dictionnaire.",
      "Repérer les mots de liaison (however, although, therefore) : ils portent l'opinion de l'auteur.",
    ],
    methode: [
      "Lire les questions avant le texte.",
      "Lire le texte en entier une fois, sans s'arrêter.",
      "Pour chaque question, retrouver le passage précis qui y répond.",
      "Éliminer les propositions vraies en général mais absentes du texte.",
    ],
    piege: "Répondre avec ses propres connaissances au lieu de ce que dit le texte.",
    plan: "Un texte avec ses questions tous les deux jours pendant deux semaines, en chronométrant.",
    test: "Un texte de 600 mots et 8 questions en 15 minutes : 6 réponses justes au moins.",
  },
  Vocabulaire: {
    savoir: [
      "Collocations : make a decision, do homework, take a break, pay attention.",
      "Faux amis : actually (en fait), eventually (finalement), sensible (raisonnable), library (bibliothèque).",
      "Mots de liaison : although + proposition, despite + nom ; however, whereas.",
      "Prépositions : depend on, interested in, good at, prior to.",
      "Phrasal verbs fréquents : turn out, find out, give up, look down on, tell off.",
    ],
    methode: [
      "Lire la phrase entière pour en saisir le sens.",
      "Repérer ce que la lacune demande : nom, verbe, adjectif, préposition.",
      "Éliminer les mots qui ne vont pas avec les mots voisins (collocation, préposition).",
    ],
    piege: "Se fier à un mot qui ressemble au français.",
    plan: "Dix mots ou expressions par jour pendant deux semaines, revus le lendemain et la semaine suivante.",
    test: "20 phrases à trou de vocabulaire en 10 minutes : 16 justes au moins.",
  },
};
