# CLAUDE.md — « J'ai un pote v2 » (jeu de campagne PMC)

## Avant toute chose

- **Ce fichier décrit le jeu TEL QU'IL EST.** Quand une décision change, on remplace la ligne
  concernée ici, on n'empile pas de compte rendu daté. Le récit daté (avec les mots de l'artiste)
  va en bas de **`JOURNAL.md`**, à ne lire que pour savoir *pourquoi* une décision a été prise.
- **`ARCHITECTURE.md`** : la technique (perspective, gameplay en hauteur, base, domaine, pièges
  de rendu), puis l'héritage de la v1. Le code et `public/config.js` font foi quand un document
  les contredit.
- Les **commentaires du code** disent au présent ce que fait le code et pourquoi ; jamais de
  date, d'historique de valeurs (« 5 → 3 ») ni de citation de demande — ça, c'est git et le
  journal. `node outils/commentaires-seuls.mjs` prouve qu'une retouche de commentaires n'a pas
  touché au code.

## Résumé

Second jeu de PMC, calé sur le morceau *J'ai un pote* (173,65 s) : runner de campagne à vélo,
**une seule voie, vue de profil** (Jetpack Joyride / Zombie Tsunami), **contre-la-montre de la
durée du morceau**. Les pièces font venir des potes, qui multiplient les points ; les ligues
entre amis partagent la même route. Cible : navigateur mobile, **Safari iOS et navigateur
intégré d'Instagram d'abord**, portrait natif.

- En ligne : **https://pmcmp3.github.io/jai-un-pote-v2/** (dépôt `pmcmp3/jai-un-pote-v2`) ;
  sous-domaine `pote.la-ville-est-belle-pmc.fr` prévu (ARCHITECTURE §4).
- Lien à donner pour tester comme un nouveau joueur : **`?9&premiere`** (vide les caches, efface
  tout, ligue de démo vide).
- Mise en ligne : **`./deploy.sh "message"`** — il lance d'abord le filet (`npm run verif`) et
  refuse de déployer si un test échoue. Après chaque mise en ligne : vérifier le nom du cache
  dans le `sw.js` servi (`jp2-vNN`, à incrémenter dans `public/sw.js` à chaque version).
  Le service worker range la page sous `./` quel que soit le lien : ne jamais remettre un repli
  `caches.match(req)` nu sur une navigation (hors réseau, `?ligue=…` ne trouvait rien → page
  blanche, « Returned response is null » sur Safari).
- La v1 (`jai-un-pote/` du dépôt `pmcmp3/la-ville-est-belle`, où tourne la bêta fermée) ne
  reçoit pas les changements de la v2.

## Règles techniques non négociables

- **Vanilla JS + Canvas 2D + Vite.** Pas de framework, pas de moteur 3D, aucune dépendance
  runtime (`playwright-core` n'est qu'un outil de test).
- **Boucle à pas de temps fixe** (120 Hz) ; horloge maîtresse = **Web Audio API**.
- **`public/config.js` = SEUL fichier de réglages**, jamais de logique de jeu dedans.
- **iOS** : `AudioContext` débloqué sur geste utilisateur, dans la pile d'appel du geste.
- **Jamais la base Supabase de la v1.** Dépôt `pmcmp3/la-ville-est-belle` : depuis le 22 novembre 2026
  (lancement, demandé), `deploy.sh` y publie le build dans le SEUL dossier `jai-un-pote/` de sa branche
  `gh-pages` (adresse officielle https://la-ville-est-belle-pmc.fr/jai-un-pote/, où la v2 remplace la v1).
  Rien d'autre n'y est touché, jamais de push forcé. Même origine que le premier jeu : `?zero` n'efface
  que les clés `jp2…`.
- Toute modification du générateur ou des règles de route : **`VERSION_COURSE += 1`**
  (`regles.js`). ⚠️ Cela vide le classement de TOUTES les ligues (filtré sur la graine). Pendant un
  concours, une retouche qui ne fait que faciliter une fenêtre peut garder la version : décision à
  dire à Paul (c'est le cas du passage adouci).
- **`npm run verif` doit être vert** avant toute mise en ligne (voir « Le filet »).

## Le jeu aujourd'hui

### Gestes et saut (`input.js`, `main.js`)
- **Tap = saut, appui maintenu = saut plus haut, re-tap en l'air = double saut** (avec salto) ;
  swipe vers le bas = roue arrière (décoratif). Le saut part au toucher.
- **Son du saut** : un tout petit clic au toucher (sol5), un autre au second tap (ré6) ; RIEN en
  l'air (ni souffle ni roue libre — la roue libre ne joue qu'après l'arrivée).
- **Écraser une petite bête** (poule, poule jetée, chat, chien, cochon, mouton) : lui retomber
  dessus PAR LE DESSUS (on descend et on était au-dessus d'elle au pas d'avant) = rebond, aucun
  coût, la bête s'aplatit (`parDessus`/`ecraser`, main.js). De face, elle fait toujours mal.
- ⚠️ Android rejoue chaque toucher en événements souris : `input.js` ignore toute souris qui
  suit un toucher de moins d'une seconde (sinon un tap = un double saut).

### La route (`rows.js`, `regles.js`, `simulation.js`)
- Une **chaîne** d'obstacles : l'écart entre deux espèces vient de la physique du saut
  (`ecartMin`, à la vitesse LOCALE). Espèces tirées de paquets de **12** mélangés par la graine.
- La **famille de saut** d'une espèce (tap / appui / double) est CALCULÉE (`familleDe`) au pire
  cas, la vitesse MINIMALE ; tout ce qui roule est au double saut. Collisions par boîtes
  (`KINDS`), la taille d'un humain compte.
- ⚠️ **Le sol n'est pas toujours 0** : tout se compare à `rows.solAt(v)` (halles, collines,
  toits de voitures et de véhicules montables).
- Moments de course : **halles** (marché avec étals et marchand, bowling, gare avec TER),
  **convoi de cars**, **montagne d'hiver** (une colline, route enneigée, chasse-neige, skieurs,
  bonhommes), **bouchon** de voitures garées, **plage** sur les 30 dernières secondes (coucher
  de soleil, baigneurs, buggys). Véhicules en face (voiture, car, tracteur, chasse-neige, buggy),
  piétons en groupes grandissants.
- **Passage adouci** (115 → 137 s de course, `DOUX_*` et `passageDoux`, rows.js) : piétons par
  deux au plus, aucune mouette dans leurs groupes, plus de temps entre les obstacles. C'était là
  que la plupart des joueurs tombaient (vitesse et groupes grandissaient ensemble). La fin reste
  le moment le plus dur.
