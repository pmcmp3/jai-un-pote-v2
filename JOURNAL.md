# JOURNAL — « J'ai un pote v2 »

L'historique des décisions, dans l'ordre où elles ont été prises, avec les mots de l'artiste.
**L'état actuel du jeu est dans `CLAUDE.md`** ; ce journal ne sert qu'à savoir *pourquoi*
une décision a été prise. Les valeurs citées ici sont celles du moment : `public/config.js` et le
code font foi. Ce qui suit a été déplacé tel quel de l'ancien `CLAUDE.md` le 9 octobre 2026.
Pour ajouter une entrée : une section datée en bas, et mettre à jour `CLAUDE.md` en remplaçant la
ligne concernée (jamais en y empilant un compte rendu).

## Décisions du 19 septembre 2026 (plan accepté tel quel : « exécute le plan »)

- **D1** Projet autonome frère du dépôt du premier jeu, son propre dépôt GitHub.
- **D2** Adresse : `pote.la-ville-est-belle-pmc.fr` (CNAME à poser chez OVH par l'artiste,
  puis `outils/brancher-domaine.sh`). En attendant : l'adresse github.io.
- **D3** Nouveau projet Supabase ; ligues et membres copiés, **pas les scores**.
- **D4** **Portrait conservé** : caméra de profil, joueur à gauche (30 % → 25 % avec la vitesse),
  alerte « ! » au bord droit pour ce qui arrive hors champ.
- **D5** Gestes : **tap = saut, appui maintenu = saut plus haut, re-tap en l'air = double saut**
  (revu le 20 septembre 2026), swipe bas = roue arrière, swipe latéral ignoré.
- **D6** **Pièces sur deux hauteurs** : au sol, ou en l'air de part et d'autre d'un obstacle
  (elles dessinent le geste à faire).
- **D7** Traversants (tracteur ; la poule lancée du fond est devenue la poule JETÉE de face le 27 septembre 2026) : ils arrivent **du fond** et coupent la route ;
  armement sur le passage du joueur inchangé.

## Retours téléphone du 20 septembre 2026 (première vraie partie)