- **Mouettes** (dès ~70 s, les 100 dernières secondes) : elles VOLENT vers le joueur (type « contresens », panneau
  attention) au-dessus de la tête, à DEUX hauteurs (`envolMouette` : bas à 2,4 ou 2,9) (famille « sol » : on passe DESSOUS en roulant, le
  moindre saut s'y cogne), pièces au sol de part et d'autre. Projecteur à la première
  (« Attention, les mouettes ! »). Posées entre deux obstacles sans double saut (⚠️ jamais à
  côté d'un véhicule à double saut) et dans les groupes de piétons, 4 fois sur 5 : 4 à 10 par
  course. ⚠️ Écart AVANT compté sur la retombée d'un saut TENU (au moins) + 0,4 s, APRÈS
  + 0,4 s : avec la retombée d'un simple tap et 0,3 s, un joueur qui tenait son saut retombait
  dans la mouette (vécu par l'artiste ; le « joueur maladroit » de `mesurer.mjs` en touchait
  107 sur 20 graines, 0 maintenant — vérifié par le test `regles`).
- ⚠️ **Toutes les pièces sont prenables** : aucune pièce AU SOL entre le décollage et
  l'atterrissage d'un obstacle (rows.js, étape 4 ter). Mesuré par `outils/pieces-timing.mjs` :
  le joueur parfait n'en prenait que 95,9 % ; 100 % maintenant (le bouchon se prend par un
  PETIT saut sur la première voiture, puis on roule sur les toits — le score parfait,
  `simulation.js`, suit ce chemin). Une erreur de timing de ±0,1 s garde 99 % des pièces.
- **Bouchon** (3 voitures garées, on roule sur les toits) DEUX fois : vers 85 s et 15 s avant
  la fin, les trois voitures sur une route libre et plate.
- ⚠️ **Quitter un obstacle n'est pas un choc** (checkMember) : rouler hors du toit de la
  dernière voiture du bouchon touchait sa carrosserie par le balayage du pas.
- **Chacun dans son décor** (`auDecor`, `aCheval`) : rien n'est habillé pour une autre rangée
  que la sienne, rien ne chevauche une frontière de biome.
- Une **ligue = une graine** (`graineLigue`) : même route pour ses membres ; sans ligue, graine
  au hasard. La courbe de difficulté est la même pour tous.
- Score parfait simulé (`simulation.js`) affiché au menu et à la fin. Joueur idéal scripté :
  0 choc ; joueur immobile : touche tout (`outils/mesurer.mjs`).

### Pièces, potes, turbo
- Les pièces **dessinent le geste** (arc au-dessus de chaque obstacle), pièce double au sommet
  d'un double saut. Paliers de potes, rachat et coût des chocs : `config.js`.
- **Difficulté qui monte** : vitesse max 3,2 puis finale 8,4 (≈ 22 rangées/s sur la plage, contre
  4,4 au départ : on lit moins longtemps ce qui arrive — ~0,5 s de visibilité devant soi à
  la fin, `cameraJoueurX` finit à 0,2). ⚠️ Plus vite = scores plus hauts : le score parfait
  maximal est de 23 050 (×3 avec le boost de ligue), le plafond anti-triche de la base est à
  95 000 (`outils/plafond.mjs`, `supabase/CORRECTIF-PLAFOND.sql`), le paquet « finale » (presque tout roule) dès le 4e paquet, un choc coûte +1 pote
  dès 30 % de la course et +2 dès 65 % (`chocPlusDeuxApres`), racheter un pote coûte 12 puis
  jusqu'à 35 pièces. Mesuré par `outils/difficulte.mjs` (joueur qui rate 5/10/15/20 % des
  obstacles, vraie économie) : à 5 % de ratés il meurt dans 23 % des courses (7 % avant), à
  10 % dans 63 % (40 % avant). ⚠️ Mourir = un choc SANS pote : tant que le rachat est bon
  marché, un bon joueur est immortel — c'est l'économie qu'il faut regarder d'abord.
- **Multiplicateur ENTIER** (`regles.multiplicateur`) : 3 potes = ×3, 5 potes = ×5, ×1 en
  dessous de deux ; ×2 en plus au turbo. Jamais de demi-multiplication à l'écran (le boost de
  ligue, lui, reste en pourcentage). Un choc coûte des potes ; seul le joueur meurt.
- ⚠️ **Le bouclier (`reviveShieldUntil`) est une date sur l'horloge du MORCEAU**, qui repart de
  0 à chaque course : `resetRun()` le remet à zéro. Oublié, un turbo fini (ou un « Continuer »)
  à 150 s rendait la course SUIVANTE invincible jusqu'à 150 s — vécu par un joueur le
  24 novembre 2026, en plein concours. Gardé par le test `bouclier`.
- **Brique de lait** : turbo 5 s, invincible, points doublés ; ce qu'on percute est éjecté.
  Plus grande qu'une pièce, avec un halo qui pulse au rythme du morceau. ⚠️ **Une tous les 96
  rangs** depuis le 15 novembre 2026 (48 avant : « je suis tout le temps invincible »). Le
  turbo se VOIT : une **bulle blanche** autour du cycliste et un **anneau qui se vide** en 5 s
  (`bulleTurbo`, main.js). Explosions à la taille de l'objet, **sans onomatopée écrite** (plus
  de « BOUM ! », « PAF ! », « TURBO ! »). Un véhicule éjecté n'éclaire plus la route
  (`props.couperFaisceaux`) : ses phares balayaient l'écran pendant le salto.
- **Espacement** : `ESPACE_EN_PLUS` (3 rangées) s'ajoute partout à l'écart physique, et le mou
  aléatoire ne descend plus sous 3 (15 novembre 2026, « espace beaucoup plus les éléments »).
- **Petites bêtes et bottes de foin agrandies** (15 novembre 2026) : chat, chien, botte ×1,3,
  poule ×1,15. Toutes restent au TAP (`node outils/familles.mjs`) — au-delà, la poule passait à
  l'appui maintenu.
- ⚠️ **Aucun conflit entre objets et récompenses** : aucune pièce ni brique de lait dans un
  obstacle, ni sur le passage d'un véhicule venu d'en face pendant qu'il est à l'écran
  (`balayageVisible`, rows.js), et **aucune pièce à moins de 3 rangées d'une brique de lait**
  (`LAIT_ISOLE` : on cherche une place loin des arcs, sinon les pièces voisines s'effacent — le
  quota de briques reste le même pour toutes les graines). Gardé par le test `conflits`.
- **Jetpack** à la **première partie** de chaque joueur (vers 60 s, `jetpackPremiereTempsS`),
  puis une partie sur cinq (la 3e, la 8e…, vers 70 s), posé hors du générateur (une course à jetpack peut dépasser
  le score parfait). ×1,5 et un anneau qui bat depuis le 15 novembre 2026 (« je suis tombé
  dessus sans faire exprès ») ; après la prise, une **main qui reste appuyée**
  (`hud.renderHoldHint`) jusqu'au premier appui.

### Le temps
- ⚠️ **Deux horloges** : `clock.now()` = le morceau (chrono, nuit, soleil, fin) ; `tMonde()` =
  le monde, qui prend du retard pendant le ralenti du tuto. Tout ce qui bouge sur la route lit
  `tMonde()`.
- Pause : le morceau ET le monde sont gelés (`pauseDeriveMax` = 0 : le morceau est le chrono).
- Ligne d'arrivée posée 8 s avant la fin du morceau ; nuit à partir de `nuitDebutS` ;
  4 saisons qui ne repeignent que le décor, départ en automne.

### Tuto et explication
- **Tuto contextuel au ralenti** : la première fois qu'une famille d'obstacle arrive, le monde
  ralentit, la consigne s'affiche, le temps repart sur le bon geste ; l'obstacle expliqué ne fait
  jamais mal et la route est dégagée autour (`rows.degagerTutos`).
- **Projecteur** (brique de lait, première mouette) : l'écran s'assombrit à 70 % avec un FONDU
  jusqu'à l'objet (dégradé radial, pas de cercle net), visé sur le centre réel de l'objet.
  Un seul écran par objet, deux lignes au plus (« LAIT = INVINCIBLE / Fonce dans tout ! »,
  « LES MOUETTES ! / Ne saute pas : roule dessous ») : les joueurs ne lisent pas
  (`PROJECTEURS`, main.js).
- **Explication au lancement** (`montrerExplication`, screens.js) : « Monte le son » (les
  klaxons annoncent les voitures) et **« Sauter »** (courbes des trois sauts, sans texte).
  3 premières parties et toujours en ligue démo. **Les potes n'y sont PLUS** : au début de la
  **deuxième partie**, ~1,5 s après le départ (hors turbo, jetpack, conseil, projecteur), le jeu
  se met en PAUSE sur « Pour un meilleur score : invite des potes dans ta ligue » avec un
  bouton INVITER DES POTES (`montrerInvitePotes`, une fois par joueur, clé `jp2InvitePause` ;
  pause `invitePaused`, main.js ; événements `invite_pause_vue`/`invite_pause_clic`). Demande
  de l'artiste : à la première partie on découvre, à la deuxième on veut mieux faire. Capture :
  `PARTIES=1 node outils/capture.mjs invite`. Projecteur une fois par joueur sur la première brique de lait. Le
  panneau « attention » n'a PAS de tuto : il se comprend seul (retour de joueurs).

### Rendu (`scene.js`, `props.js`, `voxrider.js`, `humains.js`)
- Sténopé de profil, tout en cubes ; un modèle = un `scene.groupe()` trié (ARCHITECTURE §5 bis).
- Les humains (piétons, costard, fermier, baigneur, skieurs, marchands…) partagent le même corps
  en cubes que le cycliste, avec une diversité tirée par rangée (`humains.js`). Les villageois
  du décor encouragent, les deux bras en l'air qui battent (`personnage`, scene.js).
  ⚠️ La personne se tire d'une GRAINE FIXE (sa place), jamais de sa position animée : tirée de
  `v` qui bouge, elle changeait de tête à chaque image (« régénérée toutes les demi-secondes »).
- **Aucun contour noir** autour des personnages (demandé) ; `groupe(ctx, fn, contour)` reste
  disponible mais n'est plus utilisé.
- **La neige s'annonce** : plaques de neige sur 45 rangées avant et après la montagne
  (`plaqueNeige`) ; enfants qui se lancent des boules de neige ; un skieur qui file au fond.