Mis en place : saut à trois étages (tap, appui maintenu, double saut ; plus de barre d'élan),
obstacles et animaux plus gros, voitures énormes, écarts calculés sur la physique du saut
(jamais de paquet d'obstacles, jamais de ligne droite vide), pièces sur DEUX hauteurs seulement
et trois fois moins nombreuses, pièce rouge devenue pièce dorée qui brille, brique de lait qui
tourne, potes rachetables après le dernier palier, bestiaire « qui tu vas croiser » au départ,
menu réduit à trois réglages + roller, chargement 5 s → 1,8 s, HUD sans bandeau ni barre,
« terminé ! » plus petit, soleil qui traverse le ciel, couleurs saturées en permanence, panneaux
sans département et jamais deux à la fois, jambes du cycliste rattachées, roue arrière au swipe
vers le bas, carte de mort qui met CONTINUER en avant.

## Retours téléphone du 20 septembre 2026, SOIR (deuxième passe)

Sept renversements, tous demandés :

1. **Boîtes de collision réelles.** Un obstacle n'est plus jugé au passage du centre du vélo
   contre un seuil FIXE par famille de saut, mais par recouvrement des boîtes (`rows.KINDS`,
   `VELO_DEMI`, `MARGE_H`) : « je me suis pris un mouton mais je me le suis pas pris », « j'ai
   sauté par-dessus le paysan et je me le suis pris ». Le seuil d'une espèce, c'est sa hauteur.
2. **La famille de saut est CALCULÉE** (`familleDe`, rows.js) : on intègre les trois arcs et on
   retient le plus petit qui reste au-dessus de l'obstacle pendant tout le franchissement.
   ⚠️ Le pire cas est la vitesse MINIMALE (un obstacle est long en RANGÉES : plus on roule
   lentement, plus on reste longtemps dessus). Règle de lisibilité par-dessus : **tout ce qui
   roule est au double saut** (`plancher`). Résultat : petits animaux = tap, gros animaux et
   fermier = appui tenu, véhicules = double saut — exactement les trois familles du bestiaire.
3. **Les pièces dessinent le geste** : plus de tirage, on pose l'ARC du saut au-dessus de chaque
   obstacle, une pièce toutes les `ESPACEMENT` (= 2) rangées, à hauteur du buste ; traînées au
   sol sur les lignes droites. **Une seule taille** (`PIECE_R`), la grosse dorée exactement ×1,6.
4. **Les HALLES** (`solAt`, `HALLE_*`, `scene.drawHalle`) : toutes les ~40 s une rampe monte à
   4,2 u, un plancher file en l'air couvert de pièces, une rampe redescend. ⚠️ **Le sol du jeu
   n'est plus toujours 0** — joueur, potes et simulation comparent tout à `rows.solAt(v)`.
5. **Voiture en sens inverse** (`contresens`) : elle roule sur la route vers le joueur, armée
   comme une traversée. Sa fenêtre de franchissement compte les DEUX vitesses.
6. **Tout est à l'échelle, 1 unité ≈ 1 mètre** : villageois 1,75 u (0,78 avant), étage de maison
   2,9 (1,0), voiture 3,9 × 1,55, poteau électrique 8, lampadaire 6,5, arbres 5 à 9. C'était ça,
   « les perspectives ça va pas du tout » et « les vaches sont plus grosses que les voitures ».
7. **Rendu et DA** : brique de lait en VRAIE rotation 3D (`scene.drawBoxR` — réduire la largeur
   au cosinus ne pouvait pas marcher), mouton qui fait un 360, bête percutée qui bascule
   (`drawStaticTombe`), panneau « ! » qui ne déborde plus de l'écran, HUD sans contour noir
   (texte blanc + ombre 25 %), bandeaux et bestiaire en carte blanche à bord noir avec onglet
   rouge de travers, bestiaire en 10 s une famille à la fois, « +40 PTS » en doré. Boue supprimée.

## Troisième passe du 20 septembre 2026 (nuit)

⚠️ **BUG DU CANVAS PENCHÉ, et pourquoi il faut s'en souvenir.** Tout le jeu s'affichait de
travers, définitivement, après quelques secondes. Cause : `drawStaticTombe` redessine la bête
percutée à une rangée **décimale** (elle recule en basculant), et le chat, le chien et la
voiture choisissaient leur couleur par `tableau[Math.abs(r) % 3]`. Index fractionnaire →
`undefined` → `parseColor` lève → l'exception tombe au milieu du `ctx.save()` + `ctx.rotate()`
de la bascule → la rotation n'est jamais rendue → **toutes les images suivantes sont peintes
par-dessus**. Trois corrections, à garder :
1. les couleurs se choisissent sur un index ENTIER (`Math.abs(Math.round(r))`) ;
2. `parseColor` rend du gris plutôt que de lever ;
3. `render()` **repart d'une matrice propre à chaque image** et chaque objet est dessiné dans
   un `try/catch` qui remet la matrice — un objet qui plante ne peut plus salir le reste.
⚠️ Ne jamais supposer qu'un index de tableau dérivé d'une position est entier.

Le reste de la passe : **saut plus sec** (pesanteur 25 → 60, apex 2,50 / 4,44 / 5,97, 0,58 s
en l'air pour un tap contre 0,75 — « on flotte, on a l'impression d'être sur la lune »), toutes
les tailles **recalées ensemble** pour que les trois familles gardent au moins 45 ms de marge
au pire cas (vitesse minimale), **voiture MONTABLE** (2,8 u, couleur unique crème, on peut se
poser sur son toit — `rows.toitSous`), **grosse pièce dorée retirée**, mouton qui ne tourne
plus, chats plus gros et plus contrastés, **rampe lisse** au lieu d'un escalier, **toit de
halle opaque** (`drawBox` peint désormais la sous-face d'une boîte entièrement au-dessus de la
caméra), cycliste **incliné dans la pente**, plus de voile blanc au turbo, et **deux bourgs
régionaux** : brique et ardoise au Nord (3e tranche), ocre et tuile romaine au Sud (7e).

⏳ **Pas fait** : le système de ligue / points (remis à plus tard par l'artiste).

🗄️ **Ligue de test** : `supabase/ligue-test-v2.sql` + `supabase/MODE-D-EMPLOI-LIGUE-TEST.md`.
Code `TESTV2`, qui est aussi `config.ligueBeta` (menu simplifié + bouton « Laisser un retour »).

## Retours téléphone du 27 septembre 2026 (partie sur iPhone, captures à l'appui)

- **Menu** : l'aperçu du cycliste était ÉCRASÉ par le CSS (canvas 220×200 affiché en 200×120) —
  désormais 240×140 des deux côtés. Libellés Maillot / Chapeau / Engin AU-DESSUS de leurs
  pastilles, plus d'air entre eux. Vrai **cadre de VTT** tracé en tubes (couleur du maillot).
- **Décompte 3-2-1** : ombre portée franche + contour ; le bestiaire n'apparaît qu'APRÈS le
  « GO ! » (les chiffres se peignaient sur sa carte).
- **Tuto : le score ne bouge pas** (ni distance ni pièces).
- **Poule jetée** (`poulejetee`, remplace `poulelancee`) : le fermier attend sur le bas-côté
  du fond, FACE au joueur, `lanceur` rangées après la rangée de croisement, et jette la poule
  qui court vers lui. Mécanique « contresens ». Plus aucun lanceur au fond du décor.
- **Voiture en face** : 3,4 → 2,0 rangées/s, armée 5,5 s avant (alerte « ! » tant que la
  VOITURE est hors écran), et **montable** comme la voiture garée (`toitSous(…, t)`).
- **Pente** : le vélo piquait du nez à la montée (signe inversé) — corrigé, le cycliste part
  en arrière en montant.
- **Halles en deux couches** (`drawHalle(..., "fond" | "devant")`), toit remonté à
  `HALLE_TOIT_AU_DESSUS` = 5,4 u (un double saut ne le traverse plus), enseigne
  « HALLES DU MARCHÉ » suspendue à l'entrée (le bandeau « LES HALLES ! » est supprimé).
  Plus de lampadaire, poteau ni panneau de village sur ou près d'une halle.
- **Lampadaires** effacés à ±3 rangées d'un panneau (`scene.setMasqueDecor`).
- **Modèles triés** : `scene.groupe()` peint les cubes d'un modèle dans l'ordre de la vraie
  géométrie (phares vus à travers la carrosserie, tracteur incohérent). Voitures garées du
  village = le même modèle que la route (`scene.setDessinVoiture`).
- **Boîtes de collision** re-mesurées sur les dessins (`node outils/capture.mjs hitbox`) :
  cochon, vache, chien, mouton, chat abaissés. Choc pendant le turbo lait : la bête est
  renversée avec des étincelles (on croyait à un bug : « j'ai roulé sur une poule »).
- **Nuit** : `nuitDebutS` 95 → 50. **Fin** : sticker rouge « TERMINÉ ! » + une ligne, plus de
  voile blanc. **Bouton « Menu »** sur l'écran de fin (changer de ligue, de cycliste) ; JOUER
  depuis ce menu passe par la même porte que REJOUER.
- `VERSION_COURSE` 7, cache `jp2-v5`.

## Retours du 28 septembre 2026 (« cohérence dans les menus », « le tuto sans difficulté », « repasse des éléments 3D »)

- **Menus** : UNE grammaire partout — carte blanche, bord noir, sticker rouge de travers.
  Ajoutée là où elle manquait : carte de mort (« Tombé ! »), tiroir album (« L'album est
  sorti » / « Dernière étape »), carte du TUTO (qui était la dernière sombre et
  translucide, désormais identique au bestiaire, onglet jaune « BIEN ! »). Icône de volume
  en SVG (plus d'emoji).
- **Tuto sans difficulté** : rien ne fait mal pendant le tuto, aucune traversée n'est armée,
  et la route reste sûre pendant tout le bestiaire qui le suit + 3 s.
- **3D** : voiture refaite (habitacle vitré à montants, toit plat clair, pare-chocs gris fins ;
  plus de bandes noires ni de galerie), taches de la vache plaquées, maisons du Nord refaites
  (pignon à redents CENTRÉ face à la rue, ardoise derrière), maisons groupées/triées, pas
  d'ombre au sol quand on roule sur une halle ou un toit.
- **Galerie** : `node outils/capture.mjs galerie` dessine chaque modèle en grand, à gauche /
  au centre / à droite de la caméra, plus le décor des biomes (`outils/sorties/g*.png`).
  À relancer après toute retouche d'un modèle.
- ⚠️ **À trancher par l'artiste** : le titre du tiroir dit encore « Ajoute l'album à ta
  bibliothèque pour continuer la partie » — c'est précisément la formulation que le
  CLAUDE.md du premier jeu interdit (clause Spotify « compensation … or otherwise »).
  Non modifiée ici sans son accord.

## Retours du 28 septembre 2026, soir (captures iPhone)

- **Toit des voitures garées** : on ne s'y posait jamais — en retombant, les roues passaient
  sous le toit en UNE image, qui devenait un mur. `solSous` cherche désormais le toit avec
  `max(jumpY, prevJumpY)`. Vérifié : `capture.mjs toit` → 1,49 u stable.
- **Descente des halles** : le vélo décollait d'un cheveu à chaque image (inclinaison qui
  clignote). Collage au sol (`player.auSol`, idem potes) tant que la marche fait < 0,35 u.
  Vérifié : `capture.mjs descente` → 0 image en l'air. Les potes s'inclinent aussi.
- **Bandeaux** (turbo lait, nouveau pote, reprise) : l'onglet jaune était VIDE, et le bandeau
  se peignait derrière la carte du bestiaire. Onglet légendé (« BONUS », « NOUVEAU POTE »,
  « REPRISE »), bandeau peint après le bestiaire et sous sa carte.
- **Potes** : ils arrivent et repartent PAR LA ROUTE (ils passaient par le champ du fond,
  donc derrière les panneaux et les lampadaires).
- Vitres des voitures teintées (claires, on croyait voir à travers), ardoise des maisons du
  Nord qui ne traverse plus le pignon.

## Retours du 28 septembre 2026, nuit (« saisons avec neige », « enlève le tuto », « homme ou femme », « simplifie »)

- ⚠️ **Plus de tuto au départ ni de bestiaire.** À la place, un **tuto CONTEXTUEL au
  ralenti** (`CONSEILS`/`conseilStep`, main.js) : la première fois qu'une FAMILLE
  d'obstacle arrive (tap / appui long / double), le monde passe à ×0,06 pile au
  moment du saut, la consigne s'affiche (carte `hud.renderTuto`, onglet « À TOI »),
  le morceau passe dans un passe-bas (`audio.setRalenti`), et le temps ne repart
  que sur le bon geste. L'obstacle expliqué ne fait jamais mal. Famille apprise
  une fois franchie → `localStorage["jp2-appris"]` (effacé par `?neuf`/`?zero`).
- ⚠️ **Deux horloges** : `clock.now()` = le morceau (fin de course, nuit, soleil) ;
  `tMonde()` = le monde (traversées, voitures en face, toits, bêtes tombées), qui
  prend du retard pendant le ralenti (`retardMonde`). Tout ce qui BOUGE sur la
  route doit lire `tMonde()`, sinon il file à pleine vitesse pendant le ralenti.
- **Saisons** (scene.js, `setSaison`/`renderMeteo`) : le morceau est coupé en 4
  saisons dans l'ordre du calendrier, la première tirée par la graine, fondu de
  4 s. Elles ne repeignent QUE le décor et le sol (`modeSaison`, posé autour des
  dessins de `rowDecor` et de `renderGround` hors route) : hiver = sol et dessus
  enneigés + flocons, automne = feuillage roux + feuilles, printemps = arbres en
  fleurs + pétales. Debug : touche **S** ; capture : `node outils/capture.mjs saisons`.
- **Auto-audit** : `node outils/capture.mjs audit` joue les trois familles du tuto
  contextuel (bon geste, obstacle expliqué jamais compté — `__pote.chocs()`
  marque `conseil` sur le choc ignoré), une pause pendant le ralenti, et la perf
  par saison (p95 ≈ 3 ms). Pièges corrigés par l'audit : l'appui long relâchait
  le ralenti au premier dixième d'appui (le ralenti tient désormais jusqu'à la
  pleine hauteur ou au doigt levé) ; mort/fin pendant un conseil laissaient le
  morceau étouffé (`conseilCouper`) ; le fantôme lisait l'horloge du morceau
  (désormais `tMonde()`, enregistrement ET relecture).
- **Homme / femme** : premier réglage du menu « Mon cycliste » (`skin.genre`) ;
  femme = cheveux longs + queue de cheval, jamais de barbe.
- **Décor allégé** : un élément semé par rangée côté route, rien au fond hors
  arbres, poteaux électriques retirés, une seule touffe au premier plan.

## Retours du 29 septembre 2026 (boost de ligue, lien ?9, poules, décor)

- ⚠️ **BOOST DE LIGUE** (idée du manager de Bluefit : « pour faire le meilleur
  score, les fans sont obligés de faire jouer leurs potes ») : chaque AUTRE
  membre de ta ligue qui a fait une course d'au moins `boostLigueDureeS` (30 s)
  te donne +`boostLigueParPote` (10 %) sur TOUS tes points, jusqu'à
  `boostLigueMaxPotes` (20 → ×3). `net.potesActifs` (colonne `duree_s` de
  `ligue_scores`, ajoutée à `schema-v2.sql`), `screens.getBoost`, appliqué dans
  `multiplicateur()` (main.js) et au score parfait affiché. Sticker jaune sous
  JOUER (tap = partager le lien de ligue), bandeau « BOOST ×N » au GO, ligne
  sur l'écran de fin. Pas en sprint (même règle pour tous). `LIGUE_MAX` 6 → 21.
  ⚠️ **Inerte tant que la base Supabase v2 n'existe pas** (`apiBase` vide) :
  l'interface du boost est alors masquée.
- **Lien `?9`** (script en tête d'`index.html`) : tout paramètre NUMÉRIQUE
  (`?9`, `?10`…) vide les caches, désinscrit le service worker, remet le tuto
  au ralenti à zéro, puis recharge l'URL propre (`?ligue=` conservé).
- **Fantôme retiré de l'écran** (la trace est toujours enregistrée et envoyée).
- **Poules ×1,4 et rousses** (contraste sur la neige) — toujours « tap »
  (`node outils/familles.mjs`). `VERSION_COURSE` 8.
- **Arrière-plan encore allégé** : arbres espacés (1/5 près, 1/3 au fond),
  lampadaires 1/12, plus de clôture au premier plan. Ombre du HUD 25 → 50 %.

## Retours du 29 septembre 2026, soir (partie jouée en direct, commande vocale)

- **Ligue DÉMO** : `?demo` (mémorisé, `jp2Demo`, effacé par `?zero`) → ligue
  locale « DEMO », 6 potes fictifs qui ont « joué », boost ×1,6 actif, classement
  de fin fictif (les potes s'étagent SOUS une course terminée : on voit « Tu es
  1er de ta ligue ! »). Rien ne part sur le réseau. Lien à montrer : `?9&demo`.
- **Première visite** (3 octobre 2026) : `?premiere` efface tout (comme `?zero`)
  puis `jp2Demo = "cree"` : ligue démo VIDE. Étape « Ma ligue » = bloc
  « Pourquoi / Comment » (affiché aussi en vrai, tant qu'on n'a pas de ligue) +
  CRÉER MA LIGUE en rouge ; seul dans sa ligue → INVITER en rouge ; en démo,
  Inviter ne partage rien : les 6 potes fictifs « jouent » un par un (1,5 s) et
  le boost monte. Lien à montrer : `?9&premiere`. Parcours : `outils/premiere.mjs`.
- **3 octobre 2026, retours d'iPhone (quatre lots)** :
  - *Menu* : écran de CHARGEMENT plein écran (`#splash`, logo LVEB qui tourne
    en rotateY + flotte, barre dessous) ; ordre du premier passage pseudo →
    CYCLISTE (bouton « Continuer ») → LIGUE (bouton « Jouer »), clé
    `jp2LigueVue` ; ensuite le cycliste est l'accueil. Page ligue : une phrase
    de pourquoi, CRÉER en rouge, « ou », code + Rejoindre, « Jouer sans ligue »
    en petit. Ligue créée : message jaune EN HAUT, code en gros (tap = copie),
    INVITER en gros, peloton en pastilles avec **BOTS** (`BOTS_LIGUE` = 3 :
    toi + Bot 1..3, chaque vrai pote remplace un bot ; en jeu friends.js
    complète aussi avec « bot N »). Bandeau boost : « N potes dans ta ligue ».
    Fin : « Meilleur score · tu peux le battre », code de ligue soulignée
    (tap = copie), liens Album / Menu / @pmc.mp3 sur une ligne.
  - *Messages* : plus de grands bandeaux en course — PASTILLES au-dessus du
    joueur (`pousserPastille`) et pastille jaune « LEA EST LÀ » au-dessus du
    pote qui arrive (friends.js). PROJECTEUR (`projo`, une fois par joueur,
    clés `lait`/`alerte` dans `jp2-conseils-vus`) : monde gelé, écran
    assombri sauf un cercle autour de la brique de lait / du premier triangle,
    tap pour repartir. Le doigt qui tape n'apparaît qu'après le GO et jamais
    par-dessus une consigne. Explication : « 1 tap = 1 saut », « 1 partie =
    1 morceau », « Touche pour continuer » en bas de l'écran.
  - *Gameplay* (VERSION_COURSE 13) : le TRACTEUR ne traverse plus, il roule
    dans le sens du joueur (contresens à vitesse −0,8, long 2,6, h 1,7) ;
    CAR SCOLAIRE Région (`bus`, contresens, 3,6 × 1,9, montable) ; rien en
    face avant 20 s ni dans les 8 dernières secondes ; paquet FINAL (index
    ≥ 5) presque tout roulant ; véhicules d'en face +40 % entre 100 et 150 s ;
    plus de lait dans les 55 dernières secondes ; halle de 156 s retirée.
    Costard et fermier DE FACE en 2D (`personnage2D`, bras pivotant à
    l'épaule). Premier plan nu, sillons adoucis. Joueur idéal : 0 choc.
  - *Bâtiments* : halle 1 = marché, 2 = BOWLING (piste cirée, quilles,
    néons), 3 = GARE (quai, marquise vitrée, rails et TER à quai, couche
    « train »). `rows.typeHalle(d)`. Capture : `capture.mjs batiments`.
- **4 octobre 2026, deuxième série de retours (trois lots)** :
  - *Interface* : écran de chargement avec le cycliste qui pédale sur une route
    qui défile (`renderSplash`/`dessinerCycliste`, main.js), `chargementMinS`
    2,6. Menu CENTRÉ verticalement (`centrerMenu`, var CSS `--centre` animée)
    et qui remonte quand un champ prend le focus (classe `clavier`) ; champs en
    16 px (sinon Safari zoome à l'ouverture du clavier). Étape 1 : titre « Pour
    aller plus loin » au-dessus des champs facultatifs, plus de phrase. Ligue :
    « Plus tes potes jouent… Deviens le meilleur score de ta ligue de potes » ;
    après création : « Ma ligue », code, bandeau jaune SOUS le code
    (`#ligue-statut`), INVITER TES POTES en très gros (icônes 24 px), texte des
    bots ; liens « Mon cycliste · Quitter la ligue » alignés. Explication :
    l'étape 2 sans titre, 4e carte « Monte le son ! » 5 s avec deux klaxons
    (le décompte ne répète plus le rappel : `game.sonAnnonce`). Triangle
    d'alerte : grand et qui TREMBLE 1 s, puis petit et calme
    (`alertesVues`). Pastilles toujours entières dans l'écran. Arrivée : plus
    de texte « ARRIVÉE », damier au sol + drapeaux à damier sur les poteaux.
  - *Physique* : le saut trop tôt du tuto PLANE au-dessus de l'obstacle
    (`conseil.plane`) au lieu d'un double saut automatique. PLAFOND sous le
    toit des halles (`rows.plafondA`, joueur et potes). Les potes refont le
    saut à la même distance de L'OBSTACLE franchi (`refObstacle`/`centreRef`,
    marques `{ id, ref }`), tiennent l'appui exactement comme le joueur
    (`majTenue`), gardent un saut arrivé en l'air (`enAttente`), roulent sur
    les toits (`phys.solSous`). Mesuré (`capture.mjs potesVehicules`,
    IMPARFAIT=1) : ancien code 1-2 véhicules traversés par un pote par course,
    nouveau 0. Difficulté : rachat d'un pote de 5 à 14 pièces entre 60 et
    160 s (`poteRachatPiecesFin`), chaque choc coûte +1 pote passé la moitié
    (`chocPlusUnApres`), `vitesseFinale` 4,4.
  - *Moments de course* (VERSION_COURSE 15) : halles à 30 s (marché), 58 s
    (BOWLING de plain-pied, 0,35 u, toit à 7,4 : la caméra voyait son plancher
    par-dessous ; pistes en perspective, boules, grosses quilles, mur à néons,
    `SANS_DECOR`) et 86 s (gare). CONVOI de 3 cars scolaires à 72 s. MONTAGNE
    de fin −60 → −20 s : bosses en cosinus (`rows.bosseA`, 16 rangs, 1,3 u,
    jamais d'obstacle dessus), zone « montagne » (sapins, rochers, sommets
    proches `setMontagne`). BOUCHON à −15 s : 3 voitures garées tous les 3
    rangs (toit continu), feux de détresse, pièces sur les toits, +6 rangs
    après (un double saut lancé d'un toit vole plus loin). Les simulations
    roulent sur les toits (`rows.toitGare`). Joueur idéal : 0 choc / 30 graines.
- **4 octobre 2026, troisième série (montagne d'hiver, tracteur en face, clavier)**
  — `VERSION_COURSE` 16, SW `jp2-v23` :
  - *Montagne* : déplacée en HIVER (46 → 80 s, `MONTAGNE_DEBUT_S`/`MONTAGNE_FIN_S`),
    collines 5× plus hautes (6,5 u — « qu'on soit quasiment tout en haut de
    l'écran ») : montée 28 rangs, plateau 22, descente, en cosinus
    (`rows.hauteurBosse`). Obstacles permis sur le PLAT seulement
    (`penteAutour`). Route ENNEIGÉE (neige tassée, deux ornières, bas-côtés
    blancs : `routeNeige`). Trois couches (`scene.drawBosse`) : « dos » (le
    terrain derrière la route soulevé jusqu'à `U_DECOR`, mêmes sillons que les
    champs : aucune couture au pied), « dessus » (chaussée), « flanc » (versant
    qui redescend vers la caméra, courbes de niveau). ⚠️ Au-dessus de l'œil de
    la caméra (3,6 u), on voit la route PAR EN DESSOUS : le bord haut du flanc
    suit alors l'AXE de la chaussée, et le flanc est peint AVANT ce qui roule
    (sinon il coupe les roues). Tout ce qui se tient sur la chaussée monte avec
    elle : `scene.avecLift(h, fn)` soulève drawBox/drawBoxR/drawFlat/
    drawShadow/drawDisque, via `surSol()` (main.js) — véhicules inclinés sur la
    pente ; décor des rangées de colline soulevé de `hauteurBosse(r)`. Les
    potes ne projettent plus d'ombre au sol quand ils roulent au-dessus.
  - *Hiver* : CHASSE-NEIGE à la place des véhicules en face dans la montagne
    (`props.drawChasseNeige` : toit plat montable, lame à chevrons,
    gyrophare), gros BONHOMME DE NEIGE à la place des voitures, costards et
    fermiers (2,1 u, saut appuyé), petits bonshommes et SAPIN DE NOËL dans le
    décor (`bonhommeDecor`/`sapinNoel`, hiver ou montagne).
  - *Tracteur* : arrive EN FACE (plus jamais dans notre sens : « beaucoup plus
    difficile à passer ») et est MONTABLE (plancher « double ») — atterrir
    dessus ne coûte plus 3 potes.
  - *Moments* : marché 25 s, gare 88 s, bowling 116 s ; convoi de cars à 100 s ;
    bouchon en voitures blanche, rouge, noire (`props.COULEURS_BOUCHON`).
  - *Fausse alerte après la gare* : le turbo lait (`ouvrirFenetreSure`) écrasait
    des véhicules DÉJÀ ARMÉS — le panneau restait, le véhicule disparaissait.
    Les rangées armées sont conservées. Mesuré : 0 alerte fantôme sur 3 × 110 s
    (`capture.mjs alertes`).
  - *Tuto* : plus d'« appui gratuit » (chaque tap passait pour un appui long :
    saut énorme sur les petites bêtes) ; l'étape « haut » ne réussit que sur
    un vrai appui.
  - *Interface* : logo de chargement fixe ; menu à 50 % d'opacité pendant
    « comment jouer » (`estompe`) ; « ! » du triangle dessiné en formes, centré.
  - *Clavier iOS* : plus AUCUNE animation au focus — la marge qui glissait en
    0,35 s déplaçait le champ pendant que Safari calculait son propre
    défilement (« ça a très, très mal réagi », mieux au deuxième tap). Mise en
    page « clavier » SYNCHRONE (titre, lien album et bouton son masqués, carte
    en haut), overlay calé sur `visualViewport` (hauteur + décalage), champ
    actif ramené en vue dans l'overlay (`montrerChamp`). Vérifié en simulation
    (fenêtre réduite, `premiere.mjs`) ; ⚠️ pas vérifiable sans un vrai iPhone.
- **5 octobre 2026, quatrième série (retours iPhone : pause, plage, jetpack, porte)**
  — `VERSION_COURSE` 17, SW `jp2-v24` :
  - *Pause* : ⚠️ le chien de garde de l'horloge audio tournait PENDANT la pause ;
    `audio.now()` y est gelé exprès, il y voyait une panne et basculait au bout
    d'une seconde sur l'horloge de secours… qui tourne : le monde avançait
    derrière le menu (« le chasse-neige avait continué d'avancer ») et la course
    restait décalée du morceau (« à la fin il y a du vide »). Chien de garde
    coupé pendant toute pause (`!isPaused()`), horloge de secours gelée en
    pause, et `pauseDeriveMax` 25 → 0 : ici le morceau EST le chrono, il repart
    là où la course s'est arrêtée. Mesuré (`capture.mjs pause`) : horloge
    1,97 → 2,00 s pendant 3,5 s de pause.
  - *Montagne* : UNE seule colline (`MONTAGNE_AVANT`/`MONTAGNE_APRES`, le biome
    se referme après sa descente). La CAMÉRA MONTE avec la colline
    (`scene.setLevee`, œil ≥ 2,4 u au-dessus de la chaussée) en gardant le plan
    de la route fixe à l'écran : en haut, on voyait les vélos et le
    chasse-neige PAR EN DESSOUS (« les vélos ne sont pas très bien
    modélisés »). Plateau prolongé en neige jusqu'à u = 70, collines et champs
    lointains enneigés dans la montagne. SKIEUR DE FOND en face
    (`skieur`, `props.drawSkieur`) : le 2e véhicule « en face » du biome, et en
    alternance avec le bonhomme pour les gros obstacles posés — chaque course
    a au moins un chasse-neige, un skieur, un bonhomme (mesuré, 20 graines).
  - *Alertes* : le panneau ne s'allume que `alerteAvanceS` (3 s) avant que le
    véhicule n'entre dans l'écran, et s'éteint dès qu'il y entre.
  - *Pièces* : +20 % de taille (`PIECE_R` 0,36), une pièce tous les 3 rangs
    PARTOUT (`ESPACEMENT` 3, plus d'éclaircissage « une sur deux » qui rendait
    les espacements irréguliers), traînées de 2 pièces : +15 % de pièces,
    +23 % en valeur. PIÈCE DOUBLE (dorée, ×1,45) au sommet de l'arc de chaque
    double saut : compte pour 2 (`row.double`, simulation comprise).
  - *Plage de fin* (`rows.enPlage`, 30 dernières secondes) : coucher de soleil
    (ciel violet/orange, soleil bas, nuit levée aux 4/5), mer jusqu'à
    l'horizon avec vagues et reflet (`scene.mer`), montagnes effacées, sable,
    écume, palmiers, parasols, cabanes de sauveteur pastel (Miami Beach).
  - *Jetpack* : une partie sur cinq (`jetpackUneSur`/`jetpackPartie` : la 3e,
    la 8e…, `?jetpack` pour forcer), posé vers 70 s HORS du générateur (la
    route et le score parfait ne changent pas) ; 10 s de vol, appuyé = on
    monte, relâché = on plane vers le bas ; plafond sous le score ; pièces du
    vol calées sur la hauteur de l'ÉCRAN (`scene.hauteurA`) ; les potes suivent
    la trajectoire exacte du joueur (`phys.trace`, enregistrée du ramassage à
    l'atterrissage seulement). ⚠️ Une course à jetpack peut dépasser le
    « score parfait » affiché.
  - *Porte de conversion, nouvelle échelle* (`niveauPour`, screens.js, précisée
    par l'artiste le soir même) : UNE demande à la fois. Partie 1 : la
    PREMIÈRE porte, CONTINUER comme REJOUER, c'est l'ALBUM ; si l'album est
    déjà ajouté (« si déjà crash »), REJOUER demande l'ABONNEMENT. Partie 2 :
    libre. Partie 3 et suivantes : abonnement tant qu'il n'est pas fait, puis
    libre « ad vitam æternam ». Vérifié dans le vrai jeu, 7 états :
    `node outils/porte-echelle.mjs`. `?neuf` remet les paliers à zéro,
    `?zero`/`?premiere` aussi. L'album = l'EP « La ville est belle », où est
    « J'ai un pote » (`plateformesAlbum`).
  - *Trackers* : événements `porte_vue`, `clic_album` (plateforme), `clic_suivre`,
    `mort_choix`, `continuer`, `rejouer`, `ecouter_album`, `mort`, `course_finie`
    — avec une colonne `details` (jsonb) ajoutée à `supabase/schema-v2.sql`.
    ⚠️ **AUCUN N'EST ENREGISTRÉ AUJOURD'HUI** : `apiBase`/`apiKey` de la v2 sont
    vides (base v2 jamais créée), `net.js` n'envoie donc rien.
  - *Clavier* : carte « Qui es-tu ? » compacte pendant la saisie (marges
    serrées, bouton 40 px) — tient au-dessus du clavier d'un iPhone SE.
  - *Vidéo 9:16* : `node outils/video.mjs <nom> <début_s> [durée] [jetpack]` —
    1080×1920, 30 i/s, simulation pas à pas (`__pote.videoPas`), pilote
    automatique, 5 potes, morceau calé (ffmpeg).
- **5 octobre 2026, cinquième série (ouvert dans Instagram : clavier, HUD,
  partage, marché, piétons, plage)** — `VERSION_COURSE` 18, SW `jp2-v27` (clavier : v27) :
  - *Clavier, troisième passe* (capture iPhone DANS Instagram, le soir même :
    carte coupée en haut, « ça monte d'un seul coup et ça redescend », « les
    lignes se rétrécissent au fur et à mesure ») : trois mécanismes se
    battaient (marge haute recentrée avec transition, overlay recalé sur la
    zone visible à chaque événement, overlay défilé pour montrer le bouton),
    en plus du défilement d'iOS. ⚠️ Tous SUPPRIMÉS, ainsi que la version
    serrée (`serre`). UNE règle (`placerSaisie`, screens.js) : clavier ouvert
    (écran tactile seulement), la carte — même forme, mêmes espacements,
    270 px + 15 de sticker : elle tient au-dessus du clavier d'un iPhone SE
    dans Instagram — est posée par une translation (`--saisie-y`), centrée
    dans la zone visible ; l'overlay ne défile plus. Au focus, la zone est
    ESTIMÉE (ce que cache le clavier, retenu la première fois dans
    `jp2Clavier`, sinon `0,32 × écran + 102` px : 362 px mesurés sur l'écran
    de 812 de la capture) : la carte glisse UNE fois avec le clavier, se pose
    à ≤ 8 px près la première fois, plus du tout ensuite. Si iOS fait quand
    même défiler la zone visible, la carte la suit dans la même image.
    Vérifié : `node outils/clavier.mjs` (6 cas : Instagram sur iPhone, SE,
    Pro Max, Safari, défilement forcé d'iOS, Android — faux visualViewport
    pour le modèle iOS). ⚠️ Pas de simulateur iOS sur ce poste (pas de
    Xcode) : le vrai test reste le téléphone.
  - *HUD refait* (`hud.renderHud`) : la barre du MORCEAU tout en haut, sur la
    largeur, jusqu'au drapeau à damier (comme les barres d'une story ; rouge
    les 10 dernières secondes) ; les points au centre ; à droite les cases des
    potes, puis « N POTES » avec le MULTIPLICATEUR qu'ils donnent juste à côté
    (pastille jaune, rouge en turbo) — on lit d'où vient le ×1,5 —, puis la
    jauge « PROCHAIN POTE » sur une étiquette sombre. Plus aucun flou
    (`#vignette` masqué, ni ombre ni blur sur le texte). Capture :
    `capture.mjs hud` (seul, potes, turbo, nuit).
  - *Partage dans les navigateurs intégrés* (« Inviter tes potes, ça ne marche
    pas dans le navigateur Instagram ») : Instagram/Facebook/TikTok/Snapchat
    n'ont pas de partage natif (ou il échoue) et l'API presse-papiers y est
    refusée — l'erreur était avalée, rien ne se passait. Désormais
    (`partagerLigue`, screens.js) : hors navigateur intégré, partage natif ;
    dedans (ou s'il manque/échoue), le tiroir `#partage-sheet` — le lien
    AFFICHÉ et sélectionnable, COPIER LE LIEN (copie fiable : `execCommand`
    dans le geste, puis l'API), WhatsApp (`wa.me`), Messages (`sms:`),
    Snapchat (`snapchat.com/scan?attachmentUrl=`), « Instagram (en DM) » =
    copier + consigne, « Autres applis… » si `navigator.share` existe. En
    démo (`?premiere`), le lien partagé est celui du JEU (la ligue n'existe
    nulle part) et les potes fictifs n'arrivent qu'une fois le lien parti.
    Événements `invitation_ouverte` / `invitation_envoyee` (`details.via`).
    Vérifié avec un user-agent Instagram (`premiere.mjs`) ; ⚠️ le vrai
    navigateur d'Instagram reste à essayer sur téléphone.
  - *@pmc.mp3 dans Instagram* : dans son navigateur, un lien https vers le
    profil s'ouvre en version web DANS ce navigateur ; on y sert
    `instagram://user?username=pmc.mp3` (`lienInstaPmc`), qui ouvre le profil
    dans l'appli. Ailleurs, lien https inchangé. ⚠️ À essayer sur téléphone.
  - *PIÉTONS* (`pieton`, contresens lent, famille tap, sans panneau
    d'alerte, `props.drawPieton` : dame à la baguette, gars sur son
    téléphone, joggeur ; en slip de bain sur la plage) : seuls dès ~35 s,
    par DEUX vers 75 s, par TROIS vers 2 min, par QUATRE sur la plage
    (`taillePietons`, par numéro de paquet). Un groupe se pose comme le
    bouchon : chaque piéton à `ecartMin` + 1 rangée du précédent, sans
    consommer de place dans le paquet. Mesuré : 10 → 11 obstacles par 15 s
    à 2 min, 9 → 10,8 à 2 min 15, 11,3 → 12,7 à 2 min 30 ; joueur idéal
    0 choc sur 1 841 obstacles (20 graines). Piétons de la montagne → skieurs.
  - *BAIGNEURS* (`baigneur`, statique, gabarit du costard) : sur la plage, le
    costard et le fermier sont en slip de bain (2D de face, bronzé, lunettes
    noires, chaîne en or ; ballon de plage brandi ou biceps gonflés), et les
    8 dernières secondes alignent des baigneurs au lieu des vaches.
  - *Marché de plein air* (`scene.etalMarche`, bit de décor `ETALS` autour de
    la halle du marché) : étals au sol derrière la route — bâche rayée
    (rouge, vert, bleu), table en gazon synthétique, cagettes (courgettes,
    tomates, salades, aubergines, poireaux / oranges, bananes, pommes,
    fraises / pastèques entières et ouvertes, melons), étiquettes de prix,
    paniers de fruits par terre, pile de pastèques, marchands en marinière
    (béret, casquette) qui haranguent dans une bulle (« Elle est belle ma
    courgette ! »). Hors teinte de saison (en automne la pastèque virait au
    marron). Capture : `capture.mjs batiments`.
- **5 octobre 2026, sixième série (essai complet dans Instagram)** —
  `VERSION_COURSE` 19, SW `jp2-v28` :
  - *Clavier qui s'ouvrait tout seul* (« on ne voit pas l'animation la ville
    est belle ») : aucune ligne du jeu ne donne le focus au chargement
    (vérifié), mais le navigateur d'Instagram ouvre le clavier sur N'IMPORTE
    quel focus. Le menu est désormais `inert` tant que l'écran de chargement
    est là (attribut posé dans index.html, retiré par `finSplash()` après le
    fondu), et un focus que personne n'a demandé (ni doigt ni touche depuis
    1,5 s, clavier pas déjà ouvert) est rendu aussitôt. ⚠️ Les outils de test
    doivent TAPER dans les champs (`page.tap`), plus `page.focus`.
  - *Partage* : le partage natif d'abord, PARTOUT où il existe — il marche
    dans Instagram sur iPhone (« "Autres applis" fonctionne directement,
    pourquoi on ne fait pas directement là-dedans ? »). Le tiroir maison ne
    sert plus que s'il manque (Instagram sur Android) ou échoue.
  - *Potes ×1,2* (« faut durcir de 20 % ») : paliers [4, 8, 17, 28, 41],
    rachat 6 → 17 pièces. Joueur idéal : potes à 4, 10, 24, 37, 49 s (3, 8,
    20, 31, 43 avant).
  - *Pièces « à travers une voiture »* : aucune pièce n'est piégée (le joueur
    idéal ne passe jamais une pièce dans un obstacle : 0 sur ~5 000,
    `node outils/pieces-piegees.mjs`), mais un véhicule venu d'en face
    TRAVERSAIT, à l'écran, les pièces posées au-delà de son point de
    croisement — on croyait devoir le percuter pour les prendre. Le
    générateur retire les pièces plus basses que son toit dans la zone qu'il
    balaie à l'écran (`balayageVisible`, rows.js ; piétons exclus, trop
    lents) : 60 → 5 pièces traversées sur 20 courses, −1,6 % de pièces. Et
    les pièces du jetpack ne descendent jamais plus bas que ce qui roule
    dessous.
  - *Panneau « attention »* : 3 s → 1,8 s avant l'entrée du véhicule
    (`alerteAvanceS`), grand et tremblant 0,6 s puis petit. Mesuré
    (`node outils/alertes.mjs 110 170`) : 2,6 → 1,8 s par véhicule, présent
    36 % de la dernière minute au lieu de 56 %.
  - *Plage* : la nuit s'y lève tout à fait ; UN soleil qui descend se poser
    sur l'horizon (moitié dans la mer), énorme, dégradé or → rose, rayé dans
    le bas façon années 80 (`soleilCouchant`, découpe par `clip`, jamais de
    `destination-out` qui trouerait le ciel) ; ciel indigo → magenta → corail
    → or ; reflet doré large ; lumière chaude sur toute la scène. Coût
    mesuré (`outils/perf-plage.mjs`, CPU ×4) : 5,8 ms par image, moins qu'au
    début de course.
  - *Gens de la plage* : piétons en slip avec un ballon brandi à deux mains,
    une raquette où rebondit la balle, ou la serviette ; le baigneur planté
    sur la route a une troisième pose (raquette levée, balle qui rebondit) ;
    au bord de l'eau, des parties de raquettes (`raquettesPlage`).
  - *Ligues* : une ligue = une graine (`graineLigue(code)`) → placement des
    obstacles, des pièces, des groupes différents d'une ligue à l'autre ; la
    COURBE de difficulté (vitesse, paquets d'espèces, biomes) est la même
    pour tous. Sans ligue : graine au hasard, chaque partie différente.
- **5 octobre 2026, septième série (retours après l'essai Instagram)** —
  `VERSION_COURSE` 20, SW `jp2-v29` :
  - *Explication* : « Monte le son » passe en PREMIER (1/4), puis 1 tap = 1
    saut, l'arrivée, les potes. Les carrés de couleur de la carte potes
    (« incompréhensible avec les tags de couleur ») sont remplacés par un
    PELOTON dessiné par le vrai moteur (`dessinerPeloton`, main.js, passé à
    screens.js par `deps`) : le joueur devant, un pote qui arrive par
    derrière toutes les 0,7 s, « +10 % » au-dessus du DERNIER arrivé
    seulement (deux étiquettes voisines se chevauchaient : ~37 px entre deux
    cyclistes).
  - *HUD, colonne de droite* : « ×1,5  2 POTES » en gros, puis « PROCHAINE
    ÉTAPE / 6 PIÈCES ». Plus de barre de progression, plus des 5 carreaux du
    maximum. Texte blanc la nuit ET sur la plage (ciel violet, `hud.plage`).
  - *Marché* : les étals montent sur une ESTRADE dans les halles (couche
    `"estrade"` de `drawHalle` : plancher, poteaux, étals entre les
    piliers), en plus de ceux du sol. Cris : « Tu veux voir ma grosse
    courge ? », « Elles sont belles mes courgettes ! ».
  - *« Je suis passé à travers un skieur »* : mesuré dans le vrai jeu
    (`node outils/collisions.mjs`, course sans sauter) — AUCUN obstacle
    traversé sans contact ; tous les chocs gratuits tombent pendant le turbo
    de la brique de lait (invincible 5 s), qui ne se voyait pas. Désormais
    l'obstacle percuté pendant l'invincibilité est ÉJECTÉ (il s'envole en
    tournant et s'efface, 0,9 s, `ejecter`/`dessinerEjecte`) + secousse,
    et un popup « TURBO : INVINCIBLE ! » (« INVINCIBLE ! » pour le bouclier
    de reprise) une fois par course.
  - *Plage* : les tracteurs y deviennent des BUGGYS (`buggy`, rows.js —
    même rôle : en face, montable, coût 3). Mesuré : 33 buggys sur 20
    graines, plus aucun tracteur après la rangée 1012 (plage à 1087). La
    couleur de coque se tire de la RANGÉE (tirée de `v`, elle changeait en
    roulant). Les voitures d'en face restent (route du bord de mer).
  - *Ligne d'arrivée franchie en l'air* : le cycliste restait suspendu, la
    gravité s'appliquait plus après la fin. Elle s'applique jusqu'au sol,
    le salto en cours continue.
- **5 octobre 2026, huitième série (vocal du marchand, humains)** — SW
  `jp2-v30` (`VERSION_COURSE` inchangée : le parcours ne bouge pas) :
  - *Le marchand* : un vocal de PMC au téléphone (« Quatre euros les belles
    courgettes ! Allez-y, achetez mes courgettes… ») devenu un cri de
    marchand au mégaphone dans une halle — `public/assets/marchand-
    courgettes.mp3`, 6,5 s, 66 Ko, fabriqué par `outils/voix-megaphone.sh`
    (chaîne documentée dans le script ; le relancer sur un autre mémo vocal
    pour d'autres cris). Joué une fois par course (`audio.lancerMarchand`),
    pas fort (`config.marchandVolume` 0,6 devant les étals, le fichier est
    à −16 LUFS et le morceau à ~−14), lancé pour que le milieu du vocal
    tombe au milieu de la halle du marché : mesuré (`node outils/
    marchand.mjs`), il part à l'entrée (t 24,1 s, rangée 131) et finit à la
    sortie (30,8 s, rangée 175). Volume, passe-bas et gauche/droite suivent
    la distance (`placerMarchand`) : il arrive de la droite, étouffé,
    s'éclaircit devant les étals, repart à gauche — c'est le fondu d'entrée
    et de sortie demandé. Coupé net par la pause, la mort, l'onglet quitté.
    La bulle « 4 € les belles courgettes ! » rejoint les cris des étals.
  - *Les humains* (« trop fins », « humains blancs sur fond blanc », « on
    n'a pas de métis, y a que des blancs… je veux tout ») : `src/humains.js`
    tire pour chaque personnage (graine = sa rangée) une peau parmi huit
    (très claire → très foncée, tirage uniforme), cheveux, coiffure (court,
    rasé, long, chignon, afro, tresses, chauve), taille, carrure (1,05 /
    1,12 / 1,38 × l'ancien gabarit), âge (vieux : cheveux gris, dos voûté,
    canne). Appliqué partout : piétons, costard, fermier, baigneur, skieur,
    lanceur de poules, conducteur de buggy, marchands, villageois, joueurs
    de raquettes. Œil blanc + pupille sur les peaux foncées. Liseré sombre
    autour des humains-obstacles (`groupe(…, CONTOUR_PERSO)` pour les cubes,
    `contour2D` pour les personnages à plat). ⚠️ La TAILLE compte dans la
    collision (`rows.hauteurObstacle`) : un petit se saute plus bas, jamais
    plus haut que `K.h` — mesuré, joueur idéal toujours à 0 choc sur 1 841.
    ⚠️ Jamais d'enfant sur la route (`enfants: false`) : ils sont dans le
    décor (plage, village). Coût : +0,5 à 1,5 ms par image à la plage (CPU
    ×4, `perf-plage.mjs`), rien au départ. Planche de contrôle : `node
    outils/capture.mjs humains` → `outils/sorties/h*.png`.
- **5 octobre 2026, neuvième série (essai en direct sur un Samsung, navigateur
  d'Instagram)** — `VERSION_COURSE` 21, SW `jp2-v31` :
  - ⚠️ *UN tap = un double saut sur Android* : Android rejoue chaque toucher
    en événements souris (mousedown/mouseup) juste après le touchend ; le
    mousedown arrivait quand le cycliste venait de décoller, donc comptait
    comme le re-tap. Sur iPhone, ces souris de compatibilité n'atteignent pas
    le canvas. `input.js` ignore toute souris qui suit un toucher de moins
    d'une seconde. Reproduit puis corrigé : `node outils/tap-android.mjs`
    (ancien code 5/5 doubles sauts avec salto, corrigé 5/5 sauts simples —
    ⚠️ il faut un vrai appui de ~120 ms, `page.tap` pose et lève dans la même
    milliseconde et ne montre rien).
  - ⚠️ *Menu « mon cycliste » qui remontait à chaque choix* : sur Android un
    BOUTON prend le focus (pas sur iPhone) ; en le perdant il déclenchait le
    « clavier refermé » (`sortirSaisie` : retour en haut, carte rejouée
    depuis le bas). `focusout` ne réagit plus qu'à un champ, clavier
    ouvert ; les puces ne sont plus reconstruites (`majSkinUi` bascule
    l'état actif). `node outils/menu-android.mjs` : 6/6 choix bougeaient la
    carte de 131 px, 0/6 maintenant.
  - *Marchand* −5 dB (`marchandVolume` 0,6 → 0,34).
  - *Tuto* : la route est DÉGAGÉE autour du premier obstacle de chaque
    famille à expliquer (`rows.degagerTutos` : rien 2,4 s avant, rien 1,6 s
    après, deux tutos jamais plus proches que ces deux fenêtres) —
    seulement pour qui a encore un tuto à voir. Avant : un autre obstacle
    1,4 à 2,7 s avant le tuto (« il devait sauter un bus et il s'est pris
    un mec en costard qui était avant »). Un turbo de brique de lait peut
    effacer l'obstacle réservé (fenêtre sûre) : on en réserve un autre plus
    loin. L'obstacle réservé ne file jamais (tuto lancé même en l'air), et
    le projecteur de la brique de lait ne tombe jamais juste avant un tuto.
    `node outils/tuto-neuf.mjs` (joueur neuf, course accélérée) : 8/8
    courses, chaque tuto sur sa route dégagée, ≥ 3 s sans rien avant.
  - *Textes du tuto plus gros* (consigne 31 px, sous-titre 16 px gras ;
    projecteur 32/18 px) ; la brique de lait dit ce qu'elle fait :
    « BRIQUE DE LAIT = TURBO — pendant 5 s, tu fonces, rien ne peut te
    toucher et tes points comptent double ».
  - *Panneaux de commune +50 %* (`scene.drawSign`).
  - *Pièces à travers un bus* : le générateur n'en pose plus non plus sur
    le passage des piétons et des skieurs (−2,8 % de pièces, score parfait
    6 544 → 6 509), et une pièce qu'un véhicule ou un piéton traverse
    encore est CACHÉE le temps qu'il passe (`cachee`, main.js) — elle reste
    à prendre, le score n'en dépend pas.
  - *Emojis* 👆 🔊 remplacés par des icônes dessinées (main en gant blanc,
    manche rouge ; haut-parleur) : chaque téléphone dessinait les siens.
- **4 octobre 2026 (nuit), dixième série (sound design « à fond », chacun dans
  son décor)** — `VERSION_COURSE` 22, SW `jp2-v32` :
  - ⚠️ *Chacun dans son décor* (« les gens en slip restent sur la plage, les
    skieurs au ski ») : le personnage se choisissait sur la rangée de
    l'obstacle PRÉCÉDENT, jusqu'à 25 rangs plus tôt. Mesuré sur 400 routes :
    149 skieurs, 148 chasse-neige et 76 bonshommes sur le goudron, 83
    fermiers et 15 tracteurs sur la plage, des cars et des costards dans la
    neige. `rows.auDecor` l'habille pour SA rangée, et rien ne se pose à
    cheval sur une frontière (`aCheval` : 3 rangs derrière, 8 devant pour ce
    qui vient en face, 2 sinon) → 0 faute sur 400 routes. Coût : ~1 obstacle
    de moins par course (une respiration à chaque changement de décor) ;
    joueur idéal toujours à 0 choc. Les compteurs de la neige (`nNeige`,
    `nNeigeFace`) sont remis à zéro par `reset()` (ils ne l'étaient pas).
  - *Sound design, tout synthétisé, zéro fichier* (`bruitages.js` = les
    sons, `ambiance.js` = ce qui sonne en continu) :
    - le vélo « en pas fort » : roulement selon la surface (goudron, neige
      qui crisse, planches des halles, piste du bowling, toit de voiture),
      roue libre qui cliquette en l'air et après l'arrivée, vent de la
      vitesse (plus fort au turbo), jetpack, atterrissage (tôle sur un toit) ;
    - un cri par obstacle percuté (« quand je prends une poule, je veux un
      bruit de poule ») : poule (« KRAAAK », ailes), vache, mouton, cochon,
      chien, chat, botte, « ouf » (voix d'homme ou de femme selon la
      personne), mallette et feuilles du costard, skis du skieur, bonhomme
      qui s'effondre, tôle + verre + klaxon étranglé pour un véhicule ;
      les bêtes crient aussi en nous voyant arriver (4 sur 5) ;
    - ⚠️ un klaxon par véhicule quand il ENTRE à l'écran (avant : un seul
      son pour tous, à l'armement, 5,5 s avant, hors champ) : voiture
      « tut-tuuut », car grave, tracteur « pouet-pouet », chasse-neige
      corne de camion, buggy « bip-bip » ; la sonnette du vélo pour les
      piétons et les skieurs ; le moteur passe de droite à gauche (Doppler) ;
    - la gare : le TER ENTRE EN GARE (il arrive de derrière, double le
      joueur sur la rampe, freine le long du quai — `scene.decalageTrain`,
      fonction de la position du joueur, ~2 s de mouvement à l'écran ; venu
      d'en face il traversait l'écran en moins d'une seconde) : klaxon deux
      tons de loin, roulement, « ta-dam » des rails, freins qui crissent,
      souffle à l'arrêt, carillon sur le quai ;
    - le bowling : les quilles TOMBENT quand la boule arrive
      (`scene.phaseQuilles`, `QUILLES_IMPACT`), fracas au même instant ;
    - les décors : oiseaux le jour, grillons + chouette la nuit, meuglement
      au loin dans les prés, cloche au passage d'un clocher, blizzard dans
      la montagne, vagues + mouettes sur la plage ;
    - « Monte le son » joue le klaxon puis la sonnette du jeu.
    - Niveaux calés sur le morceau (−9,9 LUFS) par `outils/bruitages.mjs` :
      un choc ~12 LU sous la musique, un klaxon ~13, le train ~10, le vélo
      et l'ambiance 20 à 25 (crête du niveau momentané). Réglages globaux :
      `bruitagesVolume`, `veloVolume`, `ambianceVolume` (config.js).
    - Mesuré : une course réelle = ~200 sons, 60 i/s, 0 erreur
      (`outils/sons-course.mjs --reel`) ; +0,5 à 1 ms par image à CPU ×4
      (`perf-plage.mjs`).
    - ⚠️ Je n'ai pas d'oreilles : les sons sont vérifiés au niveau (LUFS) et
      au spectrogramme (`outils/sorties/sons/*.png`), pas à l'écoute — c'est
      au téléphone qu'on tranche ce qui sonne faux.
- **4 octobre 2026 (nuit), onzième série (gamme, voix, volumes, train,
  personnages debout)** — SW `jp2-v33` (parcours inchangé, `VERSION_COURSE` 22) :
  - *La gamme du morceau* (« analyse la gamme [...] que tous les bruitages
    soient sur la gamme, pour pas qu'il y ait des fausses notes ») : mesurée
    sur le MP3 (chromagramme accordé, profils de Krumhansl) → **mi mineur /
    sol majeur**, La 440 (+3 cents) ; notes dominantes mi do si sol ré la,
    basse do-si-la-sol. Tout ce qui a une hauteur joue la **pentatonique de
    sol** (sol la si ré mi : aucun demi-ton, rien ne frotte quel que soit
    l'accord) — `bruitages.n("E5")`, `surGamme(f)` pour les tirages au
    hasard. Cris des bêtes, klaxons, train (ré puis la, sans Doppler qui
    désaccorderait), cloche (en mi : tous ses partiels sur la gamme),
    carillon, sonnette, oiseaux, grillons, chouette, mouettes, quilles,
    tôle, lattes, roue libre, freins, moteurs (note de base choisie pour que
    l'approche ×1,06 et l'éloignement ×0,94 tombent tous deux sur la gamme),
    et `sfx.js` (pièces, lait, pièce rouge, salto, pote perdu, fin).
    ⚠️ La fanfare des potes (`audio.playComboJingle`) jouait encore en **ré♭
    majeur**, la tonalité de « La ville est belle » : réaccordée (ré mi sol
    si ré mi). Vérifié au spectre : toutes les fondamentales sur la gamme.
  - *La voix du joueur* (« dès que tu te prends un objet, tu prends cet
    audio-là, pour que les gens fassent « pfff » ») : le mémo de PMC
    (`public/assets/pff-aie.mp3`, 8,5 Ko) coupé à 0,78 s, passe-haut 110 Hz
    ×2 (le « p » qui claque), débruitage léger (`afftdn` 4 dB — plus fort, il
    mangeait le « fff »), égaliseur (−2 dB à 320 Hz, +3 dB à 3,2 kHz, +2 dB
    d'air), compresseur 4:1 seuil −20 dB, limiteur −1 dB ; −17 LUFS.
    `bruitages.aie()` à chaque choc qui fait mal (pas sous turbo), jamais
    deux fois en 0,55 s, trois prises : tout (50 %), « aïe » seul, « pfff »
    seul. Son « aïe » descend de mi à ré : déjà sur la gamme, laissé tel quel.
    Réglages `fichierAie`, `aieVolume` (config.js).
  - *Les bêtes* (« rajoute les miaulements du chat ») : chaque bête crie en
    nous voyant arriver (avant : 4 sur 5), et ~3 LU plus fort qu'au premier
    essai.
  - *Deux curseurs* (« un réglage pour la musique et un réglage pour les
    effets sonores ») : menu pause (Musique / Effets) et bouton ♪ du menu
    (même panneau, titre « Son », bouton OK). `audio.musiqueGain` (morceau +
    boucle de mort) et `audio.effetsGain` (TOUS les bruitages, le marchand, la
    voix) avant `volumeGain` ; effetsGain est persistant et rebranché sur
    chaque nouveau graphe. Retenus dans `jp2VolMusique` / `jp2VolEffets`.
    `node outils/volumes.mjs` : chaque curseur ne règle que le sien, le
    réglage survit au rechargement.
  - ⚠️ *Le train qui flottait* (« le train apparaissait un peu dans le
    vide, au milieu de nulle part, avant même que j'arrive dans la gare ») :
    il arrivait de derrière à hauteur de quai au bord gauche de l'écran
    pendant qu'on montait la rampe, là où il n'y a pas encore de quai. Il sort
    maintenant d'un TUNNEL au bout du quai (`TRAIN.tunnel`, mur de pierre et
    bouche sombre) et n'est dessiné que sur ses rails, sorti du tunnel. À
    l'arrêt il longe tout le quai (`TRAIN.corps`).
  - ⚠️ *Les personnages debout en cubes* (« l'apparence des personnages qui
    attendent debout est globalement la même que moi [...] il faut que ça
    soit dans le même univers ») : costard, fermier et baigneur abandonnent
    les silhouettes plates DE FACE du 3 octobre pour le corps du piéton (de
    profil, tournés vers le joueur, liseré) — `props.debout()`. Bras en
    chaîne de cubes qui pivote à l'épaule (`brasCubes`), jamais
    « désarticulés ». Costard : veste, col, cravate, mallette, bras qui
    s'agite ; fermier : bottes, salopette, chemise à carreaux, chapeau de
    paille, fourche tenue coude plié ; baigneur : tongs, slip ou maillot,
    lunettes, chaîne en or, ballon / raquette / biceps. Hauteur = K.h ×
    taille, chapeau compris. `node outils/capture.mjs humains`.
  - Le titre affiché sur l'écran verrouillé (Media Session) disait encore
    « La ville est belle » : « J'ai un pote ».
- **Tuto au ralenti, deuxième version** (`conseilTap`/`conseilStep`) : approche
  ~1 s avant le bon moment (monde ×0,25), un tap donné pendant l'approche est
  GARDÉ et part pile au bon moment, gel ×0,06 s'il n'a rien fait ; reprise
  franche sur réussite. Appris dès que l'obstacle est franchi sans contact,
  jamais montré plus de 2 fois (`jp2-conseils-vus`). Carte en HAUT, sous le
  score. Bug corrigé : un tap juste avant le déclenchement faisait un double
  saut qui ne validait rien → le même conseil revenait 3-4 fois.
- **Pieds sur les pédales** (voxrider `pied()`), Grand Bi sur le moyeu avant,
  rollers qui glissent en foulée. Cadre en tubes « pixel » (bouts carrés).
- Départ toujours en **automne**. Sticker « MONTE LE SON » sous le décompte.
- **Une pièce sur deux** (rows.js, 4 bis) et paliers de potes ÷2
  (`[3, 7, 14, 23, 34]`, rachat 5). **Moutons ×2** (appui long désormais),
  **fermier plus grand**, **plus de voitures en face** (PAQUETS).
  `VERSION_COURSE` 9.
- **Village ÷2** (maisons, voitures garées, habitants ; skateur retiré).
  Botte de foin : liens en saillie (ils se battaient avec les faces).
- **Acteurs éclairés la nuit** (`scene.eclaire`) : tout ce qui n'est pas décor
  n'est assombri qu'au quart — on voyait plus les bêtes la nuit en automne.
- Classement de fin : sticker « Tu es 1er de ta ligue ! » (`#end-rang`).

## Retours du 30 septembre 2026 (partie fake en direct)

- **Tuto** : un tap pendant l'approche fait REPARTIR le temps tout de suite, et
  le saut part seul au bon moment (tenue offerte pour l'appui long et le double,
  re-tap gardé jusqu'au sommet). Chaque conseil n'est montré qu'UNE fois.
  Tests : `node outils/capture.mjs audit tapTot`.
- **Vélo enfant** à la place du roller (`veloEnfant`, voxrider) : roues roses,
  roulette, guidon chopper à rubans, fanion — l'adulte assis tout en bas.
  Ancien choix « roller » migré en « enfant » (rider.js + screens.getSkin).
- **Animation d'explication au lancement** (`#explication`,
  `montrerExplication`, screens.js) : « Tes potes = tes points », 6 carrés qui
  apparaissent, ×1,0 → ×1,6, puis la course part seule (4,6 s, un tap abrège).
  3 premières parties + toujours en ligue démo. Le contexte audio est débloqué
  dans le geste du JOUER, la musique part après sans nouveau tap.
- **Plus aucune ombre portée** sur les textes (hud.js) : texte du HUD NOIR de
  jour, BLANC la nuit (`hud.nuit`).
- **Plus de poule jetée** (retirée des PAQUETS) ; **homme en COSTARD** (appui
  long, bras qui moulinent, mallette). ⚠️ Chaque paquet = EXACTEMENT 12 espèces.
- **Deuxième accélération** : sur les `accelDernieresS` (85) dernières secondes,
  la vitesse repart de `vitesseMax` vers `vitesseFinale` (3,4) — l'écart minimal
  entre obstacles est calculé sur `vitesseFinale`. `VERSION_COURSE` 10.
- Voitures garées du village décalées (rz % 24 = 20) : elles chevauchaient une maison.

## Retours du 30 septembre 2026, soir (difficulté, latence du tuto, halles, toits)

- ⚠️ **DIFFICULTÉ AVANCÉE** (« au bout de 40 secondes, ça doit devenir
  difficile » ; « la difficulté à 30 s de la fin, je l'attends pour le milieu ») :
  `V_DOUBLING_S` 88 → 50 (vitesseMax vers 30 s), 2e accélération de ~50 s à la
  fin vers `vitesseFinale` 4,0 (`accelDernieresS` 120), paquets avancés
  (`paquetPour` : 12 / 12 / le dur), `RAMP_ROWS` 380, `MOU` 5 → 0, une voiture
  dès le premier paquet (tuto du double saut tôt). ⚠️ `ecartMin(a, b, v)` prend
  désormais la vitesse LOCALE (`vitesseAuRang`) : l'écart calculé à la vitesse
  maxi de fin espaçait tout le début. ~100 obstacles par course (81 avant), joueur
  idéal toujours à 0 choc. (L'avertissement « paires plus serrées que la
  physique » de mesurer.mjs compare encore au pire cas : il est attendu.)
  `VERSION_COURSE` 11.
- **Tuto sans latence** : un tap pendant l'approche fait sauter TOUT DE SUITE ;
  le saut est prolongé (tenue offerte, double saut automatique au sommet si le
  tap était tôt de plus de 0,12 s) pour passer quand même. Tap et appui long
  sont réussis au décollage ; seul le double gèle encore au sommet pour le re-tap.
- **Toits de voiture** : le toit porte sur toute la zone de choc (il s'arrêtait
  une demi-roue avant, l'atterrissage comptait comme un choc). Test :
  `capture.mjs toitVoiture`.
- **Halles** : un pote en cours d'arrivée suit le plancher (il roulait dessous).
- Roue arrière d'un pote au hasard toutes les 15 s (friends.js).
- **Nuit** : acteurs en pleine lumière (`eclaire` → kn 0), phare du vélo sur la
  route, plus de chat noir. Plus AUCUNE ombre portée (cartes du HUD, étiquettes
  des potes, CSS).
- **Fin** : plus de tag « Terminé », « Nouveau record · N potes maximum »,
  « Tu peux encore faire un meilleur score. » à la place du score parfait ; tient
  sur iPhone 16 (`ECRAN=i16`).
- **Explication au lancement** : 9,2 s en deux temps (« Tes potes = tes points »,
  puis « Ton boost de départ » + tag « Tu peux aller jusqu'à ×3 ! »).

## Retours du 1er octobre 2026 (test avec une joueuse)

- **Explication au lancement en 3 étapes** (`EXPL_ETAPES`, screens.js) :
  1) « Tape l'écran pour sauter » + doigt animé, « pas besoin de glisser » ;
  2) « Une partie = un morceau », ligne d'arrivée ; 3) « Joue avec tes potes »,
  +10 % par pote, compteur en POURCENTAGE (« 1,6 » se lisait « 1,6 % »). Un tap
  = étape suivante ; après la 3e, la course part seule.
- **Doigt qui tape en course** (`hud.renderTapHint`) : 3 premières parties,
  jusqu'au premier saut.
- **Ligne d'ARRIVÉE** (main.js, `game.arriveeR`) : posée 8 s avant la fin du
  morceau là où le joueur sera (vitesse prévue intégrée) ; damier + arche rouge.
  La franchir termine la course.
- **Double saut plus haut** (`sautVitesseDouble` 13,6 → 17) et **pesanteurs −10 %**
  (54 / 26) : un double saut « spammé » passe maintenant un tracteur.
  `VERSION_COURSE` 12.
- Le **bob** prend la couleur du maillot. Boost affiché en « +60 % », plus en « ×1,6 ».

## 9 octobre 2026 — nettoyage du code (« voir si le code est clean, épurer », trois pistes acceptées)

- **Filet de sécurité** : `npm run verif` (11 tests, chacun conclut par OK/ÉCHEC avec un code
  de sortie), branché sur `deploy.sh`. Vérifié qu'il attrape une panne (erreur injectée exprès
  dans le HUD → `collisions` en ÉCHEC). Deux seuils corrigés au premier passage : les paires
  « serrées » de `mesurer.mjs` comparaient au pire cas (indicatives seulement), et les i/s d'un
  Chrome sans écran suivent la charge de la machine (30 i/s avec l'ancien code comme avec le
  nouveau, machine à charge 8) — la fluidité est gardée par `perf` en ms par image.
  `tap-android` est parfois lent à démarrer : un test en échec est relancé une fois.
- **Code mort retiré** (−530 lignes) : égaliseur et vocal « 500 000 » du premier jeu, analyseur
  de spectre, volume général remplacé par les deux curseurs, ancien cycliste vu de dos en
  sprites (et son `blk`), colonnes de la vue de dessus, bestiaire et rappel des commandes du
  HUD, contour des personnages plats, accesseurs que rien n'appelait, 10 réglages de config.js
  jamais lus, 3 règles CSS. Aucun gain de poids pour les joueurs (Vite retirait déjà ce code du
  build) : le gain est à la lecture. Le filet a attrapé au passage un import oublié (`VELOS`)
  que le build tolérait mais qui bloquait le jeu en développement. Exception : le chargement du
  fantôme est GARDÉ, en sommeil, pour le jour où la base v2 existera.
- **Historique sorti du code** : commentaires réécrits au présent dans les 23 fichiers et
  config.js (plus aucune date ; 2 648 → 2 228 lignes de commentaires), prouvé par
  `outils/commentaires-seuls.mjs` (code compilé identique au caractère près). Une douzaine de
  commentaires qui contredisaient le code ont été corrigés au passage (vitesse minimale et non
  maximale pour les familles, `ESPACEMENT` 3, ordre des halles, `LIGUE_MAX` 21…).
  `CLAUDE.md` réécrit en état actuel (898 → ~180 lignes), l'ancien récit déplacé ici,
  `ARCHITECTURE.md` (partie v2) remis à jour avec les mesures du jour.
- **Pas fait** : le découpage de `render()`/`step()` (voir CLAUDE.md, points ouverts).

## 9 octobre 2026, soir — retours sur les dix propositions

Retenu par l'artiste : la mesure du parcours des joueurs (« absolument ça qu'il faut garder »,
pour quand la base existera), la couronne plutôt que le maillot jaune (« il a un chapeau, il a
une couronne »), l'écart au suivant sur l'écran de fin, la vibration, le départ reproductible.
Écarté : les Reels. Plus tard : la base, le défi.
- **Panneau « attention » sans tuto** (« quelqu'un m'a dit que c'était assez logique ») : son
  projecteur est retiré, celui de la brique de lait reste.
- **Brique de lait** plus visible (×1,2, halo qui pulse au temps, éclats) ; **conflits objets /
  récompenses** mesurés : 0 pièce et 0 brique dans un obstacle, mais 32 briques sur 900
  traversées à l'écran par un véhicule venu d'en face (le convoi de cars surtout) → corrigé
  dans le générateur, 0 sur 60 courses, test `conflits` ajouté au filet. `VERSION_COURSE` 23.
  L'outil comptait 14 rangées visibles devant le joueur au lieu de 10,9 : aligné sur l'écran.
- **Couronne** du premier de la ligue et **écart au suivant** sur l'écran de fin.
- **Vibration au choc** : elle existait déjà (Android) ; le test `collisions` vérifie
  maintenant que chaque choc payé vibre.
- **Départ reproductible** (`__pote.videoAuDepart`) et `outils/rendu-identique.mjs`. Premier
  essai faussé : le test photographiait le petit vélo de l'écran de chargement (premier
  canevas de la page) — corrigé sur `#game-canvas`, puis rendu identique obtenu en figeant le
  hasard, l'horloge, les autres boucles d'animation, la phase de pédalage et le tirage des
  potes. Grâce à lui, `step()` (244 lignes) et `render()` (323 lignes) sont découpés en
  fonctions nommées : 13 images sur 13 identiques au pixel près, filet vert, scènes rares
  (fantôme, jetpack, éjection, nuit, fin) sans erreur.

## 10 octobre 2026 — « Returned response is null » sur le lien de test

- L'artiste colle `?9&premiere` et obtient sur Safari « FetchEvent.respondWith received an
  error: Returned response is null ». Le site répondait bien (200 partout) : c'était le
  service worker. Deux défauts mesurés :
  - hors réseau, la page n'était cherchée en cache que sous son lien EXACT : tout lien avec
    paramètres (`?premiere`, `?ligue=…`, `?demo`) ne trouvait rien, le service worker
    répondait « rien » (reproduit sous Chrome : 1 lien sur 4 servi). Corrigé : page rangée sous
    `./`, repli `ignoreSearch`, et `Response.error()` plutôt que rien → 4 sur 4 ;
  - `?9` vidait les caches ET retirait le service worker en même temps, puis rechargeait : le
    rechargement pouvait passer par un service worker mourant au cache vide — le scénario le
    plus probable du message vu sur Safari (pas de WebKit sur la machine pour le rejouer).
    Corrigé : service worker retiré d'abord, caches vidés ensuite.
- Test `hors-ligne` ajouté au filet (13 tests).

## 10 octobre 2026 (soir) — partie en 5G : treize retours

- « Pour la multiplication, si t'as 5 potes, ton score est multiplié par 5 [...] Fais pas des
  demi-multiplications » → multiplicateur entier (×1 seul ou avec un pote, puis ×N).
  `VERSION_COURSE` 24.
- « Tu enlèves le son quand on est en l'air [...] ou alors un tout petit son au moment où on
  appuie et un autre [...] une deuxième fois » → les deux petits clics ; souffle, roue libre et
  vent renforcé en l'air retirés.
- « J'aimerais bien qu'on puisse écraser le cochon [...] je l'ai pris de haut » → les petites
  bêtes s'écrasent par le dessus (rebond, aucun coût).
- « Attention au conflit entre les briques de lait et les pièces » → mesuré : 263 briques sur
  300 avaient une pièce à moins de 3 rangées. Corrigé, 0 ; premier essai trop strict (11 à 15
  briques selon la graine au lieu de 15) → repli qui efface les pièces voisines, 15/15.
- « Le camion neige [...] quelques bugs » → cubes imbriqués dans le modèle : vitres invisibles,
  dessus du rebord peint sur la benne. Modèle refait en cubes empilés.
- « Des gens [...] juste debout, c'est très bizarre » → lu comme les villageois du décor,
  plantés sans bras : ils encouragent maintenant, bras en l'air.
- « Rajoute un phare avant sur les vélos » ; « un nez au train » → faits.
- « Intensifie un peu la difficulté sur la fin [...] des mouettes [...] il faut pas sauter.
  Attention, faut pas que t'aies une mouette et un camion en même temps » → mouettes dans la
  dernière minute, jamais à côté d'un double saut. Mesuré avant : les dernières secondes
  alignaient des baigneurs au même geste ; après : 5 à 11 mouettes sur les 60 dernières
  secondes selon la graine.
- Menu : une ligne qui dit pourquoi le village et l'Insta ; « Chaque pote qui joue te donne
  +10 % » retiré de la carte « Joue avec tes potes » (le compteur +10 %, +20 % reste). Vérifié
  en passant : l'Insta n'est envoyé nulle part tant que la base n'existe pas.
- Filet : `perf` en échec ce soir-là, machine saturée (ffmpeg à 425 %, charge 22) — la version
  en ligne mesurée dans les mêmes conditions faisait pire (10,2 ms contre 9,8). Mise en ligne
  avec les 13 autres tests verts (dont `ecraser`, nouveau).

## 10 octobre 2026 (nuit) — deuxième partie en 5G

- « De la musique qui tourne en boucle, juste la première boucle du début, pendant tout le
  menu » → boucle du début dès le premier toucher (iOS interdit le son avant un geste), coupée
  au départ de la course.
- « Les traces pendant le double saut [...] quand on est beaucoup, c'est bizarre » → un trait
  blanc qui suit la tête au lieu de huit cyclistes transparents.
- « Le cercle autour de la bouteille de lait [...] mal centré [...] un fondu entre 70 % et
  100 % » → dégradé radial, visé sur le centre réel (il visait 0,3 au-dessus, sans le
  flottement).
- « Premières traces de neige [...] des enfants qui font des batailles de boules de neige
  [...] un mec qui passe en ski derrière, hyper vite » → faits.
- « Les personnages ont encore des contours noirs » → retirés.
- « Le nombre de points soit centré » → centré sur l'écran (il l'était entre les deux blocs).
- « Les bonhommes changent toutes les demi-secondes » → vrai bug : la personne était tirée de
  sa position, qui bouge avec l'animation. Graine fixe.
- « Le nez du train est mal modélisé [...] un petit peu en biais, ça ne marche pas » → cubes
  imbriqués peints dans l'ordre du code ; refait en cubes empilés, triés, peint du bon côté de
  la caisse.
- « Bowling : je vois pas des gens en train de jouer [...] boules plus grosses » → un joueur
  par piste, vraies boules.
- « Les mouettes, faut qu'elles aillent plus vite [...] le tuto [...] j'ai dû me prendre la
  mouette » → elles volent, projecteur à la première. Cause du choc trouvée en mesurant :
  l'écart supposait un petit saut avant la mouette ; un saut tenu ou un peu tardif retombait
  dedans (107 mouettes touchées par un « joueur maladroit » simulé, 0 après correction).
- « Visibilité des mouettes sur la plage » → goéland : dos et ailes ardoise, bouts noirs.
- « Les trois voitures [...] un truc avant ? » → deuxième bouchon vers 85 s. En le testant :
  rouler hors du toit de la dernière voiture comptait un choc (balayage du pas) — corrigé.
- « J'ai terminé la course sans effort [...] avec 5 potes » → vitesse finale 4,4 → 5,0, +2
  potes par choc sur le dernier cinquième, rachat jusqu'à 22 pièces.
- Filet : 14 tests verts (`perf` compris). `ecraser` rendu robuste (départ trop bas, colline
  oubliée, bête longue survolée à pleine vitesse : des défauts du test, pas du jeu).

## 11 octobre 2026 — « Le jeu est encore trop facile »

- « J'ai fait 12 000 points, et vraiment, en one shot, je n'ai pas réussi à mourir. Donc,
  augmente la difficulté, s'il te plaît. C'est le plus important. »
- Cause mesurée (`outils/difficulte.mjs`, nouveau) : on ne meurt que d'un choc sans pote, et
  après ~55 s chaque pote perdu se rachetait 6 à 22 pièces pour ~200 pièces ramassées — un
  bon joueur ne pouvait pas mourir. Le joueur qui rate 5 % des obstacles mourait dans 7 % des
  courses.
- Changé : vitesse max 2,6 → 2,9, finale 5,0 → 5,6 ; paquet « finale » un paquet plus tôt ;
  mouettes sur les 100 dernières secondes au lieu de 60 ; +1 pote par choc dès 30 % (50 %
  avant), +2 dès 65 % (80 %) ; rachat 12 → 35 pièces (6 → 22). Résultat : 23 % de morts à 5 %
  de ratés, 63 % à 10 %. Le joueur idéal passe toujours tout, le maladroit ne touche aucune
  mouette. `VERSION_COURSE` 25.
- Carte « Joue avec tes potes » : « Plus tu as de potes dans ta ligue qui jouent au jeu, plus
  tu as de chances de faire le meilleur score. »

## 11 octobre 2026 (suite) — détails, mouettes, pièces, suivi

- « Un lampadaire qui bugue de temps en temps avec le sound design qui va avec » → un sur
  cinq clignote et grésille (bourdon sur sol 98 Hz).
- « Au marché, quelqu'un qui lance une courgette par-dessus son stand ou des tomates » → fait.
- « Une fausse cavité entourée de neige [...] une grotte avec un yeti dedans en train de se
  faire un feu » → sur le versant de la colline. Premier essai invisible : posée trop bas sur
  le versant, trop près de la caméra, elle passait sous l'écran ; placée par l'écran au tiers
  haut du blanc, elle reste ~1 s à l'image.
- « Les mouettes un peu plus haut [...] varier la hauteur » → deux hauteurs (2,4 et 2,9 au
  lieu de 2,2), toujours infranchissables en sautant, jamais gênantes au sol.
- « Il y a des moments où on ne peut pas prendre du tout toutes les pièces » → mesuré
  (`outils/pieces-timing.mjs`) : le timing n'y était pour rien (±0,1 s garde 99 %), mais le
  joueur PARFAIT ne prenait que 95,9 % des pièces — des pièces au sol posées là où l'on est
  forcément en l'air. Retirées : 100 %. Le score parfait suit le bon chemin du bouchon.
- « Je veux des tracking partout [...] un dashboard » → visite et joueur anonymes sur chaque
  événement, nouveaux événements (chargement, étapes du menu, chaque course, pause, écran de
  fin, partage et d'où, page quittée avec l'endroit), vues agrégées SQL, page
  `tableau-de-bord.html`. Rien n'arrive tant que la base v2 n'existe pas.
- `VERSION_COURSE` 26.


## 11 octobre 2026 (soir) — base Supabase v2 branchée (v41)

L'artiste a créé le projet Supabase et collé le SQL (« je suis un peu con », donc un seul
fichier à coller : `supabase/A-COLLER-DANS-SUPABASE.sql` = schéma + vues du tableau de bord).
Ligues et membres de la v1 recopiés (`outils/copier-ligues-v1-vers-v2.mjs` : 6 ligues, 29
membres, pas de scores). `apiBase`/`apiKey` remplis (clé publishable `sb_publishable_…`,
acceptée en `apikey` ET en `Bearer`, vérifié). Garde-fou ajouté dans `net.js` : aucun appel
en local ni sous navigateur piloté, pour que les 14 tests ne polluent pas le tableau de bord.

## 12 octobre 2026 — banc d'essai du partage en story (v42)

« Si je partage sur Instagram, je peux ajouter en story directement avec possibilité de mettre
un lien direct ? Ou même envoyer à une amie ? » Réponse : la story oui, le lien posé tout seul
non (réservé aux applis natives). Page `story-test.html` : image story aux couleurs du jeu,
« Partager en story » envoie l'image ET copie le lien de ligue (sticker → Lien → coller),
« Envoyer à une amie » envoie image + texte + lien, diagnostic et journal visibles à l'écran
pour voir ce que chaque téléphone accepte (Safari, navigateur d'Instagram, Android). À brancher
dans l'écran de fin une fois testé sur téléphone.

## 2 novembre 2026 — le concours de ligues (v43)

L'artiste arrive avec un brief écrit dans une autre conversation : le jeu devient l'outil de
l'arc promo du single, une règle unique (« le score de ta ligue, c'est la somme des meilleurs
scores de tous ses membres »), deux semaines, et pour la ligue n°1 un son écrit sur elle.
« La récompense ultime, c'est je fais un son pour le meilleur groupe de potes avec eux pour le
kiff. » Demande : « tu peux t'assurer que le système soit mis en place dans le jeu ? Tu peux
virer les ligues test etc ou me donner les copier-coller à faire pour que ça marche ? »

Trois points du brief écartés ou corrigés, discutés avec lui :

1. **La somme + aucun compte = ferme à triche triviale.** Rien n'authentifie un joueur : une
   personne peut inscrire vingt pseudos dans sa ligue depuis un téléphone. La règle est gardée
   (c'est sa promesse en vidéo), avec deux garde-fous que seule la v2 permet — un PLAFOND de
   vraisemblance (`outils/plafond.mjs` : score parfait maximal 18 476 sur 400 graines, ×3 de
   boost de ligue = 55 428 ; plafond posé à 75 000, trigger Postgres) et l'IDENTIFIANT
   D'APPAREIL rangé à côté de chaque score (vue `ligues_suspectes` : vingt pseudos, un
   appareil). Détection, pas prévention : c'est lui qui remet le lot.
2. **L'email obligatoire avant la première partie, écarté.** Clavier dans le navigateur
   d'Instagram, avant le moindre plaisir, alors que son canal d'acquisition est le DM Insta.
   Et surtout un vrai défaut : l'Insta saisi n'était envoyé NULLE PART, donc il ne pouvait
   contacter personne. Arbitrage retenu : Insta obligatoire, email facultatif avec case
   newsletter séparée. Table `joueurs` en insertion seule, SANS règle de lecture — les contacts
   sont illisibles avec la clé publique, ils se lisent dans le Table editor (vue `contacts`).
3. **« Tout pointe vers le single »** : il a donné les trois liens (Spotify, Deezer, Apple
   Music). `plateformesTitre` les porte, `/intl-fr/` retiré du lien Spotify (il forçait la page
   web au lieu de l'app). Le Deezer reste un lien court `link.deezer.com` — une redirection de
   plus, à remplacer par le `deezer.com/track/…` quand il l'aura.

**« Est-ce qu'on peut pas lier différemment ? Ce que je veux savoir c'est pour faire de l'A/B
test, savoir ce qui fonctionne et ce qui fonctionne pas. »** D'où `abTests` dans `config.js` :
la variante d'un joueur est TIRÉE DE SON IDENTIFIANT (même joueur, même variante, toujours —
tirée au hasard à chaque visite, la mesure ne voudrait rien dire), et elle part dans
`details.ab` de chaque événement. Deux tests : `ecoute` (panneau de trois plateformes vs
Spotify seul) et `invitation` (quel message s'ouvre par défaut). Vues `ab_ecoute` et
`ab_invitation`.

Posé aussi : le classement général des ligues et le top 50 individuel (tiroir
`#classement-sheet`, deux onglets), « Ta ligue a besoin de toi » sur l'écran de fin (rang de la
ligue, points qui manquent pour passer celle du dessus, temps restant), le compte à rebours, le
nom de ligue libre, quatre messages d'invitation au choix sur le ton du morceau, « @x a rejoint
ta ligue », le règlement (`public/reglement.html`), et la ligue de test éteinte
(`ligueBeta: ""`, drapeau `ligues.concours` en base).

⚠️ **Un piège évité au passage** : le service worker rangeait TOUTE navigation sous « ./ ».
Ouvrir le règlement aurait écrasé la copie hors ligne du jeu, et le jeu se serait ouvert sur le
règlement. `cleDeNavigation()` ne garde « ./ » que pour la page du jeu.

Un joueur ne compte que pour UNE ligue, celle où il a fait son meilleur score (`distinct on`
dans la vue) : sans ça, cinq potes qui rejoignent les cinq ligues les uns des autres feraient
monter les cinq d'un coup.

## 3 novembre 2026 — retours de la partie jouée en vrai (v44)

Premier test complet de l'artiste sur la v2 (« je suis arrivé premier de ma ligue, c'est trop
bien »). Il n'a pas pris un seul obstacle : « ça manque de difficulté ». Retours traités :
vitesse finale 5,6 → 8,4 (« à la plage, presque deux fois plus vite »), vitesse max 2,9 → 3,2,
`VERSION_COURSE` 27 ; plafond anti-triche 75 000 → 95 000 (le score parfait max monte de 18 476
à 23 050). Mesuré : joueur idéal 0 choc sur 1 118 obstacles ; les 24 « paires serrées » du
rapport sont le bouchon voulu, entré dans la fenêtre de mesure. ⚠️ Risque assumé : ~0,5 s de
visibilité devant le joueur à la plage ; `vitesseFinale` est LE curseur.
Aussi : ambiance de marché (il n'y en avait pas : seul le vocal du marchand jouait, bas et
6 s), cercle + fond assombri sur le danger des consignes, grotte du yéti à la vitesse de la
route, panneau rouge −20 %, panneau fixe en bas (il « descendait comme un avion »), contraste
(pièces à double contour, sable plus sourd, filtre plage), hélicoptère de plage, rappel de ligue
au chargement et au décompte.
Non traité, dit à l'artiste : 20 cyclistes derrière soi (le peloton est plafonné à 5 par les
paliers de pièces) ; « les couleurs des arbres au changement de biome » (défaut non identifié) ;
HUD (barre du haut, bouton pause écrasé, flou : le canvas est rendu à 1,5× sur un écran 3×).

## 8 novembre 2026 — classement général, commission, tirage au sort (v45)

Demandé par l'artiste : « un classement par ligue et un classement général », « un système de
commission », « une ligue avec 15 personnes [doit] faire un immense score », « un tirage au sort
parmi les trois premiers ». La somme de la ligue ne désigne plus le gagnant : elle reste affichée
pour l'honneur.
- `concours_joueurs` : record + commission de 10 % par pote (par appareil), rang, nombre de classés ;
  joueurs sans ligue inclus (score envoyé sous `PMCMP`). `concours_podium` : contrôle et contacts.
- Écran de fin : place au général, détail, écart avec le top 3. Tiroir : Général / Ma ligue / Les ligues.
- **`liguesParVague` passe à 0** : il refusait la création d'une 6e ligue dans la semaine, reliquat de
  la bêta, alors que 5 ligues existaient déjà.
- SQL vérifié sur un Postgres local (PGlite) ; écran vérifié avec base simulée. Plafond porté à 95 000
  dans le même fichier (il était resté à 75 000 en base).
Limites connues : le pseudo n'est pas unique (deux « tom » se confondent) ; chaque ligue a sa route,
et le score parfait varie de 20 521 à 23 050 selon la graine (12 %).

## 9 novembre 2026 — retours de partie : pièces, mouettes, explosions, ciel, accessibilité (v46)

Pièces sans contour, avec lueur et éclat quand elles font face. Mouettes dès ~59 s au lieu de ~74 s
(`MOUETTES_DERNIERES_S` 100 → 115, soit 20 % plus tôt). Turbo : tout explose, onde de choc, traînée
de feu, son `explosion`. Vibrations plus fortes au choc, essai sur iPhone. Ciel et hélicoptère en
mouvements plutôt qu'en fondus. Nettoyage : 15 variables mortes et 9 règles CSS sans élément retirées.
Accessibilité : contraste (rouge DOM #d93820, gris relevés), police minimale 11 px, zoom autorisé,
fenêtres et landmarks, focus visible. Plafond conseillé 110 000 (route changée, score parfait maximal
25 938, soit 77 814 avec le boost ×3), porté dans CLASSEMENT-GENERAL-A-COLLER.sql.
Non vérifié sur vrai téléphone : le vibreur d'iPhone (une bibliothèque de référence le dit corrigé
par Apple à partir d'iOS 26.5). Textes dessinés dans le canvas (tutos, popups) hors du test des lignes.

## 13 novembre 2026 — la ligue du bureau, et les trois verrous qui manquaient

Demandé : une ligue de test pour le bureau (« Bruno »), et l'assurance que tout est en ligne et
prêt à lancer. La relecture de la base a trouvé trois choses qui auraient cassé le lancement.
- ⚠️ **Une ligue n'avait que 6 places.** `ligues.plafond` valait 6 par défaut : le 7e membre était
  refusé (« Cette ligue est complète (21 max) » — le message mentait) alors que toute la promesse
  du concours est de monter une ligue de quinze personnes. Défaut porté à 21.
- ⚠️ **Le plafond de score était resté à 75 000** alors que le maximum humain mesuré est 77 814 :
  la base aurait refusé une vraie partie, et le joueur aurait perdu sa course sans le savoir.
  Porté à 110 000.
- ⚠️ **Le classement général n'avait jamais été collé** : la vue `concours_joueurs` n'avait ni
  `rang` ni `commission`, donc l'écran de fin et le tiroir ne pouvaient rien afficher.
- Les contacts (Insta, email, ville) étaient protégés par la seule RLS : le droit de lecture leur
  est maintenant retiré pour de bon (`revoke select` sur `joueurs`, `evenements`, `retours_beta`).
  Le jeu n'y écrit qu'en `Prefer: return=minimal`, il n'a jamais besoin de les relire.
- Tout est réuni dans **`supabase/AVANT-LE-LANCEMENT.sql`** : un seul fichier à coller, relançable,
  qui ne supprime rien (les ligues de test sortent par `concours = false`).
- Nouveau filet : **`outils/sql-concours.mjs`** rejoue les trois fichiers SQL sur un vrai Postgres
  (PGlite, en mémoire) avec les droits par défaut de Supabase, et vérifie 33 points — calcul de la
  commission, un appareil = une commission, plafonds, 21 places, confidentialité. Ajouté à
  `npm run verif` (19 tests). C'est ce test qui aurait vu la fuite de `contacts` de début novembre.

## 13 novembre 2026 — le contraste de tout ce qui est écrit, du menu à la plage

Demandé : « refaire des tests d'accessibilité contraste sur la globalité du parcours ». Le test
d'accessibilité existant passe axe-core sur chaque écran — mais axe ne voit que le DOM, et pour lui
le canvas n'est qu'une image. **Le score, « TURBO ! », les tutos, les popups, le bandeau : jamais
mesurés**, alors que ce sont eux qu'on lit en jouant, par-dessus un décor qui change tout le temps.
- Nouveau `outils/contraste.mjs` : il enveloppe `fillText`/`strokeText`, photographie les pixels
  DERRIÈRE chaque texte, repère l'encre (les pixels franchement changés) et calcule le rapport
  WCAG pixel par pixel. Puis il joue la course entière image par image, avec le pilote automatique
  (`outils/pilote.mjs`, sorti de video.mjs), turbo et jetpack compris, et photographie l'instant
  exact de chaque texte trop faible. Il finit par axe-core sur l'écran de fin, les classements,
  l'invitation et **le règlement, jamais testé jusqu'ici**.
- ⚠️ **Le score tombait à 2,38:1** (seuil 3:1 pour un grand texte) : il est écrit à même le ciel, et
  le même noir passe de 15:1 sur un ciel clair à 2,4:1 sur une montagne ou un nuage sombre. Aucune
  couleur fixe ne peut marcher — il n'y a pas de fond moyen, il y a un décor qui défile.
  Corrigé par un **liseré de la couleur opposée** sur tout le bandeau (`poser`, hud.js), la même
  grammaire que « BAM ! ». Un texte cerné se lit par le meilleur des deux, sa couleur ou son liseré,
  et ça se calcule : la paire #0d0d10 / blanc ne descend jamais sous **4,40:1** quel que soit le
  fond (4,58:1 avec du noir pur), là où le score tombait à 2,38:1. Sur une course entière, le
  5e percentile mesuré ne passe plus jamais sous 4,5:1.
- Le blanc sur le rouge de charte (#e13e26) ne tenait pas AA en petit (4,25:1) : la pastille « ×10 »
  en turbo et l'onglet de tuto passent au rouge DOM (#d93820, 4,63:1). Le rouge PEINT du décor ne
  bouge pas.
- Le popup « +2 PIÈCES » passe de 18 à 19 px : au-dessus de 18,66 px un texte gras est un GRAND
  texte au sens de WCAG, seuil 3:1 au lieu de 4,5:1 (il mesurait 3,77:1).
- **Règlement** : le rouge de charte y était resté à #e13e26 (le jeu est passé à #d93820 le
  9 novembre). Lien du pied de page sur fond crème à 3,96:1 → #b82f1b (5,2:1) ; gris du
  sous-titre et du pied de page relevés à 0,62.
- Un texte CERNÉ est jugé sur le meilleur des deux, sa couleur ou celle de son liseré : c'est le
  liseré qui le détache. Un liseré à moitié transparent ne compte pas.

## 13 novembre 2026 — audit à l'aveugle du concours : deux failles bouchées

Idée volée à un dépôt croisé sur Reddit (`apetrovCode/game-design-skills`) : faire auditer un design
par une session FRAÎCHE, qui ne reçoit que les règles et rien du raisonnement. La partie
mathématique de ces skills (cycles, stratégies dominées) ne s'applique pas à un runner — leur propre
exemple Tetris marque l'étape « N/A » — mais l'audit à l'aveugle, si. Consigne donnée : « finis dans
les 3 premiers sans être le meilleur joueur ». Huit hypothèses sont revenues, vérifiées dans le code.
- ⚠️ **La ferme de potes.** `potesActifs()` comptait les PSEUDOS distincts. Vingt pseudos créés sur
  un seul téléphone (navigation privée, 31 s de jeu chacun, dix minutes en tout) donnaient le boost
  maximum **×3 à vie** — la meilleure stratégie du concours, meilleure que recruter de vrais potes.
  La commission, elle, dédoublonnait déjà par appareil : le boost était la moitié oubliée de la même
  règle. Corrigé : **un appareil = un pote**, repli sur le pseudo pour les scores d'avant la colonne
  `appareil`, et on ne se compte jamais soi-même. Test : `classement-general.mjs` sert sept pseudos
  sortis de quatre téléphones et exige 3 potes, pas 6.
- ⚠️ **Le sabotage par pseudo.** Le garde-fou de cadence comptait `where pseudo = new.pseudo`. Les
  pseudos n'étant ni uniques ni protégés, dix scores bidons envoyés sous le pseudo d'un rival
  faisaient refuser LE SIEN, en silence. Compté par **appareil** désormais : celui qui inonde se
  bride lui-même. Test dans `sql-concours.mjs`.
- **Fausse alerte levée** : l'audit craignait qu'un joueur rattaché ailleurs puisse commissionner
  plusieurs ligues. La vue joint `par_appareil` sur `rattachement` : seuls les joueurs RATTACHÉS à
  la ligue comptent, sur leur meilleur score dans cette ligue. C'était déjà fermé.
- **Assumé, pas corrigé** : le score est calculé par le navigateur et reste forgeable (détection au
  podium + rejeu en visio, article 8) ; le parcours fixe pendant dix jours se mémorise ; 12 % d'écart
  de graine entre ligues ; le dépôt est public, donc `simulation.js` permet de calculer la meilleure
  graine et de choisir son code de ligue.
- ⚠️ **Conséquence de design à trancher** : comme tous les membres d'une ligue partagent le même
  `0,1 × T`, la meilleure ligue occupe mécaniquement les premières places du général. Le tirage
  « entre les 3 premiers » risque donc d'être un tirage **à l'intérieur d'un seul groupe**, qui gagne
  avec probabilité 1. Ce n'est pas une faille — c'est la règle voulue — mais le tirage n'arbitre
  alors plus rien.

## 13 novembre 2026 — le tirage au sort est abandonné : le premier gagne (v47)

« le reglement on s'en fout mdr pour l'instant / on prendra le premier du classement général
haha ». Deux décisions dans une phrase.

**Le tirage entre les 3 premiers disparaît.** C'était la question laissée ouverte par l'audit du
13 novembre : comme `total_i = 0,9 × S_i + 0,1 × T`, tous les membres d'une même ligue partagent
le même `0,1 × T`, donc une ligue soudée occupe mécaniquement le haut du général — le tirage
avait une chance proche de 1 de se jouer *à l'intérieur d'un seul groupe*, et n'arbitrait donc
rien. Plutôt que de tirer entre les 3 premiers **de ligues différentes** (l'autre sortie
proposée), l'artiste tranche pour le plus simple : **le premier du classement général gagne.**

⚠️ **Aucun SQL à recoller.** La vue `concours_joueurs` donnait déjà le rang ; c'est la règle
affichée qui changeait, pas le calcul. Seuls des textes et un marqueur visuel ont bougé :

- `index.html` : « À la clôture, le premier du classement général fait un morceau avec PMC et
  ses potes. »
- `src/screens.js` : le rappel sous le peloton (« Le premier du général gagne. » + temps
  restant), la règle des trois onglets, et surtout **la coupure du classement** — la ligne
  pointillée et la pastille `podium` passent du rang 3 au **rang 1** (« Le premier gagne le
  morceau »). Sur l'écran de fin, l'écart affiché n'est plus « il te manque X pour entrer dans
  le top 3 » mais « **pour passer premier** », mesuré sur le 1er et non sur le 3e
  (`net.classementGeneral(1)`).
- `public/reglement.html` : l'article 6 ne tire plus au sort, il désigne le premier ; en cas de
  non-réponse sous quinze jours le lot va au **suivant au classement** (plus de « nouveau
  tirage entre les autres participants du podium »).
- `outils/classement-general.mjs` cherche désormais « Le premier gagne le morceau » dans le
  tiroir, là où il cherchait « Tirage au sort ».

**Le règlement reste incomplet, sciemment** : ni identité de l'organisateur, ni SIRET, ni
adresse, ni nombre maximum de personnes dans le groupe qui gagne. Assumé pour la ligue du
bureau ; à remplir avant d'ouvrir plus large.

⚠️ **Un faux échec de `perf` dans le filet de cette passe** : 10,1 ms pour l'image la plus chère
(seuil 8,3). Aucun des changements ne touche au rendu — trois relances de `perf-plage.mjs` ont
donné 7,2 / 7,3 / 7,4 ms. C'était la machine (deux filets complets enchaînés), pas le jeu. Si ce
test échoue seul, le relancer avant de chercher une cause.

### Le même jour — un test qui échoue doit dire *quoi* (v48)

Le filet relancé sur une machine chargée a sorti un `classement … ÉCHEC` muet : « avec ligue :
ÉCHEC », sans un mot sur laquelle des neuf vérifications avait lâché. Sept minutes de filet pour
une information inutilisable, et rien pour trancher entre « un bug » et « relance-le ».

- **`juger(titre, essais)`** remplace la chaîne de `&&` : chaque vérification porte son nom, et
  un échec imprime « ont lâché : écart affiché, score envoyé sous ESSAI ».
- **Deux attentes en dur remplacées par la condition elle-même.** Ma ligne, en bas du classement
  général, est AJOUTÉE après coup par un second appel (`net.maPlace`) : attendre « la liste n'est
  plus vide » puis 450 ms laissait lire, sous charge, une liste encore sans moi. On attend
  maintenant qu'une ligne contienne `@pmc`. De même, le score part en tâche de fond : on attend
  qu'il soit arrivé (jusqu'à 5 s) au lieu d'espérer qu'il le soit.
- Vérifié : trois passages de suite, machine saturée par trois `yes > /dev/null`, trois fois vert.

## 15 novembre 2026 — retours de test sur iPhone 16 : alléger, espacer, rendre lisible (v49)

Une partie complète testée sur iPhone 16, puis une liste de retours. Tout a été fait sauf ce qui
est noté en bas. `VERSION_COURSE` 28 → 29 (lait, espacement et tailles changent la route).

**Retiré, demandé** : « Plus tu as de potes dans ta ligue… » (chargement et décompte),
l'encart jaune « TES POINTS +0 % » de l'écran du cycliste (« juste, les gens font leur
cycliste »), le chapeau « aucun » (« les gens doivent nécessairement choisir un chapeau », trois
puces = une ligne nette ; un « aucun » déjà enregistré devient une casquette), le sprint du
dimanche (« il faut absolument que tu enlèves le truc » — `config.sprintDimanche: false`, le
code reste), « L'album est sorti » sur le menu, les cartes « 1 tap = 1 saut » et « Arrivée »
(« c'est logique »), tout texte au départ (« tu mets juste 3, 2, 1, c'est parti »), les
onomatopées des explosions (« on veut juste l'animation »), et sur l'écran de fin « Meilleur
score · N potes maximum » et « Tes potes te donnent +60 % ». « Ligue CODE · copier » passe sous
le classement (« c'est trop bizarre que ça soit là »).

**« Joue avec tes potes » refaite** : « je fais jouer des gens, ils n'ont pas compris. Ils
pensent que plus il y a de gens en vélo dans leur partie, plus ça fait de points. » L'ancienne
carte montrait justement des cyclistes qui arrivent… La nouvelle montre le vrai mécanisme : un
score de 1 000, « Invitation envoyée à @lea », « @lea a rejoint ta ligue · +10 % », le score
MONTE (il ne saute pas), puis quatre autres en accéléré jusqu'à 1 500, +50 %.

**Contours → ombres.** « L'accessibilité est beaucoup trop augmentée, c'est pas beau du tout. Je
préfère que tu mettes une ombre à la place, mais pas de contour autour du texte. » Les liserés
du 13 novembre sont partis, partout. À leur place : un halo doux de la couleur opposée (doublé
sous 20 px par une passe d'ombre seule), une ombre portée sous le décompte, une ombre doublée
sous les popups. ⚠️ Le test `contraste` ne savait pas juger une ombre — il la prenait pour de
l'encre et jugeait la lettre contre un fond qu'elle ne voit pas. Il dessine maintenant l'ombre
seule, puis la lettre seule, et mesure chaque pixel d'encre contre le fond ombré. Résultat : 0
texte illisible, 0 juste, sans un contour. Moins garanti qu'un liseré, assumé.

**Le turbo se comprend** : bulle blanche autour du cycliste + anneau qui se vide en 5 s, rien
d'écrit. Explosions à la taille de l'objet (la boule montait à 2,9 unités de rayon, elle
s'arrête à ~1,2), moitié moins d'éclats. Le lait bu fait une onde blanche, plus une explosion.
**Lait deux fois moins présent** (tous les 96 rangs : 420 → 220 briques sur 20 graines).

**Lisibilité de la route** : obstacles espacés (+3 rangées partout, mou minimal 3 : 1 833 → 1 584
chocs pour le joueur immobile, −14 %) ; chat, chien, botte ×1,3, poule ×1,15, tous toujours au
tap ; **le fond s'efface** derrière un voile atmosphérique, la route et ce qui y roule restent
nets (« beaucoup trop d'éléments au même plan, il n'y a pas de contraste ») ; jetpack ×1,5 avec
un anneau qui bat, et une main qui reste appuyée après la prise (« j'ai pris le jetpack, j'avais
même pas compris ») ; les phares d'un bus éjecté ne balaient plus l'écran pendant son salto.

**Pause** : « VIBRATIONS » ne tenait pas dans sa colonne de 62 px, la coche s'écrivait dessus
(iPhone 16) — colonne à 92 px.

⚠️ **Découvert en route — le test `perf` était trompeur.** Il mesure l'image à 30 s ; avec le
lait tous les 48 rangs, il tombait en plein turbo, où les explosions vident la route. Avec deux
fois moins de lait, il mesure une image NORMALE — et la version en ligne y coûtait déjà
8,0–8,3 ms (seuil 8,3), vérifié sur une copie de la version en ligne. Profileur : les étals du
marché, à 35 % de l'image (un cube par fruit, deux étages). Simplifiés (un tas par cagette,
quelques fruits dessus) : 6,6 ms. C'est aussi ce qui était demandé pour les décors de fond.

**Pas fait, à dire** : les gros animaux (cochon, vache, mouton) n'ont pas été agrandis — ils
passeraient à un autre geste ; les décors du fond sont voilés et le marché simplifié, mais les
autres biomes n'ont pas été redessinés pièce par pièce.

## 15 novembre 2026 (soir) — le nom de la ligue devient le lien

Demandé : « il faut que les gens puissent rentrer le nom de la ligue s'ils veulent, et après tu
crées l'URL et toutes les liaisons avec WhatsApp ». Le champ « nom de ta ligue » existait, mais
ne servait qu'à l'affichage du classement : le lien restait un code de 5 lettres au hasard.
Désormais le nom EST le code (« Les Gamers » → `?ligue=lesgamers`), vérifié libre avant
création, affiché en direct sous le champ, repris dans le message envoyé. Pas de SQL : la
colonne `code` n'a aucune contrainte de longueur. Nouveau test `ligue-nom` (16 vérifications).

## 21 novembre 2026 — audit des écrans : plus d'ombre, cibles de 44 px, moins de texte

Demandé : « fais toi-même un audit […] optimisé pour tous les téléphones, les bonnes tailles
de boutons, un gros sujet d'ombre très moche, je veux pas d'ombre derrière les textes », puis,
en voyant les captures : « ça fait beaucoup trop de texte par écran ».

- **Nouvel outil `outils/audit-ecrans.mjs`** (dans `npm run verif` sous le nom `ecrans`) : chaque
  écran sur 9 tailles (320×568 → 430×932, paysage, iPad, ordinateur). Mesure la zone SENSIBLE de
  tout ce qui se touche (≥ 44 px, `::after` et `<label>` compris), le texte coupé ou hors écran,
  les corps < 11 px. Premier passage : 371 défauts sur téléphone (puces à 26 px, liens à 16 px,
  champs à 30 px, cases à 16 px). Après : 0.
- **Plus aucune ombre ni contour sous un texte du canvas** (`shadowBlur`, `strokeText`) : le score
  et le bloc potes sont sur des PLAQUES blanches à bord noir (`hud.plaque`), le décompte 3-2-1 sur
  le sticker rouge de travers, les « +2 PIÈCES » / « −1 POTE » / JETPACK / fantôme en pastilles.
  Troisième réponse au même problème (liseré le 13, halo le 15, plaques le 21) : ne pas revenir
  aux deux premières.
- **Cibles** : les puces et les liens gardent leur taille, c'est leur zone sensible qui déborde
  (`::after`) ; champs, boutons « petits », curseurs et cases grandissent pour de bon.
- **Texte coupé partout** : paragraphe « ton village s'écrit… » supprimé, intro de la ligue en une
  phrase, « ou rejoins un pote », plus de lien répété sous le code, bots en une ligne, bloc
  concours de fin raccourci, une seule information sous chaque pseudo du classement.
- Fin de course : le NOM de la ligue (plus le code espacé qui passait à la ligne) et « copier le
  lien » ; la carte ne monte plus sous le bouton ♪ sur 320 px ; les milliers s'écrivent avec une
  vraie espace (« 113 000 », l'espace fine disparaissait en gras).

### Même jour, deuxième passe — le système (DESIGN.md) et trois écrans refaits

Retour sur les captures : « trop d'informations […] c'est de l'AI slop […] les tailles de typo,
qu'est-ce que c'est que ça […] fais un design system ». Fait :
- **`DESIGN.md`** + jetons CSS (`--t-xs/s/m/saisie/titre`, `--ls-*`, `--e1…5`) ; 91 déclarations
  de police ramenées dessus par script.
- **Fin de course** : score, puis LE classement (3 premiers du général + ma ligne encadrée à mon
  rang), un **éclair + nombre de potes** à côté des totaux bonifiés (on le touche : carte
  « Bonus »), « Classement → », Rejouer, Inviter. Supprimés : l'encadré « Classement général »,
  le détail record + commission, la phrase de clôture, le temps restant, le nom de ligue à
  copier, le relais, le classement de ligue (il est dans le tiroir).
- **Ma ligue** : le nom en titre serif, Inviter, le peloton, Jouer. Plus de code à copier, de
  lien, de phrase sur les bots, de clôture.
- **Créer / rejoindre** : une ligne, deux champs encadrés identiques. **Inscription** : trois
  champs encadrés, plus de pictos ni de « Pour aller plus loin ».

### Même jour, troisième passe — retours de jeu sur ordinateur

- **Chapeau** : l'aperçu du menu montrait la couronne du premier de la ligue à la place du
  chapeau choisi (les puces semblaient cassées). L'aperçu montre le chapeau ; la couronne reste
  en course.
- **Bandeau** : « PROCHAINE ÉTAPE / 1 PIÈCE » remplacé par les pièces dessinées (une par pièce
  à ramasser ; au-delà de 6, une pièce et « ×12 »).
- **Turbo** : plus d'anneau du temps ; plus de SOUFFLE à 2,6 rangées (tout explosait avant le
  contact, même ce qu'on évitait) — n'explose que ce que la boîte de collision touche ;
  l'éjecté fait un saut, un tour, et disparaît (0,8 s au lieu de 1,5 s).
- **Lait** : une brique tous les 192 rangs (96 avant).
- **Panneau « attention »** : véhicules seulement (skieur et mouette n'en ont plus).
- **Piétons** : 25 % plus épais sur la route, boîte de collision alignée (0,75).
- **Plage** : l'hélicoptère est remplacé par un avion qui traîne « CECI N'EST PAS GTA » (18 s de vol).
- **Bonus** (éclair) : texte réécrit. Liens d'écoute : déjà sur le titre « J'ai un pote »
  (`plateformesTitre`) ; les libellés disent maintenant « Écouter le morceau ».
- **Paysage** : rien à activer, le jeu et les menus s'adaptent quand on tourne le téléphone
  (vérifié en 844 × 390 par `outils/audit-ecrans.mjs`).

### Même jour, quatrième passe — invitation, animation des potes, vue ordinateur

- **Créer sa ligue** : plus de « Ton lien : … » sous le champ.
- **Tiroir d'invitation** refait : un menu déroulant pour la phrase d'accroche (la première :
  « Joue avec moi dans le jeu « J'ai un pote ». », `config.messagesInvitation`), COPIER LE LIEN,
  cinq icônes sur une ligne (WhatsApp, Messages, Snapchat, Instagram, TikTok). Instagram et
  TikTok copient le message (ni l'un ni l'autre n'a de lien de partage de texte).
  ⚠️ L'A/B des phrases d'invitation est arrêté (`variantes.invitation` = une seule valeur).
- **« Joue avec tes potes »** (carte d'avant-course) : deux invitations au lieu de cinq, lentes —
  l'enveloppe, puis le vélo « @ines a rejoint ta ligue », puis le score qui monte. 9,6 s.
- **Écran couché** (ordinateur, téléphone tourné) : 15 unités de haut au lieu de 11 (`scene.setViewport`).
- **Mouettes** 35 cm plus haut (bas 2,75 ; à 2,8 + 0,5 un saut n’en touchait plus qu’une sur deux, `mesurer.mjs`). Leur projecteur n'arrive plus après coup : une mouette
  croisée pendant un turbo ou une consigne compte comme vue.
- **Piétons** en rouge ou en blanc. Banderole : « CE JEU N'EST PAS GTA 6 ».
- Non traités, faute de cas précis : la « fausse semi-3D » des poules et objets, des pièces
  « dans des objets » (le test `conflits` n'en trouve aucune), le bug Android sur la plage.

### Même jour, cinquième passe

- **`VERSION_COURSE` 29 → 30** : le parcours a changé dans la journée (lait tous les 192 rangs,
  mouettes relevées, piétons épaissis) et change encore ici (traînées de pièces).
- **Pièces au sol** : une traînée demande 12 rangées libres (8 avant) et se pose au MILIEU ;
  elle tombait à 2 rangées d'un obstacle, là où l'on retombe encore du saut. Score parfait
  moyen 21 400 → 19 800 (moins de pièces, toutes prenables).
- **Projecteur** : le tap qui le ferme coupe aussi les taps des 0,6 s suivantes (un double tap
  sautait dans la mouette). Brique de lait : « Tu es invincible pendant 5 secondes. »
- **Grand écran** : jamais plus de 2,6 Mpx à peindre (le plein écran d'un ordinateur en faisait 5,2).
- **Plage** : voile du fond épaissi (+0,22) pour détacher ce qui roule sur la route.
- Skieur du décor dans le sens de la course ; avion 20 % plus petit ; phrase de la carte
  « Joue avec tes potes » : « Plus tu invites de potes, plus tu as de chances de faire un
  meilleur score. »

## 22 novembre 2026 — lancement

- **Adresse officielle** : https://la-ville-est-belle-pmc.fr/jai-un-pote/ (la v2 y remplace la v1).
  `deploy.sh` publie le même build aux deux adresses ; `lienJeu` pointe sur le domaine ; le
  `deploy.sh` du premier jeu construit désormais ce dossier depuis la v2.
- **Clôture au jeudi 31 décembre 2026, 12 h** (config + règlement ; la base se règle par
  `supabase/REMISE-A-ZERO-LANCEMENT.sql`, qui vide aussi les données de test).
- Règlement : organisateur rempli depuis l'avis SIRENE. Restent l'email de contact et le nombre
  maximum de personnes du lot.
- `?zero` et `?premiere` n'effacent plus que les clés `jp2…` (origine partagée avec le premier jeu).
- Passage sous WebKit (moteur de Safari) et Chrome, 12 gabarits de l'iPhone SE au 1920×1080 :
  inscription → course → fin sans erreur, 60 images/s. Simulé, pas sur de vrais téléphones.

## 24 novembre 2026 — retours d'une testeuse, et un joueur invincible

Retours pris à l'oral pendant qu'une amie jouait (village « Bobville », ligue créée seule).

- **« Inviter des potes » pas assez clair** : elle a tapé sur l'encadré jaune « Ta ligue est
  créée » puis sur un « Bot », pris pour des boutons ; avec des potes dans la ligue, JOUER était
  rouge comme INVITER. Maintenant INVITER est le seul bouton rouge, l'encadré et les étiquettes du
  peloton sont du simple texte, et le bonus s'affiche en gros au-dessus du bouton : « Ton bonus
  +0 % · chaque pote invité qui joue : +10 % sur tous tes points. 5 potes = +50 % » (« ce que je
  veux, c'est que les gens invitent le plus de gens possible […] il faut que j'arrive à
  extrêmement bien l'expliquer »). Même phrase sur la carte « Joue avec tes potes ».
- **Le saut tenu et le double saut n'étaient pas compris** (« le truc que j'ai pas expliqué ») :
  carte « Sauter » remise dans « Comment jouer », entre le son et les potes — tape / reste appuyé /
  re-tape en l'air, avec la courbe de chaque saut. ⚠️ Renversement assumé de la carte
  « 1 tap = 1 saut » retirée le 15 novembre : le tap va de soi, l'appui et le re-tap non.
- **Brique de lait** : « qu'elle appuie une fois pour passer et qu'on lui rajoute un deuxième écran
  qui dit qu'elle est invincible » → projecteur en deux écrans.
- **Jetpack à la première partie** (« à la partie d'initiation, un jetpack qui apparaît après
  1 minute, et après on garde le même ratio ») : `jetpackPremierePartie`, vers 60 s.
- **BUG — un joueur invincible toute la course, sans brique de lait, puis plus rien d'un coup.**
  Cause : `reviveShieldUntil` (bouclier de fin de turbo et de reprise) est une date sur l'horloge
  du morceau, et `resetRun()` ne le remettait pas à zéro. Une course finie sur un turbo vers
  150 s rendait la suivante invincible de 0 à ~150 s — tout ce qu'on percutait était éjecté, sans
  coût. Reproduit (159 s de bouclier au départ de la course suivante, 20 chocs sans perte),
  corrigé, gardé par `outils/bouclier.mjs`. ⚠️ Des scores du concours ont pu en profiter
  (seulement chez qui a rejoué juste après un turbo ou un « Continuer » tardif) : ils sont
  dans la base, rien ne les distingue.

## 20 décembre 2026 — un pseudo et on roule

Lecture du tableau de bord (62 visites, 40 joueurs, 16 ont roulé) : **56 % des visiteurs
quittent le menu avant leur première course**, et les invitations ne donnent aucune course.
Le menu demandait trois écrans avant de jouer, le premier exigeant pseudo ET Insta. Demande :
« avance sur ce qui te semble le plus cohérent et fais bien les tests qu'il faut ».

- **Départ rapide** : au premier passage, le pseudo seul, et « Jouer » lance la course. Le
  cycliste et la ligue viennent après la première course, par « Menu ».
- **L'Insta passe sur l'écran de fin** : « Ta ligue peut gagner le concours : laisse ton Insta,
  qu'on te prévienne. » Il n'est plus obligatoire : la décision « identité = pseudo + Insta »
  tient toujours pour le concours, mais on le demande au moment où le joueur a une course à
  défendre, plus comme péage avant d'avoir joué.
- **Suivi ciblé** pour la prochaine lecture : quel champ fait partir (`champ` touché/rempli),
  combien donnent leur Insta à la fin (`insta_demandee` → `insta_donnee`), ce qui tue
  (`mort.cause`), et les sorties que `visibilitychange` ne voit pas (`pagehide`, fermeture du
  navigateur intégré d'Instagram).
- Test `outils/depart-rapide.mjs` (joueur neuf de bout en bout, dans `npm run verif`).


## 20 décembre 2026 — concours de Noël, remise à zéro

Demandé : « le concours, on va le démarrer pour Noël […] on donnera la réponse le dimanche 3 à
18 h […] les résultats seront annoncés sur Instagram », puis « tu repars tout à zéro à partir
de maintenant ».

- Base : `supabase/REMISE-A-ZERO-NOEL.sql` exécuté dans le SQL Editor. Ouverture 20 déc.
  15 h 45, clôture 3 janv. 2027 18 h (heure de Paris). 11 scores archivés dans
  `archive.ligue_scores_noel_2026` (rattrapable, requête de retour en bas du fichier), 0 en jeu,
  ligues et fiches joueurs gardées.
- Jeu : `concoursFin` (repli) au 3 janv. 18 h, record local sous une nouvelle clé
  (`jp2RecordNoel`), cache `jp2-v53`.
- Règlement : nouvelles dates, parties d'avant le 20 déc. exclues, annonce Instagram le
  3 janv. à 18 h. ⚠️ Clôture et annonce à la même heure (choix de l'artiste) : la vérification
  des premiers (article 5) se fait après l'annonce, sous réserve.

## Retours téléphone du 20 décembre 2026 (Safari puis Instagram, joueur neuf)

« Les gens, ils jouent à un jeu, ils lisent pas » ; « S'abonner sur Spotify à PMC, c'est quand
la personne, elle meurt une deuxième fois » ; « à la deuxième partie, tu dis attention, pour
avoir un meilleur score, je te conseille d'inviter des potes dans ta ligue […] C'est vraiment
le plus important ».

- Invitation des potes sortie de l'explication du départ ; pause dédiée au début de la
  2e partie (événements `invite_pause_vue`/`_clic` pour comparer au reste du funnel).
- Abonnement PMC : seulement à partir de la 2e mort, jamais sur le REJOUER de fin.
- Écran de fin : bouton MENU retiré, « Ta ligue a besoin de toi » masqué, « Ta ligue peut
  gagner le concours, laisse ton Insta » → « Voilà ton score ! ».
- Projecteurs réduits à un écran (« LAIT = INVINCIBLE »), « Tape, tiens, re-tape » retiré.
- Ligue = nom du village. Plage moins délavée. Barre de progression plus grosse, drapeau plus
  bas. Jetpack recollé au dos. Jetpack + mouette : la mouette est balayée (le joueur
  « appuyait, il ne se passait rien »). Clavier : plus de double glissement de la carte.
- Pas fait : le réparateur de lampadaire (optionnel), les lampadaires « à défaut » non
  reproduits en capture.

## 21 décembre 2026 — la course avant le pseudo

- Tableau de bord du jour : 74 joueurs, 50 ont couru, 21 ont chargé le jeu sans courir. Le premier
  écran ne demande donc plus rien : « Jouer », la course, puis le pseudo sur l'écran de fin.
- Le score d'un joueur sans pseudo attend dans son téléphone et part quand il en donne un.
- Les liens envoyés en message privé portaient `?zero` : chaque réouverture effaçait le joueur. Le
  jeu l'ignore quand `src=ig-dm`, et PMC Publisher ne le met plus.
- Clavier Android : l'estimation comptait la barre « ^ v OK » de l'iPhone, la carte montait 18 px
  trop haut puis redescendait sur « Mon profil ».
- Ligue : retour d'un joueur, « mon pote n'a pas pu faire de ligue ». La base marche (7 ligues créées
  depuis le 24 novembre), mais l'écran de fin n'avait aucun chemin vers la création et « Inviter »
  partageait un lien sans ligue. Le bouton dit maintenant « Créer ma ligue » et la crée sur place.
- Ordre voulu par Paul : jamais de ligue à la première arrivée, mais proposée dès qu'on rejoue ou
  qu'on revient. Un joueur revenu sans avoir laissé de pseudo restait en départ rapide et ne voyait
  jamais la ligue : une partie jouée suffit maintenant à lui ouvrir pseudo → cycliste → ligue. L'invité, lui, garde le départ rapide.
- Tests : serveurs attachés à `localhost` et port réel relu. Un autre projet ouvert sur le même port
  passait inaperçu, et le test `tuto` jugeait alors la mauvaise page. Pas 127.0.0.1 : le service
  worker s'y installe et contournerait la base simulée.

## 21 décembre 2026 — 1 min 55 à 2 min 17 adoucies

- Causes relevées en base entre 2 min 00 et 2 min 15 : 14 chutes sur 28 (cause connue) sur un piéton,
  7 sur une mouette. Le dernier choc à +2 potes n'y était pour presque rien (vérifié en simulation).
- Piétons par deux au lieu de trois, plus de mouette au milieu, +0,25 s dans le groupe et +0,9 s
  avant chaque obstacle. Route identique au rang près avant 108 s.
- Joueur simulé qui rate plus quand ça s'enchaîne, 200 courses, chutes entre 120 et 130 s parmi ceux
  qui y arrivent : 11 → 3 % (rate 10 %), 22 → 16 % (15 %), 41 → 16 % (20 %).
- `VERSION_COURSE` gardée à 30 : la changer aurait vidé le classement des ligues en plein concours.
- `npm run verif` lance ses tests par quatre, `perf` seul.

## 22 décembre 2026 — tableau de bord refait

- « un dashboard de l'app pour que je puisse faire du contenu et voir ce qu'il se passe,
  directement sur le site ». La page d'avant le lancement est réécrite à la même adresse : chiffres
  de la période, faits à raconter avec image story, dernières courses, classement, provenances,
  parcours, tenue en course. Aucun changement dans la base.

## 23 décembre 2026 — les ligues sont fermées

- Une fan : « est ce que y a des inconnus qui peuvent rejoindre notre ligue ? ». Oui : le code était
  le nom, et le nom est au classement. Paul : « Ferme les ligues ».
- Le nom reste l'identifiant public (changer les codes aurait changé les routes et vidé les
  classements en plein concours) ; un secret séparé, dans le lien, fait entrer. Les membres en place
  restent et reçoivent leur nouveau lien. Les anciens liens par le nom ne font plus entrer personne.
- Le bonus compte des personnes, plus des appareils.
- Trouvé au banc d'essai : l'appareil devenu illisible, le contrôle des scores (qui le lit avec les
  droits du joueur) aurait refusé TOUS les scores. Il tourne maintenant avec ses propres droits.