- **Détails** : un lampadaire sur cinq détraqué (il clignote et grésille la nuit,
  `eclatLampe`, son `gresille`) ; au marché, un marchand sur trois lance une tomate ou une
  courgette par-dessus son étal ; sur le versant de la colline enneigée, la grotte d'un yéti
  qui se chauffe au feu (`caverneYeti`, placée par l'écran : au tiers haut du blanc visible).
- **Bowling** : un joueur de dos au départ de chaque piste (il lance quand la boule part),
  vraies boules sombres à trois trous.
- **Traînée du salto** : un trait blanc qui suit la tête pendant le tour (plus de copies
  transparentes du cycliste, illisibles avec le peloton).
- **Phare avant** sur le VTT et le Grand Bi (`phareAvant`, voxrider.js) : verre crème le jour,
  allumé et rayonnant la nuit (`setNuit`, posé par main.js).
- ⚠️ **Dans un modèle, jamais deux cubes imbriqués** : `scene.groupe` ne sait pas les ordonner
  (le chasse-neige perdait ses vitres, le rebord de la benne se peignait dessus). Empiler.
- Le TER a un **nez** à trois marches avec pare-brise à chaque bout (`drawHalle`, couche train),
  en cubes empilés dans un groupe trié, peint avant ou après la caisse selon le côté de l'écran
  (sinon il n'était juste que pile dans l'axe de la caméra).
- ⚠️ **Le canvas penché** : un index de tableau dérivé d'une position n'est jamais supposé
  entier ; `parseColor` rend du gris plutôt que de lever ; `render()` repart d'une matrice propre
  et chaque objet est dessiné dans un `try/catch` qui remet la matrice.

### Son (`audio.js`, `bruitages.js`, `ambiance.js`, `sfx.js`)
- Bruitages **synthétisés** (aucun fichier, sauf la voix « pfff, aïe » et le marchand) :
  vélo selon la surface, cri de chaque obstacle percuté, bêtes qui crient en nous voyant,
  klaxon de chaque véhicule qui entre à l'écran, train, quilles, ambiances par décor.
- ⚠️ **Tout ce qui a une hauteur joue la pentatonique de sol** (sol la si ré mi) : le morceau
  est en mi mineur / sol majeur (`outils/gamme.py`).
- **Musique du menu** : la boucle du début du morceau tourne pendant tout le menu, du premier
  toucher (iOS exige un geste) jusqu'au départ (`lancerBoucleMenu`/`arreterBoucleMenu`, audio.js).
- Niveaux calés en LUFS contre le morceau (`outils/bruitages.mjs`). Deux curseurs **Musique** et
  **Effets** (menu pause et bouton ♪), retenus d'une visite à l'autre.
- ⚠️ Vérifiés à la mesure et au spectrogramme, pas à l'oreille : c'est au téléphone qu'on
  tranche ce qui sonne faux.

### Menus, ligues, conversion (`screens.js`, `net.js`)
- **Départ rapide** : au tout premier passage (ni pseudo ni partie jouée, hors bêta), l'étape 1
  ne montre QUE le bouton « Jouer », qui lance la course (explication comprise) — aucun champ, ni
  cycliste, ni ligue avant d'avoir joué (classe `#onboarding.rapide`, champs `.rapide-off`).
  Le **pseudo** est demandé sur l'**écran de fin** (`#end-pseudo`), facultatif : REJOUER marche sans.
  Tant qu'il manque, rien n'est inscrit ni envoyé (la base exige un pseudo) : le MEILLEUR score
  attend dans `jp2ScoreAttente` et part une fois, quand le pseudo est donné ; un invité court sur la
  route de sa ligue et n'y entre qu'à ce moment-là. L'**Insta** vient ensuite, à la même place (c'est par là qu'on prévient la ligue gagnante ; `#end-insta`), tant qu'il manque ; il n'est plus exigé nulle part. **Sans ligue**, le bouton d'invitation de l'écran de fin dit « Créer ma ligue » et ouvre `#end-creer` à sa place (pseudo exigé ; un nom déjà pris propose de rejoindre), puis redevient « Inviter des potes » avec le lien de la ligue : c'est le seul chemin vers la ligue pour qui enchaîne les courses, l'écran de fin n'ayant pas de bouton Menu. À la visite suivante (dès une partie jouée, même sans pseudo laissé : l'étape 1 le demande ; un invité garde le départ rapide, sa ligue l'attend) : mon cycliste
  (homme/femme, VTT / Grand Bi / vélo enfant, maillot, chapeau — casquette, bob ou paille) est
  l'accueil, « Continuer » mène une fois à ma ligue (créer avec un nom = **ton village ou ta
  ville**, prérempli par le village du profil et qui le remplit s'il manque ; rejoindre, ou jouer
  sans), « Mon profil » rouvre l'étape 1 complète (pseudo, Insta, email, village, newsletter,
  règlement).
- **Fiche de contact** (`net.enregistrerJoueur`, table `joueurs`) : elle ne part que quand elle
  CHANGE, et seulement si elle porte de quoi joindre quelqu'un. ⚠️ Table en insertion seule,
  AUCUNE règle de lecture : les contacts sont illisibles avec la clé publique, ils se lisent
  dans le Table editor (vue `contacts`).
- **Écran « Ma ligue »** : INVITER TES POTES est le **seul bouton rouge** (JOUER en blanc, même
  quand des potes sont là ; rouge seulement en attente d'une invitation). Juste au-dessus,
  **« Ton bonus : +N % »** en gros et la règle en une phrase. Le peloton (@pseudo, Bot 1…) est une
  liste de texte et « Ta ligue est créée. » une ligne grise : ni bord ni aplat jaune, une testeuse
  tapait dessus en les prenant pour des boutons. Le boost se recalcule à l'ouverture de l'écran
  (avant, il ne l'était qu'au départ d'une course). Capture : `node outils/ligue-ecran.mjs`.
- **Ligues** : 21 membres maximum, complétées par 3 bots ; **boost de ligue** (+10 % par pote
  qui a joué au moins 30 s, jusqu'à ×3) ; relais de ligue ; sprint du dimanche **coupé**
  (`config.sprintDimanche: false`, 15 novembre 2026) ; `liguesParVague` (0 = aucune
  limite de création, indispensable pendant le concours). Partage : natif d'abord, tiroir maison si
  absent (Instagram sur Android).
- **LE CONCOURS** (`supabase/CONCOURS-A-COLLER.sql` puis `supabase/AVANT-LE-LANCEMENT.sql`, qui
  reprend `CLASSEMENT-GENERAL-A-COLLER.sql` en entier et le remplace).
  ⚠️ **Règle changée le 8 novembre 2026** : *score au général = ton record + 10 % du record de
  chaque pote de ta ligue* ; à la clôture, **le premier du classement général gagne** et fait un
  morceau avec PMC et ses potes. ⚠️ Le tirage au sort entre les 3 premiers a été **abandonné le
  13 novembre 2026** (« on prendra le premier du classement général ») : une ligue soudée occupait
  mécaniquement tout le podium, le tirage n'arbitrait donc rien. ⚠️ **CONCOURS DE NOËL** (20 décembre 2026, demandé : « tu repars tout à zéro à partir de
  maintenant ») : ouvert le **20 décembre 2026 à 15 h 45**, clôture le **dimanche 3 janvier 2027 à
  18 h** (heure de Paris), résultat annoncé sur Instagram (@pmc.mp3) le même jour à 18 h.
  Remise à zéro par `supabase/REMISE-A-ZERO-NOEL.sql` : les 11 scores d'avant sont DÉPLACÉS dans
  `archive.ligue_scores_noel_2026` (schéma non exposé par PostgREST, vérifié : 406), jamais
  effacés ; ligues, membres et fiches joueurs gardés. Record local du téléphone : clé
  `jp2RecordNoel` (ex-`jp2Record`), pour que l'ancien « Meilleur score » ne s'affiche plus.
  - **Boost et commission sont deux mécaniques séparées** : le boost (+10 % par pote, ×3 max)
    multiplie les points pendant la course ; la commission s'ajoute dans le classement, sur les
    records et jamais sur les totaux. Taux : `concours.commission` (la base calcule),
    `config.commissionParPote` n'est que le repli d'affichage.
  - **Les joueurs sans ligue sont au général**, sans commission : leur score part sous le code
    `PMCMP`, inclus dans `concours_joueurs` et exclu de `concours_ligues`.
  - Un appareil ne rapporte qu'une commission par ligue (`par_appareil`). Le classement des
    ligues reste affiché pour l'honneur, sans lot. `concours_podium` (top 10 et contacts) n'est
    lisible que dans le SQL editor. Tests : `outils/sql-concours.mjs` rejoue les trois fichiers
    SQL sur un vrai Postgres (PGlite, en mémoire, avec LES DROITS PAR DÉFAUT DE SUPABASE — sans
    ça le banc d'essai serait plus fermé que la vraie base et ne verrait pas une fuite de
    contacts) ; `outils/classement-general.mjs` vérifie l'écran, base simulée.
  - ⚠️ **Une ligue a 21 places depuis le 13 novembre 2026** : la colonne `ligues.plafond` valait
    **6** par défaut et le jeu refusait le 7e membre (« Cette ligue est complète (21 max) »,
    message qui mentait) alors que la commission se gagne jusqu'à 20 potes. Corrigé par un
    `alter column plafond set default 21` dans `AVANT-LE-LANCEMENT.sql` ; la ligue de démo
    (PMCMP) reste à 6 pour que personne ne s'invite dans le peloton de démonstration, la bêta
    garde ses 60.
  - **Les ligues de test ne sont jamais supprimées, elles sortent par `concours = false`**
    (ESSAI et ses 5 faux scores, les essais de septembre). Un `update … set concours = true` les
    fait revenir. La ligue du bureau est `BRUNO` (21 places, en concours).
  - ⚠️ **LIGUES FERMÉES** (23 décembre 2026 : « Ferme les ligues » — un inconnu était entré chez
    une fan en recopiant le nom lu au classement). Deux identifiants, à ne jamais confondre :
    - `ligue.code` = le nom normalisé (« Les Gamers » → `LESGAMERS`, `net.codeDepuisNom`, 3 à 20
      caractères). **Public** : graine de la route, clé des scores, classements, événements.
    - `ligue.secret` = 8 caractères tirés par la base. C'est LUI qui fait entrer, il n'existe que
      dans le lien (`…/?ligue=k7m2p9xa`) et dans le code affiché aux membres (`cleLigue()`).
      Ne jamais l'écrire dans un événement, un score ou un classement.
    - La base tranche, pas le jeu : `ligue_creer`, `ligue_rejoindre` (pseudo vide = lire
      l'invitation sans entrer), `ligue_presences`. Un téléphone déjà membre retrouve son secret
      par le code public ; un score envoyé dans une ligue dont on n'est pas membre part sous
      `PMCMP`. Une invitation qui échoue rend la ligue d'avant (`ligueAvant`).
    - Ligues ouvertes : colonne `ligues.ouverte` (PMCMP, BETA). Exclure quelqu'un : bloc commenté
      en bas de `supabase/LIGUES-FERMEES-2-A-COLLER.sql`.
    - ⚠️ Ordre : fichier SQL 1 → `./deploy.sh` (il refuse sans le fichier 1) → fichier SQL 2. Recoller un vieux fichier SQL
      rouvre l'entrée libre : repasser le 2 ensuite.
    - Nom déjà pris → « déjà pris », sans proposer d'entrer. Champ vide → nom au hasard. Aucune
      modération des noms (assumé). Tests : `ligue-nom`, `ligue-fin`, `sql`.
  - Tout est additionné par la BASE (vues `concours_ligues` et `concours_joueurs`) : le jeu ne
    voit que son propre score, il ne pourrait rien totaliser. Il lit, il n'écrit pas.
  - ⚠️ Un joueur ne compte que pour **UNE** ligue, celle où il a fait son meilleur score
    (`distinct on` dans la vue) : sans ça, cinq potes qui rejoignent les cinq ligues les uns
    des autres feraient monter les cinq d'un coup.
  - ⚠️ La **date qui fait foi** est celle de la table `concours`, lue au chargement ;
    `config.concoursFin` n'est que le repli hors réseau. Les deux doivent coïncider.
  - Les ligues de test sortent du classement par la colonne `ligues.concours`, jamais par le
    jeu. La ligue de démo reste en base : c'est le peloton de ceux qui jouent sans ligue.
  - ⚠️ **LE BOOST COMPTE DES PERSONNES** (23 décembre 2026) : ni les pseudos (vingt pseudos sur un
    téléphone donnaient ×3), ni les appareils (un joueur sur huit téléphones comptait pour huit).
    `net.compterPersonnes()` : un pote = un pseudo ET un téléphone, chacun servant une seule fois.
    La base donne des numéros de téléphone opaques : `ligue_scores.appareil` n'est plus lisible.
  - ⚠️ **La cadence se compte par APPAREIL, jamais par pseudo** : les pseudos ne sont pas uniques
    et rien ne les protège, donc dix scores bidons sous le pseudo d'un rival faisaient refuser le
    sien (sabotage gratuit et intraçable). Corrigé dans `AVANT-LE-LANCEMENT.sql`.
  - **Anti-triche** : plafond de vraisemblance et cadence vérifiés par un trigger Postgres
    (`score_vraisemblable`) ; identifiant d'appareil à côté de chaque score, vue
    `ligues_suspectes` (vingt pseudos, un appareil). Détection, pas prévention — c'est l'artiste
    qui remet le lot. Plafond mesuré par `outils/plafond.mjs`, à relever d'un `update` si le
    score parfait grimpe. ⚠️ Un plafond trop bas refuserait une vraie partie EN SILENCE.
  - Écran de fin : la ligne « Ta ligue a besoin de toi » est masquée (trop de texte), le
    classement interne reste. Plus de bouton MENU (on recharge pour y revenir) ; la demande
    d'Insta dit « Voilà ton score ! Ton Insta, pour les résultats ». Tiroir `#classement-sheet` : les ligues, et le top 50 individuel (la « super
    ligue », classement bonus dont on ne parle pas en vidéo).
  - **Messages d'invitation** (`config.messagesInvitation`) : quatre formulations sur le ton du
    morceau, celle qui s'ouvre vient de la variante A/B, le joueur peut en choisir une autre, et
    c'est le message RÉELLEMENT envoyé qui est mesuré (`details.message`).
  - **« @x a rejoint ta ligue »** sous le peloton : mémorisé par ligue (`jp2LigueVus`), et la
    première fois qu'on regarde une ligue on ne crie pas que tout le monde vient d'arriver.
  - **Règlement** : `public/reglement.html`, lié depuis l'inscription et le classement.
    ⚠️ Il reste des trous surlignés en jaune, et ce sont les DERNIERS obstacles au lancement :
    identité de l'organisateur, statut, SIRET, adresse, email de contact (deux fois), et le
    nombre maximum de personnes dans le groupe qui gagne le morceau.
- **A/B TEST** (`config.abTests`, `net.variante`) : la variante d'un joueur est **tirée de son
  identifiant anonyme**, pas au hasard à chaque fois — sinon il verrait une version différente à
  chaque visite et la mesure ne voudrait rien dire. Elle part dans `details.ab` de chaque
  événement. Deux tests : `ecoute` (panneau de trois plateformes vs Spotify seul) et
  `invitation` (message par défaut). Vues `ab_ecoute` et `ab_invitation`. Une seule valeur dans
  la liste = test éteint.
- **Les boutons d'écoute pointent vers le TITRE** (`config.plateformesTitre` : Spotify, Deezer,
  Apple Music), l'album en repli si la liste est vide. ⚠️ URL nettoyées à la main : pas de
  `/intl-fr/` (il force la page web au lieu de l'app), pas de `?si=`, jamais le schéma
  `spotify:`.
- **Base Supabase v2 BRANCHÉE depuis le 11 octobre 2026** (projet `khlxublwgcqihuezzsam`,
  clé publishable dans `config.js`) : `schema-v2.sql` + `tableau-de-bord.sql` exécutés (fusionnés
  dans `supabase/A-COLLER-DANS-SUPABASE.sql`), 6 ligues / 29 membres recopiés de la v1.
  ⚠️ `net.js` ne contacte JAMAIS la base depuis un serveur local (localhost, 127., 10., 192.168.,
  .local) ni un navigateur piloté (`navigator.webdriver` : les tests de `npm run verif`) —
  sinon ils rempliraient le tableau de bord de fausses courses. `?base` dans l'adresse force.
- **Couronne** : le premier de la ligue la porte à la place de son chapeau, dans la course de
  ses potes (et sur soi si c'est soi), et devant son nom sur l'écran de fin. Retenu par ligue
  (`jp2Leader`) ; en démo, avant toute course finie, c'est le premier pote fictif.
- **HUD** : les points au centre de l'ÉCRAN (ils rapetissent plutôt que de toucher les blocs).
- **Écran de fin** : « Il te manque X pts pour passer devant @pseudo » (ou « La couronne est à
  toi »), sous le rang.
- **Suivi** (`net.evenement`) : chaque événement porte `details.visite` (un chargement de
  page) et `details.joueur` (identifiant anonyme, `jp2Joueur`), part en `keepalive`, et reste
  dans `window.__evenements` (tests, base absente). Événements : arrivee, chargement_fini,
  menu_etape, inscription, course_debut, premiere_course, pause, mort, mort_choix,
  course_finie, porte_vue, clic_album, clic_suivre, ecouter_album, continuer, rejouer,
  fin_vue, partage_ouvert, invitation_envoyee (avec `depuis`), invitation_ouverte,
  invitation_acceptee, cachee/revenue (avec `ou` : chargement, menu-…, explication, course,
  pause, mort, fin ; `via` : cachee ou pagehide, une seule ligne par sortie), retour_beta,
  depart_rapide, pseudo_demande/pseudo_donne et insta_demandee/insta_donnee, ligue_fin_ouverte/ligue_fin_faite (écran de fin), `champ` (`champ` : pseudo, insta,
  ville, email, pseudo_fin, insta_fin ; `action` : touche ou rempli ; une fois par visite, jamais la valeur),
  `mort.cause` (ce qui a tué : tracteur, poule, boue…), et `clic` (6 décembre 2026 : chaque bouton touché, `bouton` + `ou` +
  `temps`, sans pseudo ni ligue ; un bouton sans `id` prend `data-bouton`). Vues `tb_clics`,
  `tb_clics_heures`, `tb_parties`, `tb_sejours` (`supabase/SUIVI-CLICS-A-COLLER.sql`), lues par
  l'écran Jeu de PMC Publisher ; test `outils/clics.mjs`. `arrivee` note aussi la provenance de la
  visite (`appli`, `referent`, `lien` = ?src=, `invite`). PMC Publisher lit tout par la fonction
  `tb_pote` (`supabase/TABLEAU-APP-A-COLLER.sql`, test `outils/tableau.mjs`) ; ouvrir le jeu avec
  `?src=test` sort le téléphone des comptes de ce tableau.
  Le partage sans ligue porte `?src=partage`, le lien du premier jeu `?src=premier-jeu`. La page
  de liens du site écrit aussi dans `evenements` (`liens_vue`, `liens_clic`), lue par `tb_liens`.
- **Banc d'essai du partage en story** : `public/story-test.html` (en ligne, PAS encore dans le
  jeu). Image 1080×1920 dessinée sur une vraie capture (`assets/story-fond.webp`, refaite par
  `DPR=3 ECRAN=i16 node outils/capture.mjs story`), lien de ligue copié dans le même geste que
  le partage de l'image. ⚠️ Une page web ne peut pas poser le sticker lien (schéma
  `instagram-stories://` réservé aux applis natives) : le joueur colle lui-même. Le centre de
  l'image (y ≈ 960, là où Instagram pose un sticker) reste libre.
- **Tableau de bord** : `public/tableau-de-bord.html` (en ligne à côté du jeu, `noindex`, sans mot
  de passe). Lit avec la clé publique la fonction `tb_pote`, `concours_joueurs`,
  `concours_ligues` et `ligue_scores` (colonnes nommées, jamais `appareil`), n'écrit rien. Faits
  à raconter calculés en direct, chacun avec son image story 1080×1920 sur `story-fond.webp`.
  Les provenances s'additionnent en VISITES (un joueur venu par deux liens compterait double).
- **Ambiance du marché** (`ambiance.js › marche`, couche `foule` + `cagette` + `pieces`, calées à
  −27 / −26 / −28 LUFS par `outils/bruitages.mjs`) : le brouhaha monte à l'approche, est plein
  dans les étals, retombe en sortant ; le vocal du marchand (`marchandVolume` 0,5) vient par-dessus.
- **Cercle sur le danger** (`hud.renderCible`, `main.cibleConseil`) : pendant une consigne de
  geste (tap / appui / double), le reste de l'écran s'assombrit en fondu et un anneau se pose sur
  ce qu'il faut franchir. Distinct du projecteur (qui gèle le monde, une fois par joueur).
- ⚠️ **ALLÈGEMENT DU 15 NOVEMBRE 2026** (retours de test sur iPhone 16) — retirés, ne pas les
  remettre sans redemander : le rappel « Plus tu as de potes… » (chargement ET décompte), le
  bandeau « Monte le son » du décompte, le texte sous le doigt du départ, l'encart jaune « TES
  POINTS +N % » de l'écran du cycliste, le bouton « L'album est sorti » du menu, le sprint du
  dimanche, et sur l'écran de fin la ligne « Meilleur score · N potes maximum » et le rappel du
  boost. Le décompte dit **« 3, 2, 1, C'EST PARTI ! »** et rien d'autre. « Comment jouer » n'a
  plus que **deux cartes** : « Monte le son », puis « Joue avec tes potes », refaite en
  animation : un score de 1 000, une invitation part, un vrai pote rejoint la ligue, +10 %,
  puis la même chose en accéléré jusqu'à +50 % — des joueurs croyaient que les cyclistes DE LA
  COURSE faisaient les points. Sur l'écran de fin, « Ligue CODE · copier » passe **sous** le
  classement.
- **Le fond s'efface derrière le jeu** (`voilerLeFond`, main.js) : une fois le décor du fond
  peint (au-delà de `ROAD_HALF + 1`), un voile clair le jour, bleu nuit la nuit, passe dessus ;
  la route, ce qui y roule et le joueur viennent APRÈS, nets. Le fond des halles (rampe,
  plancher) reste en deçà du seuil : on roule dessus. Les **étals du marché** sont simplifiés
  (un tas par cagette au lieu d'un cube par fruit) : ils prenaient 35 % d'une image.
- **Clavier** (`cibleSaisie`, screens.js) : la carte de saisie ne bouge QUE si le clavier la
  cacherait, et du strict nécessaire (recentrer la faisait glisser deux fois). `node outils/clavier.mjs`.
- **Plage** : voile du fond et lumière dorée allégés (on ne voyait pas arriver les passants).
- **HUD** : barre de progression plus épaisse (6 px) et plus basse, drapeau à sa droite ; sans
  potes, la plaque dit « TOUT SEUL ».
- **Contraste** : pièces cerclées de blanc PUIS de sombre, sol du blé / sable / Sud plus sourds,
  classe CSS `plage` (saturation 0,98, contraste 1,1) sur le canvas pendant la plage. Un
  premier plan tout en jaune clair noyait les pièces, les véhicules et les mouettes.
- **Hélicoptère de plage** (`scene.helicoptere`) : silhouette en rectangles, traverse le ciel de
  droite à gauche 15 s toutes les 24 s, hors de portée.
- **Grotte du yéti** : défile à la vitesse de la route (x pris dans le plan de la route, y sur le
  versant), un quart plus grande. **Panneau « attention »** 20 % plus petit, et posé à hauteur
  de chaussée AU NIVEAU DE LA MER (plus à `solAt`, où il suivait la rampe du marché).
- **Fantôme** du meilleur de la ligue : en sommeil (la trace part avec le score ; le
  chargement `chargerFantome` est à rebrancher quand la base existera).
- **Porte de conversion** (`niveauPour`) : une demande à la fois — l'album d'abord, puis
  l'abonnement à PMC, puis libre. Mort → « Tombé ! » → CONTINUER / REJOUER passent par la même
  porte. **L'abonnement à PMC n'est demandé qu'à partir de la DEUXIÈME mort** (`jp2Morts`,
  compté à l'ouverture de « Tombé ! »), et seulement depuis la carte de mort : le REJOUER de
  l'écran de fin ne le demande jamais. Cas testés : `node outils/porte-echelle.mjs`. ⚠️ Le titre « Ajoute l'album à ta bibliothèque pour continuer la partie » est le choix
  de l'artiste ; le premier jeu l'évitait (règle Spotify : pas de contrepartie contre un ajout).
  Risque connu, assumé.
- Ligue de test : **éteinte** (`config.ligueBeta: ""`). Remettre un code (et le créer en base)
  rebranche le menu simplifié et le bouton « Laisser un retour » — jamais pendant le concours.

### Vibrations (Android seulement : aucune API web ne fait vibrer un iPhone)
Choc 60 ms, chute, nouveau pote, brique de lait, salto, fin. Le test `collisions` vérifie que
chaque choc payé vibre.

### Liens et touches
- Pages : le jeu (`index.html`), le règlement (`reglement.html`), le tableau de bord
  (`tableau-de-bord.html`), le banc d'essai story (`story-test.html`).
- URL : `?9` (retire le service worker PUIS vide les caches — dans cet ordre, voir `index.html`), `?premiere` (première visite), `?demo` (ligue de
  démo pleine), `?neuf` (paliers de conversion à zéro), `?zero` (tout effacer, sauf avec `src=ig-dm` : des liens envoyés en message privé le portent), `?jetpack`,
  `?ligue=CODE`, `?debug`.
- Avec `?debug` : I invincible, G mourir, F terminer, P/O pote ±1, L lait, N nuit, S saison,
  D affichage de debug.

## Interface et effets (9 novembre 2026)

- **Turbo du lait** : les obstacles RESTENT sur la route et explosent (`exploser`, `souffleTurbo`,
  main.js) ; seule la sortie du turbo est dégagée (`fenetreApresTurbo`, regles.js, partagée avec la
  simulation), avec 0,5 s de grâce. Pas de panneau d'alerte ni de tuto pendant le turbo.
- **Ciel** : aucun astre ne s'efface. Le soleil se couche, la lune monte, et à la plage la lune
  redescend pendant que le soleil monte de l'horizon. Montagnes qui s'enfoncent, mer qui monte
  (`PLAGE_TRANSITION_S`, 8 s). L'hélicoptère entre et sort par les bords.
- **Vibrations** (`src/vibration.js`, coupables dans le panneau ♪) : Android par
  `navigator.vibrate` ; iPhone par l'interrupteur natif, sans garantie selon la version d'iOS.
- **Typographie** (`src/typo.js`) : insécables françaises sur tous les textes, même écrits après
  coup. **Accessibilité** (`src/a11y.js`) : focus, Tab et Échap dans les tiroirs, `annoncer()` pour
  le lecteur d'écran, « réduire les animations » respecté. Tests : `outils/accessibilite.mjs`
  (axe-core), `outils/lignes.mjs` (aucun mot seul en fin de texte), `outils/turbo.mjs`.
- ⚠️ **LE CONTRASTE DU CANVAS A SON PROPRE TEST** (`outils/contraste.mjs`, 13 novembre 2026) :
  axe-core ne voit que le DOM, et le canvas n'est pour lui qu'une image. Le score, les popups,
  les tutos, « TURBO ! » n'étaient donc mesurés par rien. Le test enveloppe `fillText`/
  `strokeText`, photographie les pixels DERRIÈRE chaque texte et calcule le rapport WCAG pixel
  par pixel, sur la course entière (pilote automatique, turbo, jetpack, tous les biomes), puis
  passe axe-core sur l'écran de fin, les classements, l'invitation et le règlement.
  `--dom` pour ne faire que le DOM, `--detail` pour tout lister.
  - ⚠️ **Le bandeau est écrit À MÊME LE CIEL** : le score noir mesurait 2,38:1 au-dessus d'une
    montagne (seuil 3:1). Aucune couleur fixe ne peut marcher. Le 13 novembre, un LISERÉ de la
    couleur opposée réglait ça. ⚠️ **Retiré le 15 novembre 2026, demandé par l'artiste** :
    « l'accessibilité est beaucoup trop augmentée, c'est pas beau du tout. Je préfère une ombre
    à la place, mais pas de contour autour du texte. » **Plus aucun `strokeText` sur du texte.**
    `poser()` (hud.js) pose un HALO DOUX de la couleur opposée, doublé sous 20 px par
    `ombreSeule()` (l'ombre seule, la lettre envoyée hors de l'écran) ; le décompte a une
    ombre portée sous le mot ; les popups, une ombre doublée. Mesuré : 0 texte illisible sur
    la course entière — mais c'est moins GARANTI qu'un liseré (une ombre floue s'efface au
    bord des lettres). Si un texte repasse sous le seuil, densifier son ombre, jamais
    remettre un contour.
  - Le test sait juger une ombre : il dessine l'ombre seule, puis la lettre seule, et mesure
    chaque pixel d'encre contre le fond TEL QUE L'OMBRE LE LAISSE.
  - **`ROUGE_TXT` = #c9341d** (5,2:1 sous du blanc ; #d93820 tombait à 4,35:1 dans un onglet en
    fondu) : réservé aux pastilles écrites ; le rouge peint du décor reste #e13e26.
  - ⚠️ **Le test `perf` mesurait une image de TURBO** (scène allégée par les explosions) : avec
    deux fois moins de lait, il tombe sur une image normale à 30 s — et la version en ligne y
    coûtait déjà 8,0–8,3 ms, au ras du seuil. Ramenée à ~6,7 ms en simplifiant les étals.

## Points ouverts

- **Sous-domaine** (§4).
- **Le règlement attend ses mentions** : identité de l'organisateur, statut, SIRET, adresse,
  email de contact, et le nombre maximum de personnes dans le groupe qui gagne le morceau
  (`public/reglement.html`, surlignés en jaune). Sans elles, le concours tourne mais le
  règlement n'est pas opposable. C'est le DERNIER obstacle au lancement.
- **Le lien Deezer est un lien court** (`link.deezer.com/s/…`) : une redirection de plus avant
  l'app, à remplacer par le `deezer.com/track/…`. TIDAL et YouTube Music n'ont pas de lien du
  titre : ils ne sont plus proposés.
- **À juger sur un vrai téléphone** : clavier iOS dans Instagram, partage dans les navigateurs
  intégrés, lien `instagram://` vers @pmc.mp3, les sons à l'oreille.
- **Défi à un ami** (lien avec un score à battre) : prévu, pas commencé.
- Idées de lots pour les champions de ligue (maillot jaune du leader, nom du champion dans le
  jeu, finale du dimanche, règle des 5 potes actifs, blocage des scores impossibles) : proposées
  le 5 octobre 2026, rien de commencé.

## Le filet et les outils

- **`npm run verif`** (≈ 6 min) : 23 tests du vrai jeu, chacun conclut par ✅ OK ou ❌ ÉCHEC
  (`outils/verdict.mjs`) ; un test qui échoue est relancé une fois et signalé « instable » s'il
  passe au second essai. `npm run verif -- collisions clavier` pour n'en lancer que certains.
  Ce qu'il garantit : joueur idéal sans choc et joueur immobile qui touche tout (`regles`),
  aucune récompense dans un obstacle ou un véhicule (`conflits`), chaque obstacle percuté
  coûte et vibre (`collisions`), petite bête écrasée par le dessus sans coût (`ecraser`), un tap = un saut sur Android, tutos sur route
  dégagée, menu stable sur Android, clavier sur 6 téléphones, première visite façon Instagram,
  joueur neuf qui roule sans rien écrire, puis donne son pseudo et son Insta à la fin (`depart-rapide`), la ligue créée depuis l'écran de fin (`ligue-fin`),
  curseurs de son, course entière sans erreur avec les sons dans leur décor, < 8,3 ms par image
  à CPU ×4 (`perf` ; une machine très chargée peut le faire monter), page servie sans réseau quel
  que soit le lien et `?9` qui recharge proprement (`hors-ligne`), build qui tourne.
- **Réorganiser du code sans changer l'image** : `node outils/rendu-identique.mjs --reference`
  AVANT, puis `node outils/rendu-identique.mjs` APRÈS — 13 images d'une même course (départ
  reproductible `__pote.videoAuDepart`) comparées au pixel près. Pas dans le filet : sa
  référence n'a de sens qu'autour d'une retouche qui ne doit rien changer à l'écran.
- Ajouter un test au filet : finir le script par `verdict(ok, résumé)` et l'inscrire dans
  `TESTS` (`outils/verif.mjs`).
- Autres outils : `outils/capture.mjs [scènes]` (captures, `SERVIR=dist` pour le build,
  `ECRAN=petit`), `mesurer.mjs [N]` (quotas, écarts, score parfait), `bruitages.mjs` (niveau et
  spectrogramme de chaque son), `sons-course.mjs [--reel]`, `gamme.py` (tonalité d'un morceau),
  `video.mjs` (vidéo 9:16), `voix-megaphone.sh` (mémo vocal → cri au mégaphone),
  `marchand.mjs`, `alertes.mjs`, `pieces-piegees.mjs`, `porte-echelle.mjs`, `familles.mjs`,
  `commentaires-seuls.mjs`, `plafond.mjs` (plafond de vraisemblance du concours).
- ⚠️ La preview de l'IDE ne peut pas jouer le jeu (l'`AudioContext` fige l'onglet) : passer par
  les outils, puis par un vrai téléphone.

## Méthode de travail

- **Mesurer avant de conclure.** Les bugs sérieux de ces jeux se trouvent en comptant.
- À chaque tour : implémenter → `npm run verif` → mettre à jour CLAUDE.md (état) et JOURNAL.md
  (récit daté) → `./deploy.sh` → vérifier le cache `sw.js` en ligne → dire ce qui est fait et ce
  qui reste, sans enjoliver.
- Tenir `ARCHITECTURE.md` à jour quand un invariant, un piège ou un point ouvert change.
