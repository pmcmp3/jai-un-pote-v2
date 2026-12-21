// main.js — « J'ai un pote v2 » : VUE DE PROFIL, une seule voie (façon Jetpack
// Joyride / Zombie Tsunami). Boucle à pas fixe 120 Hz, horloge = audio, rangées
// et traversants (rows.js), meute de potes (friends.js), projection de côté
// (scene.js).
// Gestes : tap = saut, re-tap en l'air = salto. Tout se franchit en hauteur :
// saut pour les petits obstacles, salto pour les hauts (tracteur, fermier,
// voiture) ; les pièces dessinent le saut à faire.
//
// ⚠️ CONTRE-LA-MONTRE : la course dure exactement le morceau
// (config.dureeMorceau), qui ne boucle pas. Sa fin termine la partie
// (« TERMINÉ ! »), sauf mort avant. Score en « pts » : distance × potes × turbo
// + pièces.
//
// ⚠️ UNE LIGUE = UNE COURSE : graine dérivée du code de ligue
// (regles.graineLigue), score PARFAIT calculé par simulation.js, et FANTÔME du
// meilleur de la ligue (fantome.js).

import * as audio from "./audio.js";
import * as sfx from "./sfx.js";
import * as bruitages from "./bruitages.js";
import * as ambiance from "./ambiance.js";
import { humain } from "./humains.js";
import { clock } from "./clock.js";
import * as scene from "./scene.js";
import * as rows from "./rows.js";
import * as props from "./props.js";
import * as friends from "./friends.js";
import * as hud from "./hud.js";
import * as screens from "./screens.js";
import * as net from "./net.js";
import * as debugOverlay from "./debug.js";
import { consumeJumpPress, consumeWheelie, isHolding } from "./input.js";
import { PALETTES, paletteDepuisSkin, couronner } from "./rider.js";
import { drawRider, drawJetpack, RIDER_HEIGHT, setNuit as phareNuit } from "./voxrider.js";
import { drawCoin } from "./coin.js";
import { vibrer } from "./vibration.js";
import { V_UNIT, LEAD_IN, targetSpeed as targetSpeedRegle, multiplicateur as multRegle, graineLigue, dureeCourse, rangAuTemps, fenetreApresTurbo } from "./regles.js";
import { scoreParfait } from "./simulation.js";
import * as fantome from "./fantome.js";

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");
let width = 0, height = 0, safeTop = 0;
const safeProbe = document.getElementById("safe-probe");

let dprCourant = 1;
function resize() {
  // DPR plafonné à 1,5 sur mobile (2 sur ordinateur) : la scène est faite de
  // cubes à bords nets, la différence ne se voit pas, le coût de remplissage
  // baisse de 44 %.
  const mobile = Math.min(window.innerWidth, window.innerHeight) < 600;
  // `?dpr=3` : plafond levé pour filmer en 1080 px de large (outils/video.mjs).
  const dprForce = Number(new URLSearchParams(location.search).get("dpr"));
  let dpr = Math.min(window.devicePixelRatio || 1, dprForce || (mobile ? 1.5 : 2));
  width = window.innerWidth;
  height = window.innerHeight;
  // Grand écran : jamais plus de 2,6 millions de pixels à peindre (21 novembre
  // 2026, « ça bugue » en plein écran sur ordinateur — 1440 × 900 en DPR 2
  // faisait 5,2 Mpx, sept fois un téléphone, filtre CSS compris).
  if (!dprForce) dpr = Math.max(1, Math.min(dpr, Math.sqrt(2.6e6 / Math.max(1, width * height))));
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  dprCourant = dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  scene.setViewport(width, height);
  friends.setLargeurEcran(width);
  // Encoche / barre d'état (iPhone en plein écran) : le HUD descend d'autant.
  safeTop = safeProbe ? Math.max(0, Math.round(safeProbe.getBoundingClientRect().top)) : 0;
}
window.addEventListener("resize", resize);
resize();

function updateBrowserChromeInset() {
  if (!window.visualViewport) return;
  const inset = Math.max(0, window.innerHeight - window.visualViewport.height - window.visualViewport.offsetTop);
  document.documentElement.style.setProperty("--browser-chrome-bottom", `${Math.round(inset)}px`);
}
if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", updateBrowserChromeInset);
  window.visualViewport.addEventListener("scroll", updateBrowserChromeInset);
  updateBrowserChromeInset();
}

// Accessibilité : avec « réduire les animations » du téléphone, ni secousse, ni
// flash, et des explosions plus sobres.
const MOUVEMENT_REDUIT = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

// --- Horloge ---------------------------------------------------------------
const perfClock = () => performance.now() / 1000;
const AUDIO_START_TIMEOUT = 3;
const AUDIO_STALL_TIMEOUT = 1;
let gameStarted = false;
let startRequested = false;
let startRequestedAt = 0;
let audioDrivesClock = false;
const audioWatch = { lastT: -1, lastReal: 0 };

function useFallbackClock(preserve) {
  clock.setTimeSource(perfClock, preserve);
  audioDrivesClock = false;
}

const COUNT_IN_BEATS = 3;
const COUNT_IN_GO_LINGER_S = 0.55;
let departMorceau = 0; // position du morceau au GO (le contre-la-montre compte à partir de là)
function ancrerDepartSurLaGrille() {
  const pos = audioDrivesClock ? audio.now() : 0;
  const pas = clock.beatPeriod;
  const go = Math.ceil((pos + LEAD_IN) / pas) * pas;
  departMorceau = go;
  clock.jumpBy(-(go - pos));
}
// Temps restant avant la fin du morceau (= de la course).
function tempsRestant() {
  if (game.sprint) return (window.CONFIG.sprintDureeS || 60) - Math.max(0, clock.now());
  const duree = window.CONFIG.dureeMorceau;
  const pos = audioDrivesClock ? audio.now() : departMorceau + clock.now();
  return duree - pos;
}

// --- Le marchand du marché ------------------------------------------------------
// Le vocal du marchand au mégaphone (audio.js) : préchargé à l'approche, lancé
// pour que le milieu du vocal tombe quand le joueur passe le milieu de la halle
// du marché, replacé à chaque pas (volume, filtre, gauche/droite). Une fois par
// course.
let marcheMilieu;
function marchandPas() {
  if (marcheMilieu === undefined) { const d = rows.debutHalle("marche"); marcheMilieu = d === null ? null : d + rows.HALLE_ROWS / 2; }
  if (marcheMilieu === null) return;
  const ecart = marcheMilieu - player.v;
  if (ecart < -40 || ecart > 400) return;
  audio.prechargerMarchand();
  if (ecart <= Math.max(1, speed) * 3.25 && ecart > 0) audio.lancerMarchand();
  audio.placerMarchand(ecart);
}

// --- Pause -------------------------------------------------------------------
let manualPaused = false, hiddenPaused = false, revivePaused = false, invitePaused = false;
let pauseStartedAt = 0;
function isPaused() { return manualPaused || hiddenPaused || revivePaused || invitePaused; }
function applyPauseState() {
  const next = revivePaused ? "revive" : hiddenPaused ? "silent" : manualPaused || invitePaused ? "muffled" : "running";
  audio.setPlaybackMode(next);
  if (next !== "running") audio.couperMarchand();
  if (next !== "running") {
    if (pauseStartedAt === 0) {
      pauseStartedAt = perfClock();
      // Horloge de secours (audio en panne) : gelée pendant la pause, comme
      // l'horloge audio l'est par audio.js — sinon le monde avance derrière.
      if (gameStarted && !audioDrivesClock) { const fige = clock.now(); clock.setTimeSource(() => fige, true); }
    }
  } else {
    if (pauseStartedAt > 0) {
      const ecart = perfClock() - pauseStartedAt;
      if (gameStarted && !audioDrivesClock) clock.setTimeSource(perfClock, true);
      else if (!audioDrivesClock) clock.jumpBy(-Math.round(ecart / clock.beatPeriod) * clock.beatPeriod);
      if (startRequested && !gameStarted) startRequestedAt += ecart;
    }
    pauseStartedAt = 0;
    audioWatch.lastT = audio.now();
    audioWatch.lastReal = perfClock();
  }
}
document.addEventListener("visibilitychange", () => { hiddenPaused = document.hidden; applyPauseState(); });

// --- État de partie ------------------------------------------------------------
const game = { arriveeR: null,
  metres: 0, points: 0, potesGagnes: 0, etoiles: 0,
  ended: false, endReason: null, reviveOffered: false, sansFaute: true, startedAt: 0,
  turbo: 0, finAge: -1, sprint: false, cibleRachat: null, surHalle: false,
  graine: 0, ligueCourse: false, scoreMax: null, // course de LIGUE : graine partagée, score parfait
};
// Une seule voie : le joueur reste en u = 0 (u est gardé pour le fantôme).
const player = { auSol: true, u: 0, prevU: 0, v: 0, prevV: 0, jumpY: 0, prevJumpY: 0, jumpVy: 0, pedal: 0, prevPedal: 0, doubled: false, flip: 0, prevFlip: 0, tHaut: 0, roue: 0, prevRoue: 0 };
// Position du joueur à l'écran (fraction de la largeur), lissée : la caméra
// prend de l'avance quand la vitesse monte (config.cameraJoueurX).
let cameraX = null;
let speed = V_UNIT * window.CONFIG.vitesseBase;
// Courbe de vitesse et multiplicateur : regles.js (partagés avec la simulation).
const targetSpeed = targetSpeedRegle;
// Saut à hauteur VARIABLE :
//   - tap court       → apex ~1,3 (les poules, les chats, les moutons) ;
//   - appui maintenu   → la pesanteur est réduite tant qu'on monte, apex ~2,5
//                        (les vaches, les tracteurs) ;
//   - re-tap en l'air  → on REMONTE d'un coup (apex ~3,7 depuis un saut
//                        maintenu) + salto (les fermiers, les voitures).
// --- JETPACK ----------------------------------------------------------------------
// Une partie sur `jetpackUneSur`, un jetpack est posé sur une rangée libre vers
// `jetpackTempsS`, pour `jetpackDureeS` de vol : appuyé = on monte, relâché = on
// redescend en douceur. Les pièces du vol sont calées sur la HAUTEUR DE L'ÉCRAN
// (scene.hauteurA), donc s'adaptent à chaque format. Les potes suivent la
// trajectoire exacte du joueur (friends.js, phys.trace).
// Hors du générateur de rangées : la route (et le score parfait des ligues)
// reste la même avec ou sans jetpack.
const HAUT_HUD_PX = 112;   // sous le score et le chrono
const jet = { r: null, pris: false, reste: 0, pieces: [], trace: [], flamme: false, enregistre: false, appuiVu: false };
let jetpackForce = new URLSearchParams(location.search).has("jetpack");
// La partie se compte AVANT la pose (compterPartie) : la première vaut 1.
function premierePartie() { return screens.getParties() === 1 && !!window.CONFIG.jetpackPremierePartie; }
function partieJetpack() { const C = window.CONFIG; return jetpackForce || (!game.sprint && (premierePartie() || screens.getParties() % (C.jetpackUneSur || 5) === (C.jetpackPartie ?? 3))); }
function poserJetpack() {
  jet.r = null; jet.pris = false; jet.reste = 0; jet.pieces = []; jet.trace = []; jet.flamme = false; jet.enregistre = false; jet.appuiVu = false;
  if (!partieJetpack()) return;
  const C = window.CONFIG;
  const cible = Math.round(rangAuTemps(premierePartie() ? C.jetpackPremiereTempsS || 60 : C.jetpackTempsS || 70));
  for (let d = 0; d < 60; d++) for (const r of [cible + d, cible - d]) {
    const row = rows.rowAt(r);
    if (row.type === "safe" && !row.coins.length && row.lait === undefined && rows.solAt(r) < 0.05 && !rows.rowAt(r - 1).coins.length && !rows.rowAt(r + 1).coins.length) { jet.r = r; return; }
  }
}
function gagnerJetpack() {
  const C = window.CONFIG;
  jet.pris = true; jet.enregistre = true;
  jet.reste = C.jetpackDureeS || 10;
  sfx.lait(); vibrer(50);
  semerSparkles(player.u, player.v, 18, "#ffd84a");
  pousserPastille("JETPACK ! RESTE APPUYÉ POUR VOLER", 2.6);
  // Les pièces du vol : une vague tout en haut de l'écran, qui démarre bas
  // (le temps de décoller) et ondule entre le tiers haut et le bandeau du score.
  const hHaut = scene.hauteurA(HAUT_HUD_PX + 34), hBas = scene.hauteurA(HAUT_HUD_PX + 210);
  const v0 = player.v + 5, long = Math.max(30, speed * jet.reste * 0.95);
  for (let v = v0; v < v0 + long; v += 2.4) {
    const f = (v - v0) / long, montee = Math.min(1, (v - v0) / 16);
    const vague = hBas + (hHaut - hBas) * (0.5 + 0.5 * Math.sin(f * Math.PI * 2 * 2.2 - 1.2));
    // Jamais plus bas que ce qui roule ou se tient dessous : une pièce qu'on
    // ne prend qu'en touchant un véhicule serait un piège.
    let dessous = 0;
    for (let r = Math.floor(v) - 4; r <= Math.ceil(v) + 4; r++) {
      const row = rows.rowAt(r);
      if (row.type !== "safe") dessous = Math.max(dessous, rows.KINDS[row.kind].h + rows.solAt(r));
    }
    jet.pieces.push({ v, h: Math.max(1.6 + (vague - 1.6) * montee, dessous + 0.45), pris: false });
  }
}
function voler(dt) {
  const C = window.CONFIG;
  jet.reste -= dt;
  const pousse = isHolding();
  jet.flamme = pousse;
  if (pousse) jet.appuiVu = true;
  player.jumpVy += (pousse ? (C.jetpackPoussee || 30) : -(C.jetpackGravite || 15)) * dt;
  player.jumpVy = Math.max(-7, Math.min(9, player.jumpVy));
  player.jumpY += player.jumpVy * dt;
  const plafond = Math.min(rows.plafondA(player.v), scene.hauteurA(HAUT_HUD_PX) - RIDER_HEIGHT - 0.2);
  if (player.jumpY > plafond) { player.jumpY = plafond; if (player.jumpVy > 0) player.jumpVy = 0; }
  player.doubled = true; player.tHaut = 9;
  if (jet.reste <= 0) { jet.reste = 0; jet.flamme = false; player.doubled = false; pousserPastille("FIN DU JETPACK", 1.3); }
}
// Hauteur de la trajectoire du joueur à la position v (null hors du vol).
function traceJet(v) {
  const T = jet.trace;
  if (T.length < 2 || v < T[0][0] || v > T[T.length - 1][0]) return null;
  let a = 0, b = T.length - 1;
  while (b - a > 1) { const m = (a + b) >> 1; if (T[m][0] <= v) a = m; else b = m; }
  const [v1, h1] = T[a], [v2, h2] = T[b];
  return v2 > v1 ? h1 + (h2 - h1) * (v - v1) / (v2 - v1) : h1;
}
function jumpPhysics() {
  const C = window.CONFIG;
  return {
    vJump: C.sautVitesse, vDouble: C.sautVitesseDouble, g: C.sautGravite, gTenu: C.sautGraviteTenue, tenueMax: C.sautTenueMaxS, sol: rows.solAt,
    // Pour les potes : toits de voiture, plafond des halles, position des obstacles.
    solSous, plafond: rows.plafondA, centreRef, trace: traceJet,
  };
}
// Boost de ligue (screens.getBoost, posé au départ) : multiplie TOUT.
function multiplicateur() { return multRegle(friends.count(), game.turbo > 0) * (game.boost || 1); }
// Hauteur du sol sous le joueur : la route (0), le plancher d'une halle, ou le
// toit d'une voiture s'il arrive déjà au-dessus d'elle.
function solSous(v, jumpY) { return Math.max(rows.solAt(v), rows.toitSous(rows.routeVivante(), v, jumpY, tMonde())); }
// Pente locale du sol, en radians : sert à incliner le vélo sur la rampe.
// ⚠️ Signe NÉGATIF : sur le canvas un angle positif tourne dans le sens
// horaire ; sans le signe, le vélo piquerait du nez en MONTANT. Nez en l'air à
// la montée, et tout le cycliste tourne avec le vélo : le buste part en arrière.
function penteSol(v) { return -Math.atan2(rows.solAt(v + 0.6) - rows.solAt(v - 0.6), 1.2); }
// Collines de 6,5 u : ce qui se tient ou
// roule sur la chaussée MONTE avec elle (scene.avecLift : toute la géométrie
// est soulevée, ombre comprise) et un véhicule s'incline sur la pente, autour
// de son point de contact.
function surSol(v, fn, incliner = false, h = rows.solAt(v)) {
  if (h < 0.01) { fn(); return; }
  scene.avecLift(h, () => {
    const a = incliner ? penteSol(v) : 0;
    if (Math.abs(a) < 0.01) { fn(); return; }
    const c = scene.project(0, v, 0);
    ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(a); ctx.translate(-c.x, -c.y);
    try { fn(); } finally { ctx.restore(); }
  });
}
function palierPrecedent() {
  const p = window.CONFIG.potesPaliers;
  if (game.cibleRachat !== null && game.cibleRachat !== undefined) return game.cibleRachat - (game.coutRachat || window.CONFIG.poteRachatPieces || 10);
  return game.potesGagnes === 0 ? 0 : p[game.potesGagnes - 1];
}
// Pièces à ramasser pour le prochain pote. Après le dernier palier, un pote
// perdu se RACHÈTE (sinon des potes perdus ne se regagnent jamais) : une cible
// relative est posée à la perte.
function prochainPalier() {
  const p = window.CONFIG.potesPaliers;
  if (game.cibleRachat !== null && game.cibleRachat !== undefined) return game.cibleRachat;
  return p[Math.min(game.potesGagnes, p.length - 1)];
}
function armerRachat() {
  if (friends.count() >= friends.max()) { game.cibleRachat = null; return; }
  if (game.potesGagnes < window.CONFIG.potesPaliers.length) return; // les paliers suffisent
  game.coutRachat = coutRachat();
  game.cibleRachat = game.points + game.coutRachat;
}
// Racheter un pote coûte de plus en plus cher, pour que la fin de course reste
// difficile : `poteRachatPieces` jusqu'à 60 s, puis on monte vers
// `poteRachatPiecesFin` à 160 s.
function coutRachat() {
  const C = window.CONFIG, base = C.poteRachatPieces || 5, fin = C.poteRachatPiecesFin || base;
  const k = Math.max(0, Math.min(1, (clock.now() - 60) / 100));
  return Math.round(base + (fin - base) * k);
}
const sparkles = [];
function semerSparkles(u, v, n = 9, couleur = null) {
  for (let i = 0; i < n; i++) sparkles.push({ u, v, h: 0.6, vu: (Math.random() - 0.5) * 3, vv: (Math.random() - 0.5) * 3, vh: 1.5 + Math.random() * 2.5, age: 0, couleur });
}
const ghosts = []; // traînée du salto

// --- Tuto CONTEXTUEL au ralenti -----------------------------------------------------
// Pas de consignes au départ : la PREMIÈRE fois qu'une famille d'obstacle
// arrive (tap / appui long / double tap), le monde passe au ralenti pile au
// moment où il faut sauter, la consigne s'affiche, et le temps ne repart que sur
// le bon geste. L'obstacle expliqué ne fait jamais mal.
// Une famille est apprise pour de bon dès qu'elle a été franchie (localStorage).
const CONSEILS = {
  tap:    { titre: "TAPE !", sous: "un petit saut pour les petites bêtes" },
  haut:   { titre: "RESTE APPUYÉ !", sous: "plus tu tiens, plus tu sautes haut" },
  double: { titre: "TAPE… PUIS RE-TAPE !", sous: "double saut pour tout ce qui roule" },
};
const CLE_APPRIS = "jp2-appris", CLE_VUS = "jp2-conseils-vus";
function lireJson(k, def) { try { return JSON.parse(localStorage.getItem(k) || "null") || def; } catch (e) { return def; } }
function ecrireJson(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* navigation privée */ } }
function appris() { return new Set(lireJson(CLE_APPRIS, [])); }
function apprendre(f) { const a = appris(); a.add(f); ecrireJson(CLE_APPRIS, [...a]); }
// ralenti : facteur de temps du MONDE (1 = normal). La musique, elle, continue :
// seule l'horloge du monde (`tMonde`) prend du retard sur celle du morceau.
// Phases d'un conseil :
//   approche  : peu avant le bon moment (APPROCHE_S), le monde glisse vers
//               RALENTI_APPROCHE, pour laisser au joueur le temps de se poser ;
//   attente   : au bon moment, s'il n'a rien fait, quasi-gel (RALENTI_MIN) ;
//   enl_air   : appui long / double saut, ralenti le temps du deuxième geste ;
//   fini      : réussite → le temps repart d'un coup.
// Une famille est APPRISE dès que l'obstacle est franchi sans le toucher (quel
// que soit le geste), et n'est montrée qu'une fois.
const RALENTI_MIN = 0.015, RALENTI_APPROCHE = 0.25, APPROCHE_S = 0.7;
const conseil = { r: null, famille: null, phase: null, alpha: 0, ok: 0, tampon: false, touche: false };
let ralenti = 1, retardMonde = 0;
function tMonde() { return clock.now() - retardMonde; }
function conseilCouper() { projo.type = null; conseil.plane = false; conseil.r = null; conseil.phase = null; conseil.alpha = 0; conseil.ok = 0; conseil.tampon = false; audio.setRalenti(false); }
function conseilReset() { conseilCouper(); ralenti = 1; retardMonde = 0; }
// Temps avant que l'obstacle de la rangée r croise le joueur (s), ou null.
function tempsAvant(r, row, tm, vitesse) {
  if (row.type === "statique") return (r - player.v) / Math.max(0.5, vitesse);
  if (!row.armed) return null;
  if (row.type === "contresens") { const o = rows.contresensAt(r, row, tm); return o ? (o.v - player.v) / Math.max(0.5, vitesse + row.vitesse) : null; }
  return (r - player.v) / Math.max(0.5, vitesse);
}
function momentIdeal(f) { return rows.montee(f) + 0.03; } // le moment du joueur idéal (outils/mesurer.mjs), un poil avant
function conseilCherche(tm, vitesse) {
  if (conseil.r !== null || projo.type || game.sprint || game.turbo > 0) return;
  const deja = appris();
  if (deja.size >= 3) return;
  const vus = lireJson(CLE_VUS, {});
  const r0 = Math.floor(player.v) + 1;
  for (let r = r0; r <= r0 + 30; r++) {
    const row = rows.rowAt(r);
    if (row.type !== "statique" && row.type !== "traverse" && row.type !== "contresens") continue;
    const f = rows.familleDe(row.kind);
    if (f === "sol") return; // la mouette n'a pas de tuto : elle se lit (et c'est le dernier obstacle à voir)
    if (deja.has(f) || (vus[f] || 0) >= 1) continue; // UNE seule fois par famille
    // L'obstacle RÉSERVÉ au tuto (route dégagée, rows.degagerTutos) ne file
    // jamais, même si le joueur est en l'air : sinon le tuto partirait sur
    // l'obstacle suivant, sans route dégagée (mesuré). Les autres attendent le sol.
    const reserve = (game.tutos || []).includes(r);
    if (!player.auSol && !reserve) return;
    const t = tempsAvant(r, row, tm, vitesse);
    if (t !== null && t > (reserve ? 0.1 : momentIdeal(f)) && t <= momentIdeal(f) + APPROCHE_S) {
      conseil.r = r; conseil.famille = f; conseil.phase = "approche"; conseil.ok = 0; conseil.tampon = false; conseil.touche = false; conseil.plane = false;
      vus[f] = (vus[f] || 0) + 1; ecrireJson(CLE_VUS, vus);
      audio.setRalenti(true);
    }
    return; // seul l'obstacle le plus proche compte
  }
}
// Filtre du tap pendant un conseil (projecteur, approche, double saut).
let tapMuetJusqua = 0;
function conseilTap(tap, tm, vitesse) {
  // Le tap qui FERME un projecteur n'est jamais un saut — ni celui qui le suit
  // de près (double tap, appui nerveux) : fermer « ne saute pas, roule dessous »
  // envoyait droit dans la mouette (21 novembre 2026).
  if (projo.type) {
    if (tap && projo.age > 0.5) {
      // Plusieurs écrans : un tap passe au suivant, le dernier fait repartir.
      // L'écran suivant arrive déjà opaque, mais n'accepte un tap qu'après 0,3 s.
      if (projo.page < PROJECTEURS[projo.type].length - 1) { projo.page++; projo.age = 0.2; }
      else { projoFin(); tapMuetJusqua = perfClock() + 0.6; }
    }
    return false;
  }
  if (tap && perfClock() < tapMuetJusqua) return false;
  if (conseil.r === null) return tap;
  if (conseil.phase === "approche") {
    const t = tempsAvant(conseil.r, rows.rowAt(conseil.r), tm, vitesse);
    // Tap pendant l'approche : on saute TOUT DE SUITE — différer le saut se
    // ressent comme de la latence.
    if (tap && player.auSol) {
      const avance = t !== null ? t - momentIdeal(conseil.famille) : 0;
      // Un saut trop tôt PLANE au-dessus de l'obstacle expliqué (voir la
      // physique du saut) ; jamais de double saut automatique.
      conseil.plane = conseil.famille !== "double" && avance > 0.12;
      conseil.phase = "attente";
      return true;
    }
    if (t !== null && t <= momentIdeal(conseil.famille)) conseil.phase = "attente";
    return false;
  }
  // Double saut : un re-tap AVANT le sommet est gardé et part au sommet (un
  // re-tap trop tôt donnait un double saut trop bas pour le tracteur).
  if (conseil.phase === "enl_air" && conseil.famille === "double") {
    if (tap && player.jumpVy > APEX_VY) { conseil.tampon = true; return false; }
    if (conseil.tampon && player.jumpVy <= APEX_VY) { conseil.tampon = false; return true; }
  }
  return tap;
}
const APEX_VY = 0; // au sommet du premier saut, comme le joueur idéal (rows.arcs)
function conseilReussi() { if (conseil.phase === "fini") return; conseil.phase = "fini"; ralenti = Math.max(ralenti, 0.6); conseil.ok = 0.9; audio.setRalenti(false); sfx.piece(); }
function conseilGeste(ev) {
  if (conseil.r === null || conseil.phase === "fini") return;
  const f = conseil.famille;
  // Tap et appui long : réussis dès le décollage (la tenue est offerte). Le
  // double attend encore son re-tap, au sommet.
  if (ev === "jump") { if (f === "tap") conseilReussi(); else { conseil.phase = "enl_air"; conseil.tampon = false; } }
  else if (ev === "haut" && f === "haut") conseilReussi(); // l'appui a tenu (> 0,12 s)
  else if (ev === "salto") conseilReussi(); // un double saut passe tout
}
function conseilStep(dt, tm, vitesse) {
  conseilCherche(tm, vitesse);
  let cible = 1;
  if (projo.type) { projo.age += dt; cible = RALENTI_MIN; if (projo.age > 8) projoFin(); }
  if (conseil.r !== null) {
    // Un tap pendant l'approche : le temps REPART tout de suite.
    if (conseil.phase === "approche") cible = conseil.tampon ? 1 : RALENTI_APPROCHE;
    else if (conseil.phase === "attente") cible = RALENTI_MIN;
    else if (conseil.phase === "enl_air") {
      // Double : ralenti jusqu'au sommet, puis gel en attendant le re-tap.
      cible = conseil.famille === "double" && player.jumpVy <= APEX_VY ? RALENTI_MIN : 1;
      // (Appui long : réussi par conseilGeste("haut"), quand l'appui a tenu.)
    }
    // Obstacle dépassé : appris s'il n'a pas été touché (quel que soit le geste).
    if (player.v > conseil.r + 1.5) {
      if (!conseil.touche) { apprendre(conseil.famille); if (conseil.phase !== "fini") { conseil.ok = 0.9; sfx.piece(); } }
      conseil.r = null; conseil.phase = conseil.touche ? null : "fini"; audio.setRalenti(false);
    }
  }
  if (conseil.ok > 0) conseil.ok -= dt;
  const vis = conseil.r !== null && conseil.phase !== "fini";
  conseil.alpha = Math.max(0, Math.min(1, conseil.alpha + (vis || conseil.ok > 0 ? dt * 6 : -dt * 4)));
  // Freinage doux, reprise FRANCHE sur une réussite.
  ralenti += (cible - ralenti) * Math.min(1, dt * (cible < ralenti ? 6 : 20));
}
function conseilVue() {
  if (conseil.alpha <= 0 || !conseil.famille) return null;
  const c = CONSEILS[conseil.famille];
  const fini = conseil.phase === "fini" || conseil.r === null;
  const titre = conseil.phase === "enl_air" ? (conseil.famille === "haut" ? "TIENS… TIENS !" : "RE-TAPE EN L'AIR !") : c.titre;
  return { titre: fini ? "BIEN !" : titre, sous: fini ? null : c.sous, onglet: fini ? "BIEN !" : "À TOI", ok: fini, alpha: conseil.alpha, y: safeTop + 96 };
}

// Où est, à l'écran, ce que la consigne en cours fait franchir ? Le cercle
// (hud.renderCible) se pose dessus ; null si on ne le voit pas encore.
function cibleConseil(tm) {
  if (conseil.r === null || conseil.phase === "fini") return null;
  const r = conseil.r, row = rows.rowAt(r);
  if (!row || row.type === "safe") return null;
  const K = rows.KINDS[row.kind];
  let u = 0, v = r;
  if (row.type === "contresens") { const o = rows.contresensAt(r, row, tm); if (!o) return null; v = o.v; }
  else if (row.type === "traverse") { const c = rows.crossersAt(r, row, tm)[0]; if (!c) return null; u = c.u; }
  const bas = rows.basObstacle(row.kind, r), haut = rows.hauteurObstacle(row.kind, r);
  const p = scene.project(u, v, rows.solAt(v) + (bas + haut) / 2);
  if (p.x < 0 || p.x > width * 0.97) return null;
  const grand = Math.max(K.traverse ? K.larg : K.long, haut - bas);
  return { x: p.x, y: p.y, r: Math.max(38, scene.echelle(u) * 0.5 * grand * 1.3 + 12) };
}

// --- Projecteur ------------------------------------------------------------------
// Première brique de lait : une fois par joueur (jp2-conseils-vus), le monde
// gèle, l'écran s'assombrit sauf autour de l'objet, une indication s'affiche,
// et un tap passe à l'écran suivant, puis fait repartir. Le panneau
// « attention » n'a pas de projecteur : il se comprend seul.
const PROJECTEURS = {
  // UN écran, UNE idée, en quelques mots : on joue, on ne lit pas.
  lait: [{ titre: "LAIT = INVINCIBLE", sous: "Fonce dans tout !" }],
  mouette: [{ titre: "LES MOUETTES !", sous: "Ne saute pas : roule dessous" }],
};
const projo = { type: null, x: 0, y: 0, r: 40, age: 0, page: 0 };
function projoLancer(type, x, y, r) {
  if (!gameStarted || game.sprint || game.ended || clock.now() < 1 || projo.type) return;
  // Jamais pendant un turbo ou une consigne, ni juste avant un tuto : deux
  // explications qui se marchent dessus, et ni l'une ni l'autre ne rentre.
  // ⚠️ Mais la chose a été VUE : on le note, pour ne pas l'expliquer plus tard
  // comme une nouveauté (« tu m'as mis "attention, les mouettes" alors que
  // j'en avais déjà croisé », 21 novembre 2026).
  if (game.turbo > 0 || conseil.r !== null || (game.tutos || []).some((r) => r > player.v - 2 && r - player.v < 30)) {
    const deja = lireJson(CLE_VUS, {});
    if (!deja[type]) { deja[type] = 1; ecrireJson(CLE_VUS, deja); }
    return;
  }
  const vus = lireJson(CLE_VUS, {});
  if ((vus[type] || 0) >= 1) return;
  vus[type] = 1; ecrireJson(CLE_VUS, vus);
  Object.assign(projo, { type, x, y, r, age: 0, page: 0 });
  audio.setRalenti(true);
}
function projoSuivre(type, x, y) { if (projo.type === type) { projo.x = x; projo.y = y; } }
function projoFin() { if (!projo.type) return; projo.type = null; if (conseil.r === null) audio.setRalenti(false); }

// --- Effets ------------------------------------------------------------------
// Pastilles : les annonces de course sont de petites pastilles au-dessus du
// joueur, là où le regard suit déjà l'action, plutôt que des bandeaux.
const pastilles = [];
function pousserPastille(texte, duree = 2) {
  pastilles.push({ texte, age: 0, duree });
  if (pastilles.length > 2) pastilles.shift();
}
const popups = [];
function pousserPopup(texte, couleur) {
  const decalage = popups.filter((p) => p.age < 0.5).length * 24;
  popups.push({ texte, couleur, age: 0, decalage });
  if (popups.length > 3) popups.shift();
}
let banner = null;
// `etiquette` : le mot écrit dans l'onglet de couleur du bandeau.
function afficherBanner(titre, sous, couleur, duree = 2.4, etiquette = "") { banner = { titre, sous, couleur, duree, timer: duree, etiquette }; }
const shake = { time: 0, duration: 0.5, amp: 6 };
const rendusRates = new Set();   // une trace par message, pas une par image
let damageFlash = 0;
let hudAlpha = 0;
const HUD_FADE = 0.6;
let hintTimer = 0;
let reviveShieldUntil = -Infinity;
const JAUNE = "#ffcf2e", ROUGE = "#e13e26";

// --- Départ / rejeu -----------------------------------------------------------------
let paletteJoueur = PALETTES.pmc;
// Le premier de la ligue porte la couronne : sur lui si c'est le joueur, sur
// le pote concerné sinon (friends.setLeader).
function paletteDuJoueur() {
  const P = paletteDepuisSkin(screens.getSkin()), chef = screens.getLeader();
  return chef && chef === screens.getPseudo() ? couronner(P) : P;
}
function preparerJoueur() {
  paletteJoueur = paletteDuJoueur();
  friends.setLeader(screens.getLeader());
  scene.setVille(screens.getVille());
  masqueCache.clear();
}
// Graine du sprint du dimanche : la même route pour tout le monde ce jour-là.
function graineSprint() { let h = 0; for (const ch of net.jourSprint()) h = (h * 31 + ch.charCodeAt(0)) % 100000; return h; }
// --- La course de la ligue -----------------------------------------------------------
// Une ligue = une graine (regles.graineLigue) : tous ses membres jouent la
// MÊME route. Le sprint garde sa graine du jour ; sans ligue, graine aléatoire
// (chaque partie différente). Calcule aussi le score PARFAIT de la course
// (simulation.js, ~4 ms, avec le nombre de potes possibles = les autres
// membres) et va chercher le FANTÔME du meilleur de la ligue.
function semerCourse() {
  const l = screens.getLigue();
  const seed = game.sprint ? graineSprint() : l ? graineLigue(l.code) : Math.floor(Math.random() * 100000);
  rows.reseed(seed);
  rows.reset();
  game.graine = seed;
  game.ligueCourse = !!l && !game.sprint;
  game.boost = game.sprint ? 1 : screens.getBoost().mult; game.boostAnnonce = false;
  game.tapHint = !game.sprint && screens.getParties() < 3; // sprint : même règle pour tous
  game.scoreMax = game.ligueCourse ? Math.round(scoreParfait(seed, friends.max()).score * game.boost) : null;
  fantome.demarrerEnregistrement();
  ghost = null;
  game.tutos = [];
  degagerTutos(0);
  // Fantôme non chargé (voir chargerFantome) ; la trace part toujours, pour
  // pouvoir le rebrancher.
}
// Le tuto garde la route pour lui (rows.degagerTutos) :
// rien juste avant ni juste après l'obstacle qu'on va expliquer — seulement
// pour qui a encore une famille à voir, jamais en sprint. Rappelé après un
// turbo de brique de lait : sa fenêtre sûre a pu effacer l'obstacle réservé
// (mesuré, outils/tuto-neuf.mjs) — on en réserve alors un autre plus loin.
function degagerTutos(depuis) {
  if (game.sprint) { game.tutos = []; return; }
  const deja = appris(), vus = lireJson(CLE_VUS, {});
  const aVoir = ["tap", "haut", "double"].filter((f) => !deja.has(f) && !((vus[f] || 0) >= 1));
  const gardes = (game.tutos || []).filter((r) => r >= depuis && rows.rowAt(r).type !== "safe");
  const familles = aVoir.filter((f) => !gardes.some((r) => rows.familleDe(rows.rowAt(r).kind) === f));
  game.tutos = familles.length ? rows.degagerTutos(familles, depuis, gardes) : gardes;
}
let ghost = null; // { graine, pseudo, palette, trace } — le meilleur de la ligue
// ⚠️ EN SOMMEIL (fantôme retiré de l'écran) : la trace part toujours avec le
// score ; pour le rallumer, appeler chargerFantome(l, graine) dans
// requestGameStart une fois la base v2 branchée.
async function chargerFantome(l, seed) {
  const f = await net.fantome(l.code, seed);
  if (!f || seed !== game.graine) return;
  const trace = fantome.decoder(f.trace);
  if (!trace) return;
  const membre = (l.membres || []).find((m) => m.nom === f.pseudo);
  const base = PALETTES.potes[0];
  const palette = membre && membre.skin ? paletteDepuisSkin(membre.skin, base) : base;
  ghost = { graine: seed, pseudo: f.pseudo, metres: f.metres, palette, trace };
}

function requestGameStart(opts = {}) {
  game.startedAt = perfClock();
  startRequested = true;
  startRequestedAt = perfClock();
  hintTimer = 9;
  game.sprint = !!opts.sprint;
  game.sonAnnonce = screens.consommerAnnonceSon(); // la carte « Monte le son » vient de passer : le décompte ne le répète pas
  semerCourse();
  preparerJoueur();
  net.evenement("course_debut", { pseudo: screens.getPseudo() || null, source: screens.getSource(), ligue: screens.getLigue() ? screens.getLigue().code : null, details: { partie: screens.getParties(), sprint: !!opts.sprint, rejouer: false } });
  if (screens.getParties() === 0) net.evenement("premiere_course", { pseudo: screens.getPseudo() || null, source: screens.getSource(), ligue: screens.getLigue() ? screens.getLigue().code : null });
  conseilReset();
  screens.compterPartie();
  game.invitePrevue = !game.sprint && screens.doitProposerInvite();
  poserJetpack();
  bruitages.prechargerVoix();
}
function isGameStartRequested() { return startRequested; }

function resetRun() {
  game.metres = 0; game.points = 0; game.potesGagnes = 0; game.etoiles = 0;
  game.ended = false; game.endReason = null; game.reviveOffered = false; game.sansFaute = true;
  game.turbo = 0; game.finAge = -1; game.arriveeR = null; game.surHalle = false; tombes.clear(); ejectes.clear(); ecrases.clear(); game.invincibleAnnonce = false;
  // ⚠️ Le bouclier est une date sur l'horloge du MORCEAU, qui repart de 0 :
  // gardé, un turbo fini à 150 s rendait la course suivante invincible
  // jusqu'à 150 s (outils/bouclier.mjs).
  reviveShieldUntil = -Infinity; canvas.classList.remove("turbo");
  audio.oublierMarchand();
  game.startedAt = perfClock();
  player.u = 0; player.prevU = 0; player.v = 0; player.prevV = 0; cameraX = null;
  player.jumpY = 0; player.prevJumpY = 0; player.jumpVy = 0; player.doubled = false; player.flip = 0; player.prevFlip = 0; player.tHaut = 0; player.roue = 0; player.prevRoue = 0;
  game.cibleRachat = null;
  sparkles.length = 0; ghosts.length = 0; eclats.length = 0; boules.length = 0; motBoum = 0;
  speed = V_UNIT * window.CONFIG.vitesseBase; nuitDebut = null;
  friends.reset();
  ambiance.reinitialiser(); alertesVues.clear(); montagneFondu = 0; leveeCam = 0; scene.setLevee(0); plageFondu = 0; scene.setPlage(0);
  jet.r = null; jet.pris = false; jet.reste = 0; jet.pieces = []; jet.trace = []; jet.flamme = false; jet.enregistre = false; jet.appuiVu = false;
  popups.length = 0; pastilles.length = 0; banner = null; damageFlash = 0; shake.time = 0; hudAlpha = 0; hintTimer = 6;
  canvas.classList.remove("game-over-bw", "danger", "turbo");
  scene.setNight(0);
}

function restartGame(opts = {}) {
  net.evenement("course_debut", { pseudo: screens.getPseudo() || null, source: screens.getSource(), ligue: screens.getLigue() ? screens.getLigue().code : null, details: { partie: screens.getParties(), sprint: !!opts.sprint, rejouer: true } });
  screens.preparerLigue();
  preparerJoueur();
  game.sprint = !!opts.sprint; // REJOUER après un sprint = une vraie course ; le menu peut relancer un sprint
  game.sonAnnonce = false;
  audio.restart();
  if (audio.isRunning()) {
    clock.setTimeSource(audio.now);
    audioDrivesClock = true;
    audioWatch.lastT = -1; audioWatch.lastReal = perfClock();
  } else {
    useFallbackClock(false);
  }
  resetRun();
  semerCourse();
  ancrerDepartSurLaGrille();
  gameStarted = true;
  startRequested = true;
  conseilReset();
  screens.compterPartie();
  game.invitePrevue = !game.sprint && screens.doitProposerInvite();
  poserJetpack();
  bruitages.prechargerVoix();
}

// --- Mort / fin ------------------------------------------------------------------
function mourir(ev) {
  conseilCouper();
  // `cause` : ce qui a tué (tracteur, poule, boue…) — dit OÙ la course devient injuste.
  net.evenement("mort", { pseudo: screens.getPseudo() || null, source: screens.getSource(), ligue: screens.getLigue() ? screens.getLigue().code : null, details: { partie: screens.getParties(), temps: Math.round(Math.max(0, clock.now())), score: Math.floor(game.metres), seconde: game.reviveOffered, cause: (ev && ev.kind) || null } });
  game.sansFaute = false;
  triggerShake(10, 0.6);
  damageFlash = 1;
  vibrer([120, 60, 200]);
  sfx.potePerdu();
  if (!game.reviveOffered) {
    game.reviveOffered = true;
    revivePaused = true;
    applyPauseState();
    screens.hidePauseButton();
    canvas.classList.add("game-over-bw");
    screens.openReviveSheet({
      metres: game.metres,
      potes: friends.maxReached(),
      onAccept: () => {
        canvas.classList.remove("game-over-bw");
        revivePaused = false;
        applyPauseState();
        screens.showPauseButton();
        consumeJumpPress();
        const retour = Math.min(2, friends.maxReached());
        for (let i = 0; i < retour; i++) friends.join(player);
        pousserPastille(retour > 1 ? "TES POTES SONT REVENUS" : retour === 1 ? "TON POTE EST REVENU" : "C'EST REPARTI", 2);
        reviveShieldUntil = clock.now() + 2.5;
      },
      onDecline: () => { revivePaused = false; applyPauseState(); endGame("mort"); },
      onReplay: () => { revivePaused = false; applyPauseState(); restartGame(); },
    });
  } else {
    endGame("mort");
  }
}

// Fin du morceau : « TERMINÉ ! », le joueur continue de rouler 1,5 s en roue
// libre, puis l'écran de fin.
function terminer() {
  conseilCouper();
  game.ended = true;
  game.endReason = "fin";
  game.finAge = 0;
  sfx.fin();
  vibrer([60, 40, 60, 40, 120]);
  screens.hidePauseButton();
  const record = !game.sprint && game.metres > screens.getRecord();
  if (record) screens.setRecord(game.metres);
  screens.showEndScreen({ metres: game.metres, potesMax: friends.maxReached(), record, fin: true, sprint: game.sprint, scoreMax: game.scoreMax });
  screens.finLigue(game.metres, friends.maxReached(), game.sprint ? "sprint" : "course", bilanCourse());
  net.evenement("course_finie", { pseudo: screens.getPseudo() || null, source: screens.getSource(), ligue: screens.getLigue() ? screens.getLigue().code : null, details: { partie: screens.getParties(), score: Math.floor(game.metres), potes: friends.maxReached(), potesFin: friends.count(), temps: Math.round(Math.max(0, clock.now())) } });
}

function endGame(reason) {
  conseilCouper();
  audio.couperMarchand();
  game.ended = true;
  game.endReason = reason;
  canvas.classList.add("game-over-bw");
  canvas.classList.remove("turbo");
  screens.hidePauseButton();
  const record = game.metres > screens.getRecord();
  if (record) screens.setRecord(game.metres);
  screens.showEndScreen({ metres: game.metres, potesMax: friends.maxReached(), record, fin: false, sprint: game.sprint, scoreMax: game.scoreMax });
  screens.finLigue(game.metres, friends.maxReached(), game.sprint ? "sprint" : "course", bilanCourse());
}

// Ce que la fin de course envoie à la ligue : graine (le classement d'une
// ligue ne compare que les courses de la même route) et trace du fantôme.
function bilanCourse() { return { graine: game.graine, trace: fantome.encoder(), scoreMax: game.scoreMax, duree: Math.max(0, clock.now()), fin: game.endReason === "fin" }; }

function triggerShake(amp, duration) { if (MOUVEMENT_REDUIT) return; shake.amp = amp; shake.duration = duration; shake.time = duration; }

function arriveePote(pote, direct) {
  if (!pote) return;
  sfx.pote();
  vibrer(30);
  // Aucun texte à l'écran : un son et une vibration suffisent.
  audio.playComboJingle(Math.min(6, friends.count()));
}

// `val` = 2 pour la pièce DOUBLE : elle compte pour deux
// pièces, au score comme vers le prochain pote.
function gagnerPiece(u, v, val = 1) {
  const mult = multiplicateur();
  const m = window.CONFIG.pieceMetres * mult * val;
  game.points += val;
  game.metres += m;
  game.etoiles += val;
  semerSparkles(u, v, val > 1 ? 14 : undefined, val > 1 ? "#ffd84a" : undefined);
  if (val > 1) { sfx.pieceDouble(); pousserPopup("+2 PIÈCES", JAUNE); } else sfx.piece();
  while (game.potesGagnes < window.CONFIG.potesPaliers.length && game.points >= window.CONFIG.potesPaliers[game.potesGagnes]) {
    game.potesGagnes += 1;
    arriveePote(friends.join(player), false);
  }
  // Rachat d'un pote perdu une fois tous les paliers franchis.
  if (game.cibleRachat !== null && game.cibleRachat !== undefined && game.points >= game.cibleRachat) {
    game.cibleRachat = null;
    const pote = friends.join(player);
    if (pote) arriveePote(pote, false);
    armerRachat();
  }
}
function gagnerLait(u, v) {
  game.turbo = window.CONFIG.laitDureeS || 5;
  sfx.lait();
  vibrer(40);
  semerSparkles(u, v, 16, "#ffffff");
  // Le lait se boit d'un coup : une grande onde de choc part du vélo.
  boules.push({ v: player.v, h: rows.solAt(player.v) + 1, vit: speed, age: 0, onde: true });
  triggerShake(7, 0.3);
  pousserPastille("TU EXPLOSES TOUT · ×2", 1.8);
  canvas.classList.add("turbo");
  // Les obstacles restent : le turbo les fait exploser. Seule sa sortie est dégagée.
  const [debutFenetre, finFenetre] = fenetreApresTurbo(player.v, speed, Math.floor(player.v + 0.5) + scene.ROWS_AHEAD + 1);
  rows.ouvrirFenetreSure(debutFenetre, finFenetre);
  if ((game.tutos || []).length) degagerTutos(finFenetre + 1);
}
function gagnerRouge(u, v) {
  sfx.rouge();
  semerSparkles(u, v, 22, "#ff5a3c");
  const pote = friends.join(player);
  if (pote) arriveePote(pote, true);
  else { game.metres += 40 * multiplicateur(); pousserPopup("+40 PTS", JAUNE); }
}

// Une bête percutée tombe : on retient la rangée et
// l'instant, le rendu la fait basculer pendant 1,6 s.
const tombes = new Map();
function marquerTombe(ev, now) { if (ev.r !== undefined && !KINDS_ROULANTS.has(ev.kind)) tombes.set(ev.r, now); }
// Ce qui ROULE (ou glisse, ou marche) et qu'on percute en étant invincible —
// turbo du lait, bouclier de reprise — est ÉJECTÉ : il s'envole en tournant
// et disparaît. Sans ça, traverser un obstacle sous invincibilité ressemble à
// un bug de collision.
const ejectes = new Map(); // rangée → { t0 (horloge du monde), v (où il était), vit (entraînement) }
const EJECTION_S = 0.8; // un saut, un tour sur lui-même, il disparaît (1,5 s et 1,8 tour avant)
function poserEjecte(r, now, vit) {
  const row = rows.rowAt(r), o = row.type === "contresens" ? rows.contresensAt(r, row, now) : null;
  const v = o ? o.v : r;
  ejectes.set(r, { t0: now, v, sens: r % 2 ? 1 : -1, vit });
  if (ejectes.size > 40) ejectes.delete(ejectes.keys().next().value);
  return v;
}
function ejecter(ev, now) {
  if (ev.r === undefined || !KINDS_ROULANTS.has(ev.kind) || ejectes.has(ev.r)) return;
  poserEjecte(ev.r, now, speed * 0.6);
}
// Dessin d'un éjecté : il part en cloche vers le haut en tournant, emporté dans le
// sens de la course pour rester à l'écran, et rétrécit à la fin de son vol.
function dessinerEjecte(ej, K, tm, dessin) {
  const a = tm - ej.t0;
  if (a < 0 || a > EJECTION_S) return;
  const lift = 11 * a - 3.2 * a * a, du = 2 * a, v = ej.v + (ej.vit || 0) * a;
  const c = scene.project(du, v, lift + K.h / 2);
  const reste = Math.max(0, Math.min(1, (EJECTION_S - a) / 0.3));
  ctx.save();
  ctx.translate(c.x, c.y); ctx.rotate(ej.sens * Math.PI * 2 * Math.min(1, a / EJECTION_S)); ctx.scale(reste, reste); ctx.translate(-c.x, -c.y);
  props.couperFaisceaux(true);
  try { scene.avecLift(lift + rows.solAt(v), () => dessin(du, v)); } finally { props.couperFaisceaux(false); ctx.restore(); }
}

// --- LES EXPLOSIONS DU TURBO -------------------------------------------------------
// Avec le lait, tout ce qui est sur la route explose devant le vélo, même si le
// joueur saute : l'obstacle part en l'air, une boule de feu, une gerbe de débris.
const eclats = [], boules = [];
const COULEURS_ECLATS = ["#fff4c0", "#ffcf2e", "#ff8a2e", "#e13e26", "#f4efe4", "#3a3a40"];
// Plus d'onomatopées écrites (« BOUM ! », « PAF ! », « TURBO ! ») depuis le
// 15 novembre 2026 : « on veut juste l'animation, pas le texte ».
const PORTEE_SOUFFLE = 2.6; // rangées devant le vélo
let motBoum = 0, nbExplosions = 0;
function exploser(r, kind, now) {
  if (r === undefined || ejectes.has(r)) return;
  nbExplosions += 1;
  const vit = speed * (window.CONFIG.laitVitesse || 1.2);
  const v = poserEjecte(r, now, vit * 0.85);
  const K = rows.KINDS[kind], h = rows.solAt(v) + (K.bas || 0) + (K.h || 1) / 2;
  const n = MOUVEMENT_REDUIT ? 6 : 14;
  for (let i = 0; i < n && eclats.length < 170; i++) {
    eclats.push({
      u: (Math.random() - 0.5) * 0.9, v, h,
      vu: (Math.random() - 0.5) * 3, vv: vit * (0.35 + Math.random() * 0.7), vh: 2 + Math.random() * 5,
      rot: Math.random() * 6, vrot: (Math.random() - 0.5) * 18,
      taille: 0.05 + Math.random() * 0.09, couleur: COULEURS_ECLATS[i % COULEURS_ECLATS.length], age: 0, vie: 0.5 + Math.random() * 0.35,
    });
  }
  boules.push({ v, h, vit: vit * 0.85, age: 0 });
  bruitages.jouer("explosion", { prioritaire: true, pan: 0.1 });
  triggerShake(5, 0.25);
  vibrer(45);
}
// Le souffle : tout obstacle qui arrive à portée du vélo pendant le turbo.
function souffleTurbo(tm) {
  // Une traînée de feu derrière le vélo, tout le temps du turbo.
  if (!MOUVEMENT_REDUIT && eclats.length < 170 && Math.random() < 0.25) {
    const vit = speed * (window.CONFIG.laitVitesse || 1.2);
    eclats.push({
      u: (Math.random() - 0.5) * 0.5, v: player.v - 0.6, h: player.jumpY + 0.25 + Math.random() * 0.5,
      vu: (Math.random() - 0.5) * 1.5, vv: vit * (0.35 + Math.random() * 0.4), vh: 1 + Math.random() * 3,
      rot: Math.random() * 6, vrot: 9, taille: 0.06 + Math.random() * 0.08,
      couleur: COULEURS_ECLATS[Math.floor(Math.random() * 4)], age: 0, vie: 0.35 + Math.random() * 0.25,
    });
  }
  // ⚠️ Plus de SOUFFLE devant le vélo (21 novembre 2026) : tout sautait à 2,6
  // rangées, avant d'être touché, et même ce qu'on évitait (la mouette sous
  // laquelle on passe, la voiture qu'on saute). N'explose que ce que la boîte
  // de collision touche pour de bon : toucherJoueur().
}
function vieillirExplosions(dt) {
  for (let i = eclats.length - 1; i >= 0; i--) {
    const e = eclats[i];
    e.age += dt; e.u += e.vu * dt; e.v += e.vv * dt; e.h += e.vh * dt; e.vh -= 16 * dt; e.rot += e.vrot * dt;
    if (e.age > e.vie) eclats.splice(i, 1);
  }
  for (let i = boules.length - 1; i >= 0; i--) { const b = boules[i]; b.age += dt; b.v += b.vit * dt; if (b.age > 0.75) boules.splice(i, 1); }
}
function dessinerExplosions() {
  const K = scene.scale();
  for (const b of boules) {
    const p = scene.project(0, b.v, b.h);
    // ⚠️ Taille revue le 15 novembre 2026 (« l'animation est beaucoup trop
    // grosse par rapport aux éléments ») : la boule montait à 2,9 unités de
    // rayon — trois obstacles de large. Elle reste maintenant à l'échelle de
    // ce qui explose (≈ 1,2 unité au plus).
    if (b.age > 0.36) continue;
    const a = b.age / 0.36, f = 1 - a;
    const R = K * (b.onde ? 0.5 + 1.1 * Math.sqrt(a) : 0.3 + 0.9 * Math.sqrt(a));
    if (b.onde) {
      // Le lait bu : une onde BLANCHE, pas une explosion (rien n'explose).
      ctx.strokeStyle = `rgba(255,255,255,${0.9 * f})`;
      ctx.lineWidth = Math.max(1.5, K * 0.16 * f);
      ctx.beginPath(); ctx.arc(p.x, p.y, R, 0, Math.PI * 2); ctx.stroke();
      continue;
    }
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, R);
    g.addColorStop(0, `rgba(255,252,225,${f})`);
    g.addColorStop(0.35, `rgba(255,190,60,${0.9 * f})`);
    g.addColorStop(0.7, `rgba(235,80,35,${0.55 * f})`);
    g.addColorStop(1, "rgba(120,30,20,0)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(p.x, p.y, R, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `rgba(255,255,255,${0.7 * f})`;
    ctx.lineWidth = Math.max(1, K * 0.08 * f);
    ctx.beginPath(); ctx.arc(p.x, p.y, R * 1.15, 0, Math.PI * 2); ctx.stroke();
  }
  for (const e of eclats) {
    const p = scene.project(e.u, e.v, e.h), c = K * e.taille * Math.min(1, (e.vie - e.age) / 0.2 + 0.25);
    ctx.save();
    ctx.translate(p.x, p.y); ctx.rotate(e.rot);
    ctx.fillStyle = e.couleur;
    ctx.fillRect(-c, -c, c * 2, c * 2);
    ctx.restore();
  }
}
// Une bête écrasée s'aplatit en 0,12 s autour de ses pieds, puis reste là.
function aplati(r, age, dessin) {
  const k = Math.min(1, Math.max(0, age) / 0.12), c = scene.project(0, r, 0); // dans surSol : le sol est déjà levé
  ctx.save();
  ctx.translate(c.x, c.y); ctx.scale(1 + 0.3 * k, 1 - 0.72 * k); ctx.translate(-c.x, -c.y);
  try { dessin(); } finally { ctx.restore(); }
}
const KINDS_ROULANTS = new Set(["tracteur", "bus", "chasseneige", "skieur", "buggy", "pieton", "voiture", "contresens", "poulejetee", "mouette"]);

// Les PETITES BÊTES s'écrasent si on leur retombe dessus PAR LE DESSUS (le
// joueur descend et était au-dessus d'elles au pas d'avant) : rebond, aucun
// coût, comme dans Mario. De face, elles font toujours mal.
const ECRASABLES = new Set(["poule", "poulejetee", "chat", "chien", "cochon", "mouton"]);
const ecrases = new Map(); // rangée → instant (horloge du monde) où la bête a été aplatie
function parDessus(ev) { return ECRASABLES.has(ev.kind) && ev.haut !== undefined && player.jumpVy < 0 && player.prevJumpY >= ev.haut - 0.3; }
function ecraser(ev) {
  bruitages.choc(ev.kind, { pan: -0.15 });
  if (KINDS_ROULANTS.has(ev.kind)) ejecter(ev, tMonde()); else if (ev.r !== undefined) ecrases.set(ev.r, tMonde());
  player.jumpY = Math.max(player.jumpY, ev.haut);
  player.jumpVy = window.CONFIG.sautVitesse * 0.7; player.doubled = false; player.tHaut = window.CONFIG.sautTenueMaxS;
  semerSparkles(player.u, player.v, 10, "#ffffff");
  triggerShake(2, 0.15); vibrer(30);
  pousserPopup("ÉCRASÉ !", JAUNE);
}
const chocs = []; // debug : les derniers chocs (auto-audit)
function toucherJoueur(ev) {
  chocs.push({ r: ev.r, kind: ev.kind, conseil: conseil.r, dessus: parDessus(ev) }); if (chocs.length > 20) chocs.shift();
  if (conseil.r !== null && ev.r === conseil.r) { conseil.touche = true; return; } // l'obstacle expliqué ne fait pas mal
  if (ev.r !== undefined && ejectes.has(ev.r)) return; // déjà parti en l'air
  if (game.turbo > 0) {
    exploser(ev.r, ev.kind, tMonde());
    if (!game.invincibleAnnonce) { game.invincibleAnnonce = true; pousserPopup("TURBO : TU EXPLOSES TOUT !", JAUNE); }
    return;
  }
  // En vol au jetpack, le joueur ne contrôle que l'altitude (le tap ne fait
  // rien) : ce qu'il croise en l'air (mouette…) est balayé, jamais un choc.
  if (jet.reste > 0) {
    marquerTombe(ev, tMonde());
    ejecter(ev, tMonde());
    semerSparkles(player.u, player.v, 10, "#ffffff");
    return;
  }
  if (parDessus(ev)) { ecraser(ev); return; }
  // Le cri de ce qu'on a percuté (poule, vache…) ; pour un humain, la voix
  // suit la personne (homme / femme).
  bruitages.choc(ev.kind, { pan: -0.15, femme: ev.r !== undefined && humain(Math.round(ev.r), { enfants: false }).femme });
  // Invulnérable (turbo lait, bouclier de reprise) : la bête est quand même
  // renversée, avec une gerbe d'étincelles — sinon on croit à un bug de
  // collision.
  if (clock.now() < reviveShieldUntil || invincible) {
    marquerTombe(ev, tMonde());
    ejecter(ev, tMonde());
    semerSparkles(player.u, player.v, 14, "#ffffff");
    triggerShake(3, 0.2);
    // La première fois de la course, on le DIT.
    if (!game.invincibleAnnonce) { game.invincibleAnnonce = true; pousserPopup("INVINCIBLE !", JAUNE); }
    return;
  }
  marquerTombe(ev, tMonde());
  bruitages.aie(); // « Pfff… aïe ! » : la voix du joueur, à chaque choc qui fait mal
  if (friends.count() > 0) {
    // Deuxième moitié du morceau : chaque choc coûte un pote de plus ; dernier
    // cinquième : deux de plus.
    const avance = clock.now() / dureeCourse(), C = window.CONFIG;
    const cout = ev.cout + (avance > (C.chocPlusDeuxApres || 2) ? 2 : avance > (C.chocPlusUnApres || 2) ? 1 : 0);
    const perdus = friends.lose(cout);
    game.sansFaute = false;
    triggerShake(6, 0.45);
    damageFlash = 0.8;
    vibrer(90);
    sfx.potePerdu();
    // Juste « −1 POTE » en pop-up au-dessus du joueur, sans autre texte.
    pousserPopup(perdus.length > 1 ? `−${perdus.length} POTES` : "−1 POTE", ROUGE);
    armerRachat();
  } else {
    mourir(ev);
  }
}

// --- Les potes suivent le mouvement du joueur ------------------------------------
// Refaire le saut au même ENDROIT ne marche pas : une voiture en face a avancé
// entre-temps, et le pote retomberait dessus. Chaque saut retient donc
// l'obstacle qu'il franchit et la distance qui l'en séparait : le pote saute
// quand il est à la même distance de CE véhicule, là où il est.
function refObstacle(v, tm) {
  let best = null;
  for (let r = Math.floor(v) - 3; r <= v + 16; r++) {
    const row = rows.rowAt(r);
    let c = null, vit = 0;
    if (row.type === "statique") c = r;
    else if (row.type === "contresens" && row.armed) { const o = rows.contresensAt(r, row, tm); if (o) { c = o.v; vit = row.vitesse; } }
    if (c === null || c + rows.demiLongueurRoute(row.kind) + rows.VELO_DEMI <= v) continue;
    const t = (c - v) / Math.max(0.5, speed + vit);
    if (!best || t < best.t) best = { r, d: c - v, t };
  }
  return best && best.t < 2.5 ? { r: best.r, d: best.d } : null;
}
// Position actuelle de l'obstacle de la rangée r (null s'il n'existe plus).
function centreRef(r) {
  const row = rows.rowAt(r);
  if (row.type === "statique") return r;
  if (row.type === "contresens") { const o = rows.contresensAt(r, row, tMonde()); return o ? o.v : null; }
  return null;
}

// --- Traversées armées sur le passage du joueur --------------------------------
// Chaque espèce a son délai (rows.delaiArmement) : 4 s pour le tracteur,
// 5,5 s pour la voiture en face, le temps de vol pour la poule jetée.
const ARM_AHEAD_S = 5.5; // le plus long des délais : borne du balayage
function armerTraversees(now, vitesse) {
  const r0 = Math.floor(player.v + 0.5);
  const rMax = r0 + Math.ceil(vitesse * ARM_AHEAD_S) + 1;
  for (let r = Math.max(0, r0); r <= rMax; r++) {
    const row = rows.rowAt(r);
    if ((row.type !== "traverse" && row.type !== "contresens") || row.armed) continue;
    const tArr = now + (r - player.v) / Math.max(0.5, vitesse);
    if (tArr - now > rows.delaiArmement(row)) continue;
    rows.armer(row, now, tArr);
  }
}

// --- Simulation ------------------------------------------------------------------
const STEP = 1 / 120;
const MAX_FRAME_TIME = 0.1;

// Un pas de simulation (120 Hz). Les étapes s'enchaînent dans cet ordre :
// chacune lit ce que la précédente vient de poser.
function step(dt) {
  demarrerSiPret();
  surveillerHorlogeAudio();
  vieillirEffets(dt);
  if (!gameStarted) {
    player.pedal += 4.5 * dt;
    return;
  }
  if (game.ended) {
    rouleApresArrivee(dt);
    return;
  }
  if (isPaused()) return;

  const now = clock.now();
  // Deuxième partie : le joueur roule ~1,5 s, puis la pause « invite des
  // potes » (jamais pendant un turbo, un vol ou un tuto).
  if (game.invitePrevue && now >= 1.5 && game.turbo <= 0 && jet.reste <= 0 && conseil.r === null && !projo.type) {
    game.invitePrevue = false;
    invitePaused = true;
    applyPauseState();
    screens.hidePauseButton();
    screens.montrerInvitePotes(() => { invitePaused = false; applyPauseState(); if (!game.ended) screens.showPauseButton(); });
    return;
  }
  const phys = jumpPhysics();
  // Ralenti du tuto contextuel : le monde avance à `ralenti`, la musique non.
  const dtReel = dt;
  if (now >= 0) { conseilStep(dtReel, tMonde(), speed); dt = dtReel * ralenti; retardMonde += dtReel - dt; }
  const tm = tMonde();
  marchandPas();
  annoncerBoost(now);
  majCiel(now, dt);
  const marque = sauter(dt, now, tm, phys);
  const vitesse = avancer(dt, now, tm, phys, marque);
  // --- Traversées : armées pour croiser le joueur ---
  if (now >= 0) armerTraversees(tm, vitesse);
  collisionsEtPieces(now, tm);
  if (arriveeOuFin(now)) return;

  if (friends.count() > 0 || friends.maxReached() === 0) canvas.classList.remove("danger");
  else if (!game.ended) canvas.classList.add("danger");
}
// Départ : on attend que le son tourne (ou, faute de son, l'horloge de secours).
function demarrerSiPret() {
  if (!gameStarted && startRequested) {
    if (audio.isRunning()) {
      clock.setTimeSource(audio.now);
      audioDrivesClock = true;
      audioWatch.lastT = -1; audioWatch.lastReal = perfClock();
      gameStarted = true;
    } else if (perfClock() - startRequestedAt > AUDIO_START_TIMEOUT) {
      useFallbackClock(false);
      gameStarted = true;
    }
    if (gameStarted) { ancrerDepartSurLaGrille(); if (videoAuDepart) entrerVideoAuDepart(); }
  }
}
// Chien de garde de l'horloge audio : un son figé bascule sur l'horloge de secours.
function surveillerHorlogeAudio() {
  // ⚠️ Jamais pendant une pause : audio.now() y est GELÉ exprès (pauseAnchor).
  // Le chien de garde y verrait une horloge audio en panne et basculerait sur
  // l'horloge de secours… qui, elle, tourne : le monde avancerait derrière le
  // menu pause et la course se décalerait du morceau pour de bon.
  if (gameStarted && audioDrivesClock && !game.ended && !isPaused()) {
    const audioT = audio.now();
    if (audioT > audioWatch.lastT + 1e-4) { audioWatch.lastT = audioT; audioWatch.lastReal = perfClock(); }
    else if (perfClock() - audioWatch.lastReal > AUDIO_STALL_TIMEOUT) useFallbackClock(true);
  }

}
// Ce qui vieillit à chaque pas, course lancée ou non : étincelles, traînée du
// salto, popups, pastilles, bandeau, flash, secousse, fondu du HUD.
function vieillirEffets(dt) {
  player.prevU = player.u; player.prevV = player.v; player.prevJumpY = player.jumpY; player.prevPedal = player.pedal; player.prevFlip = player.flip;
  for (let i = sparkles.length - 1; i >= 0; i--) {
    const sp = sparkles[i];
    sp.age += dt; sp.u += sp.vu * dt; sp.v += sp.vv * dt; sp.h += sp.vh * dt; sp.vh -= 9 * dt;
    if (sp.age > 0.6) sparkles.splice(i, 1);
  }
  vieillirExplosions(dt);
  for (let i = ghosts.length - 1; i >= 0; i--) { ghosts[i].age += dt; if (ghosts[i].age > 0.35) ghosts.splice(i, 1); }

  for (let i = popups.length - 1; i >= 0; i--) { popups[i].age += dt; if (popups[i].age >= 1.1) popups.splice(i, 1); }
  for (let i = pastilles.length - 1; i >= 0; i--) { pastilles[i].age += dt; if (pastilles[i].age >= pastilles[i].duree) pastilles.splice(i, 1); }
  if (banner) { banner.timer -= dt; if (banner.timer <= 0) banner = null; }
  if (damageFlash > 0) damageFlash = Math.max(0, damageFlash - dt);
  if (shake.time > 0) shake.time = Math.max(0, shake.time - dt);
  if (hintTimer > 0 && gameStarted) hintTimer -= dt;

  if (gameStarted) {
    const enDecompte = clock.now() < -COUNT_IN_BEATS * clock.beatPeriod;
    const cible = game.ended || enDecompte ? 0 : 1;
    if (hudAlpha !== cible) { const pas = dt / HUD_FADE; hudAlpha = cible > hudAlpha ? Math.min(cible, hudAlpha + pas) : Math.max(cible, hudAlpha - pas); }
  }

}
function rouleApresArrivee(dt) {
  // Roue libre après « TERMINÉ ! » : on continue d'avancer, sans rien ramasser.
  if (game.finAge >= 0) {
    game.finAge += dt; player.v += speed * 0.6 * dt; player.pedal += speed * dt * 2;
    // … et la PESANTEUR continue : franchie en plein saut, la ligne
    // laisserait sinon le cycliste suspendu en l'air.
    player.prevJumpY = player.jumpY; player.prevFlip = player.flip;
    const sol = solSous(player.v, player.jumpY);
    if (player.jumpY > sol + 0.001 || player.jumpVy > 0) {
      player.jumpVy -= jumpPhysics().g * dt;
      player.jumpY += player.jumpVy * dt;
      if (player.flip > 0) player.flip = Math.min(Math.PI * 2, player.flip + dt * (Math.PI * 2 / 0.55));
      if (player.jumpY <= sol) { player.jumpY = sol; player.jumpVy = 0; player.doubled = false; player.flip = 0; player.tHaut = 0; }
    }
    player.auSol = player.jumpY <= sol + 0.001;
    friends.recordPlayer(player.v, null); friends.update(dt, player, jumpPhysics());
  }
}
function annoncerBoost(now) {
  // Le boost de ligue s'annonce au « GO ».
  if (!game.boostAnnonce && now >= COUNT_IN_GO_LINGER_S) {
    game.boostAnnonce = true;
    const b = screens.getBoost();
    // Pas aux premières parties : le doigt qui tape a la priorité au départ.
    if (game.boost > 1 && !game.tapHint) pousserPastille(`+${Math.round((game.boost - 1) * 100)} % GRÂCE À TES ${b.potes.length} POTES`, 2.4);
  }
}
// Nuit, plage, soleil, montagne, et caméra qui monte avec la colline.
function majCiel(now, dt) {
  // --- Nuit : tombe à partir de nuitDebutS, 30 s de transition ---
  const nd = nuitDebut !== null ? nuitDebut : window.CONFIG.nuitDebutS;
  // La plage de fin rallume un coucher de soleil : la nuit s'y lève tout à fait.
  // Une rampe régulière : scene.js en fait des mouvements (le soleil monte, la lune
  // descend, les montagnes s'enfoncent), pas un fondu.
  plageFondu = Math.max(0, Math.min(1, plageFondu + (rows.enPlage(Math.round(player.v + 8)) ? dt : -dt) / PLAGE_TRANSITION_S));
  scene.setPlage(plageFondu);
  canvas.classList.toggle("plage", plageFondu > 0.3);
  if (nd !== undefined) scene.setNight(Math.max(0, Math.min(1, (now - nd) / 30)) * (1 - plageFondu));
  // Le soleil traverse le ciel sur toute la durée du morceau.
  scene.setHeure(now / Math.max(1, window.CONFIG.dureeMorceau));
  // Montagnes proches en fondu quand on entre dans le biome montagne.
  montagneFondu += ((rows.enMontagne(Math.round(player.v)) ? 1 : 0) - montagneFondu) * Math.min(1, dt * 0.6);
  scene.setMontagne(montagneFondu);
  // La caméra monte avec la colline : son œil reste ≥ 2,4 u au-dessus de la
  // chaussée sous le joueur (scene.setLevee), pour tout voir par-dessus.
  leveeCam += (Math.max(0, rows.hauteurBosse(player.v) + 2.4 - (window.CONFIG.cameraHauteur || 3.6)) - leveeCam) * Math.min(1, dt * 3);
  scene.setLevee(leveeCam);

}
// Renvoie la marque du saut (« saut » / « double » / null) que la meute refera.
function sauter(dt, now, tm, phys) {
  // --- Saut : tap, maintien, double saut ---
  // ⚠️ Le sol n'est plus toujours 0 : sur une halle, le plancher monte
  // (rows.solAt). Décoller, retomber et « être au sol » se comparent donc à la
  // hauteur du sol SOUS le joueur, jamais à zéro.
  let marque = null; // « saut » ou « double » : la meute le refera au même endroit
  const solIci = solSous(player.v, player.jumpY);
  const enVol = jet.reste > 0;
  const tap = enVol ? (consumeJumpPress(), false) : conseilTap(consumeJumpPress(), tm, speed);
  if (enVol) voler(dt);
  if (tap && player.jumpY <= solIci + 0.02) {
    player.jumpVy = phys.vJump; player.jumpY = solIci + 0.001; player.doubled = false; player.tHaut = 0; player.tenueMarquee = false;
    marque = "saut"; sfx.saut(); conseilGeste("jump"); game.tapHint = false;
  } else if (tap && player.jumpY > solIci && !player.doubled) {
    player.jumpVy = phys.vDouble; player.doubled = true; player.flip = 0.001; player.tHaut = phys.tenueMax;
    marque = "double"; sfx.salto(); vibrer(25);
    semerSparkles(player.u, player.v, 12);
    conseilGeste("salto");
  }
  if (!enVol && player.jumpY > solIci) {
    // Tant que le doigt reste appuyé et qu'on monte, la pesanteur est réduite.
    // ⚠️ Aucun appui offert pendant les tutos : le saut est celui que fait le
    // doigt, sinon un tap court sauterait haut tout seul.
    const tenu = isHolding() && player.jumpVy > 0 && player.tHaut < phys.tenueMax;
    if (tenu) player.tHaut += dt;
    player.jumpVy -= (tenu ? phys.gTenu : phys.g) * dt;
    player.jumpY += player.jumpVy * dt;
    if (player.tHaut > 0.12 && !player.tenueMarquee) { player.tenueMarquee = true; friends.marquerTenue(); conseilGeste("haut"); }
    if (tenu) friends.majTenue(player.tHaut); // les potes tiendront EXACTEMENT aussi longtemps
    // Saut donné trop tôt pendant un conseil : descente freinée et plancher
    // d'air au ras de l'obstacle expliqué, jusqu'à l'avoir passé.
    if (conseil.plane && conseil.r !== null && player.jumpVy < 0) {
      const row = rows.rowAt(conseil.r);
      const o = row.type === "contresens" ? rows.contresensAt(conseil.r, row, tm) : { v: conseil.r };
      if (o && player.v < o.v + rows.demiLongueurRoute(row.kind) + rows.VELO_DEMI) {
        const H = rows.hauteurAFranchir(row.kind) + rows.solAt(o.v) + 0.1;
        player.jumpVy = Math.max(player.jumpVy, -2.2);
        if (player.jumpY < H) { player.jumpY = H; player.jumpVy = 0; }
      } else conseil.plane = false;
    }
    // Sous le toit d'une halle, on reste DESSOUS : impossible de le traverser.
    const plafond = rows.plafondA(player.v);
    if (player.jumpY > plafond) { player.jumpY = plafond; if (player.jumpVy > 0) player.jumpVy = 0; }
  }
  if (player.flip > 0) {
    player.flip = Math.min(Math.PI * 2, player.flip + dt * (Math.PI * 2 / 0.55));
    const last = ghosts[ghosts.length - 1];
    if (!last || last.t + 0.015 < now) ghosts.push({ u: player.u, v: player.v, h: player.jumpY, flip: player.flip, age: 0, t: now });
  }
  // Roue arrière (swipe vers le bas) : purement décoratif, au sol seulement.
  if (consumeWheelie() && player.jumpY <= 0 && player.roue <= 0) { player.roue = 0.001; sfx.saut(); }
  player.prevRoue = player.roue;
  if (player.roue > 0) { player.roue = player.roue + dt / 0.9; if (player.roue >= 1) player.roue = 0; }

  return marque;
}
// Turbo, vitesse, distance, sol sous les roues, jetpack, meute. Renvoie la
// vitesse du pas (turbo compris).
function avancer(dt, now, tm, phys, marque) {
  // --- Turbo lait ---
  if (game.turbo > 0) {
    game.turbo -= dt;
    // À la sortie, une demi-seconde de grâce : on ne retombe pas sur un obstacle.
    if (game.turbo <= 0) { game.turbo = 0; canvas.classList.remove("turbo"); reviveShieldUntil = Math.max(reviveShieldUntil, clock.now() + 0.5); }
  }

  // --- Avance ---
  speed += (targetSpeed(now) - speed) * Math.min(1, 3 * dt);
  const vitesse = speed * (game.turbo > 0 ? (window.CONFIG.laitVitesse || 1.2) : 1);
  if (now >= 0) {
    const dv = vitesse * dt;
    player.v += dv;
    game.metres += dv * window.CONFIG.metresParUnite * multiplicateur();
  }
  player.pedal += vitesse * dt * 3.2;
  // Retombée / roulage sur la rampe de la halle, ou atterrissage sur le toit
  // d'une voiture : le vélo colle au plancher trouvé sous lui.
  // ⚠️ Le toit se cherche avec la hauteur d'AVANT la chute de ce pas : en
  // retombant à ~10 u/s, les roues passeraient sous le toit en une seule image
  // et la voiture deviendrait un mur au lieu d'un plancher.
  const solApres = solSous(player.v, Math.max(player.jumpY, player.prevJumpY));
  // Collage à la DESCENTE : au sol, on suit le plancher qui descend au lieu de
  // décoller d'un cheveu à chaque image (sinon le vélo tremble et perd son
  // inclinaison une image sur deux).
  // Une vraie marche (bout d'un toit de voiture, > 0,35 u) fait toujours tomber.
  if (player.auSol && player.jumpVy <= 0 && player.jumpY > solApres && player.jumpY - solApres < 0.35) player.jumpY = solApres;
  if (player.jumpY <= solApres) {
    if (player.jumpVy < -0.5 && (game.surHalle === false || player.jumpVy < -3)) ambiance.atterrir(-player.jumpVy, surfaceSous(solApres));
    player.jumpY = solApres; player.jumpVy = 0; player.doubled = false; player.flip = 0; player.tHaut = 0;
  }
  player.auSol = player.jumpY <= solApres + 0.001;
  // Pas de bandeau à l'entrée d'une halle : l'enseigne peinte sur le toit
  // annonce le bâtiment.
  game.surHalle = rows.solAt(player.v) > 0.05;
  if (now >= 0) fantome.enregistrer(tm, player.u, player.v, player.jumpY);
  // Jetpack : ramassage, trajectoire (pour les potes) et pièces du vol.
  if (now >= 0 && jet.r !== null && !jet.pris && Math.abs(player.v - jet.r) < rows.PRISE_V + 0.2 && rows.dansLeCorps(rows.solAt(jet.r) + rows.PIECE_SOL, player.jumpY)) gagnerJetpack();
  // (La trajectoire s'enregistre du ramassage jusqu'à l'atterrissage qui suit le
  // vol, jamais au-delà : les sauts suivants se rejouent par les marques — un
  // véhicule qui roule n'est plus au même endroit quand la meute passe.)
  if (jet.enregistre) {
    const T = jet.trace;
    if (!T.length || player.v > T[T.length - 1][0] + 0.02) T.push([player.v, player.jumpY]);
    if (jet.reste <= 0 && player.auSol) jet.enregistre = false;
  }
  for (const c of jet.pieces) if (!c.pris && Math.abs(player.v - c.v) < rows.PRISE_V && rows.dansLeCorps(c.h, player.jumpY)) { c.pris = true; gagnerPiece(player.u, player.v); }
  friends.recordPlayer(player.v, marque, marque ? refObstacle(player.v, tm) : null);
  friends.update(dt, player, phys);

  return vitesse;
}
function collisionsEtPieces(now, tm) {
  // --- Collisions et pièces ---
  if (now >= 0) {
    if (game.turbo > 0) souffleTurbo(tm);
    for (const ev of rows.checkMember("j", player.prevV, player.v, player.jumpY, tm)) {
      if (ev.type === "piece") gagnerPiece(player.u, player.v, ev.double ? 2 : 1);
      else if (ev.type === "lait") gagnerLait(player.u, player.v);
      else if (ev.type === "rouge") gagnerRouge(player.u, player.v);
      else { toucherJoueur(ev); if (game.ended || revivePaused) break; }
    }
    for (const m of friends.members()) {
      for (const ev of rows.checkMember(m.id, m.prevV, m.v, m.jumpY, tm)) {
        if (ev.type === "piece") gagnerPiece(m.u, m.v, ev.double ? 2 : 1);
        else if (ev.type === "lait") gagnerLait(m.u, m.v);
        else if (ev.type === "rouge") gagnerRouge(m.u, m.v);
      }
    }
  }

}
// Vrai si la course vient de se terminer (ligne franchie ou morceau fini).
function arriveeOuFin(now) {
  // --- Ligne d'ARRIVÉE : 8 s avant la fin du morceau, on la pose là où le joueur
  // sera quand la musique s'arrêtera (vitesse prévue intégrée). La franchir
  // termine la course, comme la fin du morceau.
  if (now >= 0 && !game.sprint && game.arriveeR === null && tempsRestant() <= 8) {
    let d = 0;
    for (let t = 0; t < tempsRestant(); t += 0.05) d += targetSpeed(now + t) * 0.05;
    game.arriveeR = player.v + d;
  }
  if (game.arriveeR !== null && player.v >= game.arriveeR && !game.ended) { terminer(); return true; }
  // --- Fin du morceau = fin de la course ---
  if (now >= 0 && !game.ended && tempsRestant() <= 0) { terminer(); return true; }

  return false;
}

// Touches de debug (avec ?debug) : P = +1 pote, O = −1 pote, G = mourir,
// I = invincible, L = turbo lait, N = nuit tout de suite, F = fin du morceau.
let invincible = false;
let nuitDebut = null; // surcharge debug (CONFIG est gelé)
window.addEventListener("keydown", (e) => {
  if (!debugOverlay.isEnabled() || !gameStarted || game.ended) return;
  if (e.code === "KeyI") { invincible = !invincible; afficherBanner(invincible ? "INVINCIBLE" : "VULNÉRABLE", "debug", JAUNE, 1.2, "DEBUG"); }
  if (e.code === "KeyP") arriveePote(friends.join(player), false);
  if (e.code === "KeyO") { friends.lose(1); pousserPopup("−1 POTE", ROUGE); }
  if (e.code === "KeyG") mourir();
  if (e.code === "KeyL") gagnerLait(player.u, player.v);
  if (e.code === "KeyN") { nuitDebut = clock.now() - 30; }
  if (e.code === "KeyF") terminer();
  if (e.code === "KeyS") { saisonForcee = saisonForcee === null ? 0 : (saisonForcee + 1) % 4; afficherBanner(scene.SAISONS[saisonForcee].toUpperCase(), "debug", JAUNE, 1.2, "SAISON"); }
});

// --- Rendu ---------------------------------------------------------------------
const GEO_HALLE = { haut: rows.HALLE_HAUT, montee: 7, plat: 26, descente: 7, total: rows.HALLE_ROWS };
const GEO_BOSSE = { ...rows.GEO_BOSSE, sol: rows.solAt };
const SIGN_EVERY = 45;
// Un seul panneau à la fois : celui d'entrée de village (la ville du joueur)
// efface le panneau régulier voisin.
function panneauVilleProche(r) {
  if (!scene.villeDuJoueur()) return false;
  for (let d = -9; d <= 9; d++) if (scene.debutVillage(r + d)) return true;
  return false;
}
// Jamais de panneau sur une halle ni juste avant/après (il serait caché derrière).
function prochDeHalle(r, marge = 14) {
  for (let d = -marge; d <= marge; d += 2) if (rows.halleA(r + d) !== null) return true;
  return false;
}
function signAt(r) {
  const villages = window.CONFIG.villages || [];
  if (!villages.length || r % SIGN_EVERY !== 20) return null;
  if (panneauVilleProche(r) || prochDeHalle(r)) return null;
  return villages[Math.floor(r / SIGN_EVERY) % villages.length];
}
function panneauVilleA(r) { return !!scene.villeDuJoueur() && scene.debutVillage(r - 1) && !prochDeHalle(r); }
// Le mobilier s'efface autour des panneaux (bit 1) et sur les halles (bit 2).
const masqueCache = new Map(); // fonction pure de r (et de la ville) : vidée par preparerJoueur
scene.setMasqueDecor((r) => {
  let m = masqueCache.get(r);
  if (m !== undefined) return m;
  m = 0;
  for (let d = -3; d <= 3; d++) if (signAt(r + d) || panneauVilleA(r + d)) { m |= scene.SANS_LAMPE; break; }
  if (prochDeHalle(r, 4)) m |= scene.DANS_HALLE;
  // Le bowling est une salle fermée : aucun décor derrière.
  for (let k = -8; k <= 8; k += 2) { const dh = rows.halleA(r + k); if (dh !== null && rows.typeHalle(dh) === "bowling") { m |= scene.SANS_DECOR; break; } }
  // Le marché de plein air longe la halle du marché.
  for (let k = -6; k <= 6; k += 2) { const dh = rows.halleA(r + k); if (dh !== null && rows.typeHalle(dh) === "marche") { m |= scene.ETALS; break; } }
  // Pas de lampadaire planté dans une bosse.
  for (let k = -2; k <= 2; k++) if (rows.bosseA(r + k) !== null) { m |= scene.SANS_LAMPE; break; }
  if (masqueCache.size > 4000) masqueCache.clear();
  masqueCache.set(r, m);
  return m;
});
scene.setDessinVoiture((c, u, v) => props.drawVoiture(c, rows.KINDS.voiture, u, v, 1, 0));
scene.setZoneForcee((r) => (rows.enPlage(r) ? "plage" : rows.enMontagne(r) ? "montagne" : null));

// Pièce, brique de lait ou pièce rouge, flottant à la hauteur `h` au-dessus
// de la route (rangée r).
function drawPiece(r, h, now, kind) {
  const bob = Math.sin(now * 3 + r * 0.7) * 0.05;
  const spin = (now * Math.PI * 2) / (clock.beatPeriod * 2) + r * 0.9 + h;
  if (kind === "lait") {
    // Brique de lait : une VRAIE boîte qui tourne autour de son axe vertical
    // (scene.drawBoxR). ⚠️ Pas drawBox avec une largeur au cosinus : drawBox ne
    // peint que des boîtes alignées sur les axes, la brique s'écraserait au
    // lieu de tourner.
    // 20 % plus grande qu'une pièce ne le laisserait croire, et elle BRILLE :
    // c'est le bonus le plus fort du jeu, il doit se voir de loin.
    const k = 1.2, bas = h - 0.42 * k + bob;
    // Le projecteur vise le CENTRE de la brique, flottement compris.
    { const p = scene.project(0, r, bas + 0.44 * k); if (p.x < width * 0.82) projoLancer("lait", p.x, p.y, Math.max(34, scene.scale() * 0.75)); projoSuivre("lait", p.x, p.y); }
    halo(r, bas + 0.45 * k, now, "248,252,255", "120,190,255");
    scene.avecLift(rows.solAt(r), () => scene.drawShadow(ctx, 0, r, 0.22 * k, 0.22 * k, 0.18));
    scene.drawBoxR(ctx, 0, r, 0.42 * k, 0.42 * k, 0.74 * k, "#f8f8f4", bas, spin);
    scene.drawBoxR(ctx, 0, r, 0.44 * k, 0.44 * k, 0.2 * k, "#2f7fd6", bas + 0.2 * k, spin);
    scene.drawBoxR(ctx, 0, r, 0.16 * k, 0.16 * k, 0.14 * k, "#e8e8e2", bas + 0.74 * k, spin);   // le bec
    return;
  }
  // UNE SEULE taille de pièce, et la grosse dorée dans un rapport fixe
  // (PIECE_R × 1,45) : des tailles disparates se lisent comme du désordre.
  const p = scene.project(-0.35, r, h + bob);
  const R = scene.scale() * (kind === "grosse" ? PIECE_R * 1.45 : PIECE_R);
  ctx.save();
  ctx.translate(p.x, p.y);
  drawCoin(ctx, R, spin, kind === "grosse");
  ctx.restore();
}
const PIECE_R = 0.36;
// Halo d'un bonus : un disque doux qui pulse au rythme du morceau (un temps =
// une pulsation), et quatre éclats en croix qui tournent lentement autour.
function halo(r, h, now, coeur, bord) {
  const p = scene.project(-0.3, r, h), R = scene.scale() * 1.35;
  const pulse = 0.5 + 0.5 * Math.sin((now / clock.beatPeriod) * Math.PI * 2);
  ctx.save();
  const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, R);
  g.addColorStop(0, `rgba(${coeur},${0.75 + 0.2 * pulse})`);
  g.addColorStop(0.45, `rgba(${bord},${0.35 + 0.2 * pulse})`);
  g.addColorStop(1, `rgba(${bord},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(p.x - R, p.y - R, R * 2, R * 2);
  ctx.fillStyle = `rgba(${coeur},0.95)`;
  for (let i = 0; i < 4; i++) {
    const a = now * 0.9 + (i * Math.PI) / 2, d = R * (0.62 + 0.08 * pulse), e = R * (0.07 + 0.05 * ((i + Math.floor(now * 2)) % 2));
    const x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
    ctx.beginPath();
    ctx.moveTo(x, y - e * 2); ctx.lineTo(x + e * 0.5, y); ctx.lineTo(x, y + e * 2); ctx.lineTo(x - e * 0.5, y); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x - e * 2, y); ctx.lineTo(x, y + e * 0.5); ctx.lineTo(x + e * 2, y); ctx.lineTo(x, y - e * 0.5); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
// Le jetpack posé sur la route : il flotte, tourne, brille, et s'annonce.
// ⚠️ Plus gros et plus voyant depuis le 15 novembre 2026 (« j'ai pris le
// jetpack, j'avais même pas compris, je suis tombé dessus sans faire exprès ») :
// ×1,5, halo plus fort, et un anneau qui bat pour dire « attrape-moi ».
const JET_ECHELLE = 1.5;
function dessinerJetpackObjet(r, now) {
  const J = JET_ECHELLE;
  const bas = rows.solAt(r) + 0.25 + Math.sin(now * 3) * 0.08, spin = now * 2.2;
  const p = scene.project(0, r, bas + 0.8 * J);
  const R = scene.scale() * 2.1;
  {
    const k = (now * 1.4) % 1;
    ctx.save();
    ctx.strokeStyle = `rgba(255,214,90,${0.9 * (1 - k)})`;
    ctx.lineWidth = Math.max(2, scene.scale() * 0.12);
    ctx.beginPath(); ctx.arc(p.x, p.y, scene.scale() * (0.8 + 1.1 * k), 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  ctx.save();
  const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, R);
  g.addColorStop(0, `rgba(255,214,90,${0.55 + 0.15 * Math.sin(now * 6)})`); g.addColorStop(1, "rgba(255,214,90,0)");
  ctx.fillStyle = g; ctx.fillRect(p.x - R, p.y - R, R * 2, R * 2);
  ctx.restore();
  for (const dx of [-0.17 * J, 0.17 * J]) {
    scene.drawBoxR(ctx, Math.cos(spin) * dx, r + Math.sin(spin) * dx, 0.26 * J, 0.26 * J, 0.95 * J, "#cfd4dc", bas, spin);
    scene.drawBoxR(ctx, Math.cos(spin) * dx, r + Math.sin(spin) * dx, 0.24 * J, 0.24 * J, 0.12 * J, "#e13e26", bas + 0.95 * J, spin);
  }
  scene.drawBoxR(ctx, 0, r, 0.62 * J, 0.14 * J, 0.1 * J, "#e13e26", bas + 0.6 * J, spin);
  const t = scene.project(0, r, bas + 1.55 * J);
  hud.renderPastille(ctx, t.x, t.y, "JETPACK", 1, true);
}

// Avertisseur « ! » au bord droit (comme les missiles de Jetpack Joyride) :
// une traversée est armée mais sa rangée n'est pas encore à l'écran.
const alertesVues = new Map(); // rangée → instant (réel) où son panneau est apparu
let debugAlertes = null; // harnais : rangée → { alerte, vu } (panneau affiché / véhicule à l'écran)
let montagneFondu = 0, leveeCam = 0, plageFondu = 0;
const PLAGE_TRANSITION_S = 8;
function renderAlertes(now, vitesse) {
  if (!gameStarted || game.ended || now < 0 || game.turbo > 0) return; // en turbo, plus rien n'est un danger
  const devant = scene.unitesDevant();
  const r0 = Math.floor(player.v) + 1, r1 = Math.floor(player.v + vitesse * ARM_AHEAD_S) + 2;
  for (let r = r0; r <= r1; r++) {
    const row = rows.rowAt(r);
    if ((row.type !== "traverse" && row.type !== "contresens") || !row.armed) continue;
    // La poule jetée n'a pas d'alerte : on voit le fermier avant qu'il lance.
    if (rows.KINDS[row.kind].lanceur || rows.KINDS[row.kind].sansAlerte) continue;
    // Tracteur : tant que sa rangée n'est pas à l'écran. Voiture en face :
    // tant que la VOITURE n'y est pas (elle part de bien plus loin que sa rangée).
    const ou = row.type === "contresens" ? rows.contresensAt(r, row, now) : { v: r };
    // L'ARRIÈRE du véhicule compte : un tracteur lent entre dans l'écran par son cul.
    if (!ou || ou.v - (row.type === "contresens" ? rows.KINDS[row.kind].long / 2 : 0) <= player.v + devant + 0.2) continue;
    // Le panneau ne s'allume que `alerteAvanceS` avant que le véhicule n'entre
    // dans l'écran : plus tôt, l'attente paraît interminable.
    const avant = row.type === "contresens"
      ? (ou.v - rows.KINDS[row.kind].long / 2 - (player.v + devant + 0.2)) / Math.max(0.5, vitesse + row.vitesse)
      : (r - (player.v + devant + 0.2)) / Math.max(0.5, vitesse);
    if (avant > (window.CONFIG.alerteAvanceS || 3)) continue;
    const tRest = row.type === "contresens" ? (ou.v - player.v) / Math.max(0.5, vitesse + row.vitesse) : (r - player.v) / Math.max(0.5, vitesse);
    const urgence = Math.max(0, Math.min(1, 1 - (tRest - 1) / 2.5));
    const tReel = perfClock();
    if (!alertesVues.has(r)) { alertesVues.set(r, tReel); if (alertesVues.size > 40) alertesVues.delete(alertesVues.keys().next().value); }
    const age = tReel - alertesVues.get(r);
    // Grand et qui tremble 0,6 s, puis petit et calme jusqu'à l'arrivée.
    const reduit = Math.max(0, Math.min(1, (age - 0.6) / 0.25));
    // 20 % plus petit qu'avant (32 → 25,6 ; 17 → 13,6) : le panneau prévient
    // sans cacher la route.
    const taille = 25.6 * (1 - reduit) + 13.6 * reduit;
    const tremble = age < 0.6 ? Math.sin(age * 72) * 5 * (1 - age) : 0;
    // Posé à hauteur de la chaussée AU NIVEAU DE LA MER, jamais sur le sol sous
    // le joueur : ce sol monte et descend (rampe du marché, colline) et le
    // panneau suivait, comme un avion qui descend. Fixe à l'écran.
    const y = scene.project(0, player.v, 1.4).y + (age < 0.6 ? Math.cos(age * 61) * 2 : 0);
    // ⚠️ Posé sur sa largeur RÉELLE, 2 × taille, avec une marge franche :
    // compté sur une seule `taille`, son coin droit sortirait de l'écran.
    const x = width - 14 - taille * 2 + tremble;
    if (debugAlertes) { const e = debugAlertes.get(r) || { kind: row.kind, alerte: 0, vu: 0 }; e.alerte += 1; debugAlertes.set(r, e); }
    ctx.save();
    // Halo puis panneau plein, contour blanc : il doit sauter aux yeux.
    const halo = ctx.createRadialGradient(x + taille, y, 0, x + taille, y, taille * 2.4);
    const grave = row.kind === "tracteur" || row.kind === "contresens" || row.kind === "bus" || row.kind === "chasseneige";
    const teinte = grave ? "225,62,38" : "255,207,46";
    halo.addColorStop(0, `rgba(${teinte},${(0.5 * urgence + 0.2) * (1 - reduit * 0.75)})`);
    halo.addColorStop(1, `rgba(${teinte},0)`);
    ctx.fillStyle = halo;
    ctx.fillRect(x + taille - taille * 2.4, y - taille * 2.4, taille * 4.8, taille * 4.8);
    ctx.fillStyle = grave ? "#e13e26" : "#ffcf2e";
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 3.5 - reduit * 1.3;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(x + taille, y - taille * 1.15);
    ctx.lineTo(x + taille * 2, y + taille * 0.8);
    ctx.lineTo(x, y + taille * 0.8);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
    // « ! » DESSINÉ : une barre et un point, centrés sur l'axe du triangle et
    // posés dans son tiers bas — un glyphe de police ne se centre pas fiablement.
    ctx.fillStyle = grave ? "#ffffff" : "#0d0d10";
    const cx = x + taille, bw = taille * 0.22;
    ctx.beginPath();
    ctx.moveTo(cx - bw / 2, y - taille * 0.42); ctx.lineTo(cx + bw / 2, y - taille * 0.42);
    ctx.lineTo(cx + bw * 0.32, y + taille * 0.28); ctx.lineTo(cx - bw * 0.32, y + taille * 0.28);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(cx, y + taille * 0.52, bw * 0.55, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    break;
  }
}

// Saisons : quatre tranches égales du morceau, dans l'ordre du calendrier,
// automne → hiver → printemps → été. Fondu de 4 s d'une saison à l'autre.
let saisonForcee = null; // debug : touche S
function poserSaison(t) {
  if (saisonForcee !== null) { scene.setSaison(saisonForcee, saisonForcee, 0); return; }
  const duree = Math.max(20, (window.CONFIG.dureeMorceau || 170) / 4);
  const depart = 2; // toujours l'AUTOMNE au départ
  const k = Math.max(0, Math.floor(t / duree));
  const dans = t - k * duree;
  const a = (depart + k) % 4, b = (depart + k + 1) % 4;
  scene.setSaison(a, b, Math.max(0, (dans - (duree - 4)) / 4));
}
// Une image : le sol, puis tous les objets triés par profondeur (ordre du
// peintre), les effets de scène, les messages au-dessus du joueur, l'interface.
function render(alpha) {
  // ⚠️ On repart d'une matrice propre à chaque image. Sinon un seul `ctx.save()`
  // non rendu — une exception au milieu d'une rotation, par exemple — laisse
  // TOUT le jeu penché jusqu'au rechargement de la page.
  ctx.setTransform(dprCourant, 0, 0, dprCourant, 0, 0);
  ctx.globalAlpha = 1;
  const now = clock.now();
  const tm = tMonde();   // horloge du monde (ralentie pendant un conseil)
  const u = player.prevU + (player.u - player.prevU) * alpha;
  const v = player.prevV + (player.v - player.prevV) * alpha;
  const jy = player.prevJumpY + (player.jumpY - player.prevJumpY) * alpha;
  const pedal = player.prevPedal + (player.pedal - player.prevPedal) * alpha;
  const flip = player.prevFlip + (player.flip - player.prevFlip) * alpha;
  const tAnim = gameStarted ? Math.max(0, now) + 30 : perfClock();
  scene.setDecorTime(tAnim);
  // Caméra : le joueur recule vers la gauche de l'écran quand ça accélère.
  const [xDepart, xMax] = window.CONFIG.cameraJoueurX || [0.3, 0.25];
  const vMin = V_UNIT * window.CONFIG.vitesseBase, vMax = V_UNIT * window.CONFIG.vitesseMax;
  const cibleX = xDepart + (xMax - xDepart) * Math.max(0, Math.min(1, (speed - vMin) / Math.max(0.01, vMax - vMin)));
  cameraX = cameraX === null ? cibleX : cameraX + (cibleX - cameraX) * 0.04;
  scene.setJoueurX(cameraX);
  scene.setCamera(v);

  const shakeActive = shake.time > 0;
  if (shakeActive) {
    const k = shake.time / shake.duration;
    ctx.save();
    ctx.translate((Math.random() - 0.5) * shake.amp * k, (Math.random() - 0.5) * shake.amp * k);
  }

  peindreSol(now, v);

  const items = [];
  const { from, to } = scene.rowRange();
  objetsHallesEtCollines(items, from, to, v, tAnim);
  const vc = scene.getVCentre(), largeurRoute = scene.demiLargeurRoute() + 2;
  objetsDeLaRoute(items, from, to, now, tm, tAnim, vc, largeurRoute);
  objetsCyclistes(items, alpha, u, v, jy, pedal, flip, now, tm, tAnim, vc, largeurRoute);
  peindreObjets(items);
  const night = effetsDeScene(from, to, tm, tAnim);
  messagesSurJoueur(u, v, jy);
  if (shakeActive) ctx.restore();
  interfaceDeCourse(now, tAnim);

  renderApercu(pedal);
  debugOverlay.renderStats(ctx, {
    fps: perf.fps, frameMs: perf.frameMs, playerX: player.u,
    audioStatus: audio.getStatus(), clockSource: audioDrivesClock ? "audio" : "secours",
    conversion: screens.niveauConversionCourant(), classement: `graine ${game.graine}${game.scoreMax ? ` · max ${game.scoreMax}` : ""}${ghost ? ` · fantôme @${ghost.pseudo}` : ""} · potes ${friends.count()} · pièces ${game.points} · v ${player.v.toFixed(1)} · ${speed.toFixed(1)} r/s · reste ${gameStarted ? tempsRestant().toFixed(0) : "-"} s · nuit ${night.toFixed(2)}`,
  });
}

// Saison, sol, et phare du vélo la nuit.
function peindreSol(now, v) {
  poserSaison(gameStarted ? now : 0);
  scene.renderGround(ctx, null);   // pas de boue
  // Phare du vélo la nuit : un faisceau chaud sur la route, devant le joueur.
  const nuitF = scene.getNight();
  phareNuit(gameStarted ? nuitF : 0);
  if (gameStarted && nuitF > 0.25) {
    const a = scene.project(0, v + 1, 0), b = scene.project(0, v + 9, 0);
    const g = ctx.createRadialGradient(a.x, a.y, 4, a.x, a.y, Math.max(40, b.x - a.x));
    g.addColorStop(0, `rgba(255,236,170,${0.42 * nuitF})`);
    g.addColorStop(1, "rgba(255,236,170,0)");
    ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse((a.x + b.x) / 2, a.y, (b.x - a.x) / 2 + 20, scene.scale() * 1.1, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}
// Halles (rampe, plancher, charpente, train, bowling, étals) et collines de la montagne.
function objetsHallesEtCollines(items, from, to, v, tAnim) {
  // Les halles : la rampe, le plancher et la charpente, posés à la profondeur
  // du bord ARRIÈRE de la route pour que le joueur reste peint par-dessus.
  const hallesVues = new Set();
  for (let r = from; r <= to; r++) {
    const d = rows.halleA(r);
    if (d === null || hallesVues.has(d)) continue;
    hallesVues.add(d);
    // Deux couches : le fond avant le cycliste, le devant après (scene.drawHalle).
    const geo = { ...GEO_HALLE, ...rows.geoHalle(d), type: rows.typeHalle(d) };
    if (geo.type === "gare") { geo.trainDv = scene.decalageTrain(d, v); items.push({ decor: true, d: scene.depth(scene.ROAD_HALF + 3.0, d), draw: () => scene.drawHalle(ctx, d, geo, from, to, "train") }); }
    if (geo.type === "bowling") { geo.t = tAnim; items.push({ decor: true, d: scene.depth(scene.ROAD_HALF + 6.5, d), draw: () => scene.drawHalle(ctx, d, geo, from, to, "salle") }); }
    if (geo.type === "marche") items.push({ decor: true, d: scene.depth(scene.ROAD_HALF + 2.4, d), draw: () => scene.drawHalle(ctx, d, geo, from, to, "estrade") });
    items.push({ decor: true, d: scene.depth(scene.ROAD_HALF + 0.5, d), draw: () => scene.drawHalle(ctx, d, geo, from, to, "fond") });
    items.push({ decor: true, d: scene.depth(-scene.ROAD_HALF - 0.3, d), draw: () => scene.drawHalle(ctx, d, geo, from, to, "devant") });
  }
  // Collines de la montagne : le versant du fond (sous le décor qu'il porte),
  // la chaussée, puis la masse côté caméra — peinte AVANT ce qui roule sur la
  // route : au-dessus de l'œil de la caméra, le bord de la chaussée couperait
  // sinon les roues (on voit la colline par en dessous).
  const bossesVues = new Set();
  for (let r = from; r <= to; r++) {
    const d = rows.bosseA(r);
    if (d === null || bossesVues.has(d)) continue;
    bossesVues.add(d);
    items.push({ decor: true, d: scene.depth(17, d), draw: () => scene.drawBosse(ctx, d, GEO_BOSSE, from, to, "dos") });
    items.push({ decor: true, d: scene.depth(scene.ROAD_HALF + 0.05, d), draw: () => scene.drawBosse(ctx, d, GEO_BOSSE, from, to, "dessus") });
    items.push({ decor: true, d: scene.depth(scene.ROAD_HALF + 0.04, d), draw: () => scene.drawBosse(ctx, d, GEO_BOSSE, from, to, "flanc") });
  }
}
// Tout ce qui est sur la route ou à son bord : décor, panneaux, véhicules,
// obstacles, pièces, brique de lait, jetpack, ligne d'arrivée.
function objetsDeLaRoute(items, from, to, now, tm, tAnim, vc, largeurRoute) {
  // Ce qui vient en face CACHE la pièce sur laquelle il passe, le temps de
  // passer, comme une pièce derrière lui (sinon on la voit à travers le
  // véhicule). Elle reste à prendre ensuite — rien ne change pour le score (le
  // générateur, lui, n'en pose pas dans ce qu'un véhicule ou un piéton balaie à
  // l'écran : rows.js, genererBloc).
  const enFace = [];
  for (let r = Math.max(0, from); r <= to; r++) {
    const row = rows.rowAt(r);
    if (row.type !== "contresens" || rows.KINDS[row.kind].lanceur) continue;
    const o = rows.contresensAt(r, row, gameStarted ? tm : perfClock());
    if (o) enFace.push({ v: o.v, demi: rows.demiLongueurRoute(row.kind) + 0.15, h: o.K.h });
  }
  const cachee = (q, h) => enFace.length > 0 && enFace.some((o) => Math.abs(q - o.v) <= o.demi && h - rows.solAt(q) < o.h + 0.3);
  for (let r = from; r <= to; r++) {
    const row = r >= 0 ? rows.rowAt(r) : null;
    const clear = row && row.type === "traverse";
    const hb = rows.hauteurBosse(r);
    for (const it of scene.rowDecor(ctx, r, clear)) {
      it.decor = true;
      if (hb > 0.01) { const f = it.draw; it.draw = () => scene.avecLift(hb, f); }
      items.push(it);
    }
    const sg = rows.bosseA(r) === null ? signAt(r) : null;
    if (sg) items.push({ decor: true, d: scene.depth(scene.ROAD_HALF + 0.55, r), draw: () => scene.drawSign(ctx, r, sg) });
    // Entrée du biome village : le panneau porte la ville du joueur.
    if (panneauVilleA(r + 1)) items.push({ d: scene.depth(scene.ROAD_HALF + 0.55, r + 1), draw: () => scene.drawSign(ctx, r + 1, [scene.villeDuJoueur(), "chez toi"]) });
    if (!row) continue;
    // Ce qui vient en face : il roule SUR la route, vers le joueur.
    if (row.type === "contresens") {
      const t = gameStarted ? tm : perfClock();
      const K = rows.KINDS[row.kind];
      const inst = rows.contresensAt(r, row, t);
      if (K.lanceur) {
        // Le fermier qui jette la poule : sur le bas-côté du fond, face au joueur.
        const fu = scene.ROAD_HALF + 0.45, fv = r + K.lanceur;
        const lance = row.armed ? Math.max(0, t - row.t0) : null;
        items.push({ d: scene.depth(fu, fv), draw: () => surSol(fv, () => props.drawLanceurFace(ctx, fu, fv, tAnim, lance)) });
        if (inst) items.push({ d: scene.depth(0, inst.v), draw: () => surSol(inst.v, () => props.drawPouleJetee(ctx, 0, inst.v, t)) });
      } else if (inst) {
        const dessinA = (u, vv) => (row.kind === "tracteur" ? props.drawTracteurRoute(ctx, inst.K, u, vv, t)
          : row.kind === "bus" ? props.drawBus(ctx, inst.K, u, vv, t)
          : row.kind === "chasseneige" ? props.drawChasseNeige(ctx, inst.K, u, vv, t)
          : row.kind === "skieur" ? props.drawSkieur(ctx, inst.K, u, vv, t, r)
          : row.kind === "buggy" ? props.drawBuggy(ctx, inst.K, u, vv, t, r)
          : row.kind === "pieton" ? props.drawPieton(ctx, inst.K, u, vv, t, r, rows.enPlage(r))
          : row.kind === "mouette" ? props.drawStatic(ctx, "mouette", u, vv, t, r)
          : props.drawVoiture(ctx, inst.K, u, vv, -1, t));
        const ej = ejectes.get(r);
        if (ej) items.push({ d: scene.depth(0, ej.v), draw: () => dessinerEjecte(ej, inst.K, t, dessinA) });
        else items.push({ d: scene.depth(0, inst.v), draw: () => surSol(inst.v, () => dessinA(0, inst.v), true) });
        // Première mouette : le projecteur l'explique (une fois par joueur).
        if (row.kind === "mouette" && !ej) { const p = scene.project(0, inst.v, rows.solAt(inst.v) + (rows.basObstacle("mouette", r) + rows.hauteurObstacle("mouette", r)) / 2); if (p.x < width * 0.82) projoLancer("mouette", p.x, p.y, Math.max(34, scene.scale() * 0.85)); projoSuivre("mouette", p.x, p.y); }
        if (debugAlertes) { const px = scene.project(0, inst.v, 0).x; if (px > 0 && px < width) { const e = debugAlertes.get(r) || { kind: row.kind, alerte: 0, vu: 0 }; e.vu += 1; debugAlertes.set(r, e); } }
      }
    }
    // Les traversants se voient de loin (ils arrivent du fond) : tout l'intervalle.
    if (row.type === "traverse") {
      const t = gameStarted ? tm : perfClock();
      for (const inst of rows.crossersAt(r, row, t)) {
        items.push({ d: scene.depth(inst.u, r), draw: () => props.drawCrosser(ctx, inst.kind, inst.u, r, inst.dir, t, inst.alpha) });
      }
    }
    // Ce qui est sur la route : seulement à proximité de l'écran.
    if (Math.abs(r - vc) > largeurRoute) continue;
    row.coins.forEach((h, i) => { if (!rows.coinTaken(r, i) && !cachee(r, h)) items.push({ d: scene.depth(-0.3, r), draw: () => drawPiece(r, h, now, row.double ? "grosse" : "piece") }); });
    if (row.lait !== undefined && !rows.bonusTaken(r, "lait") && !cachee(r, row.lait)) items.push({ d: scene.depth(-0.3, r), draw: () => drawPiece(r, row.lait, now, "lait") });
    if (row.grosse !== undefined && !rows.bonusTaken(r, "grosse") && !cachee(r, row.grosse)) items.push({ d: scene.depth(-0.3, r), draw: () => drawPiece(r, row.grosse, now, "grosse") });
    if (r === jet.r && !jet.pris) items.push({ d: scene.depth(-0.3, r), draw: () => dessinerJetpackObjet(r, now) });
    if (row.type === "statique" && ejectes.has(r)) {
      // Tout ce qui est posé sur la route s'envole aussi, voiture garée comme bête.
      const ej = ejectes.get(r), K = rows.KINDS[row.kind];
      const voiture = row.kind === "voiture" || row.bouchon !== undefined;
      items.push({ d: scene.depth(0, r), draw: () => dessinerEjecte(ej, K, tm, (u, vv) => (voiture
        ? props.drawVoiture(ctx, K, u, vv, 1, tAnim, row.bouchon !== undefined ? props.COULEURS_BOUCHON[row.bouchon % 3] : null)
        : props.drawStatic(ctx, row.kind, u, vv, tAnim, r))) });
    } else if (row.type === "statique") {
      const tombe = tombes.get(r), ecrase = ecrases.get(r);
      items.push({ d: scene.depth(0, r), draw: () => surSol(r, () => (ecrase !== undefined
        ? aplati(r, tm - ecrase, () => props.drawStatic(ctx, row.kind, 0, r, tAnim))
        : tombe !== undefined
        ? props.drawStaticTombe(ctx, row.kind, 0, r, tAnim, Math.max(0, tm - tombe))
        : row.bouchon !== undefined
          ? (props.drawVoiture(ctx, rows.KINDS[row.kind], 0, r, 1, tAnim, props.COULEURS_BOUCHON[row.bouchon % 3]), props.drawFeuxDetresse(ctx, rows.KINDS[row.kind], 0, r, tAnim))
          : props.drawStatic(ctx, row.kind, 0, r, tAnim))) });
    }
  }
  if (game.arriveeR !== null && Math.abs(game.arriveeR - vc) < largeurRoute + 6) {
    const ra = game.arriveeR, RH = scene.ROAD_HALF;
    // Pas de texte plaqué en 2D sur la scène en volume : un damier au sol, et un
    // drapeau à damier sur chaque poteau, tourné vers la caméra pour se lire de
    // profil.
    const damier = (i, j) => ((i + j) % 2 ? "#0d0d10" : "#f4efe4");
    const drapeau = (u) => {
      scene.drawBox(ctx, u, ra - 0.12, 0.24, 0.24, 5.2, "#3a3a40");
      for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) scene.drawBox(ctx, u - 0.02, ra + 0.12 + i * 0.32, 0.06, 0.32, 0.32, damier(i, j), 3.9 + j * 0.32);
    };
    items.push({ decor: true, d: scene.depth(RH + 0.6, ra), draw: () => {
      const n = 8, du = (2 * RH) / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) scene.drawFlat(ctx, -RH + i * du, ra - 0.6 + j * 0.4, du, 0.4, damier(i, j));
      drapeau(RH + 0.3);
    } });
    items.push({ d: scene.depth(-RH - 0.6, ra), draw: () => drapeau(-RH - 0.6) });
  }
}
// La traînée du salto : UN trait blanc qui suit la TÊTE pendant qu'elle fait
// le tour (une boucle qui s'efface), au lieu de copies transparentes du
// cycliste — avec tout le peloton, les copies se mélangeaient aux potes.
function traineeSalto() {
  const R = scene.scale() * 0.95;
  const pts = ghosts.map((g) => { const c = scene.project(g.u, g.v, g.h + 0.9); return { x: c.x + R * Math.sin(g.flip), y: c.y - R * Math.cos(g.flip), a: 1 - g.age / 0.35 }; });
  ctx.save(); ctx.lineCap = "round";
  for (let i = 1; i < pts.length; i++) {
    const a = Math.max(0, Math.min(pts[i - 1].a, pts[i].a));
    ctx.strokeStyle = `rgba(255,255,255,${0.7 * a})`; ctx.lineWidth = Math.max(1, scene.scale() * 0.22 * a);
    ctx.beginPath(); ctx.moveTo(pts[i - 1].x, pts[i - 1].y); ctx.lineTo(pts[i].x, pts[i].y); ctx.stroke();
  }
  ctx.restore();
}
// La meute, les pièces du jetpack, le fantôme, la traînée du salto et le joueur.
function objetsCyclistes(items, alpha, u, v, jy, pedal, flip, now, tm, tAnim, vc, largeurRoute) {
  if (gameStarted) for (const dr of friends.drawables(ctx, pedal, penteSol)) items.push({ d: scene.depth(dr.u, dr.v), draw: dr.draw });
  for (const c of jet.pieces) if (!c.pris && Math.abs(c.v - vc) < largeurRoute) items.push({ d: scene.depth(-0.3, c.v), draw: () => drawPiece(c.v, c.h, now, "piece") });
  // Le fantôme du meilleur de la ligue : transparent, sans ombre, étiqueté.
  // Décalé vers le fond de la route (u + 0,7) : sur une seule voie, il serait
  // pile derrière le joueur.
  const gp = gameStarted && ghost && ghost.graine === game.graine ? fantome.positionA(ghost.trace, tm) : null;
  if (gp) items.push({ d: scene.depth(gp.u + 0.7, gp.v), draw: () => {
    drawRider(ctx, gp.u + 0.7, gp.v, gp.h, ghost.palette, pedal, 0.38 * gp.alpha, 0, false);
    const g = scene.project(gp.u + 0.7, gp.v, gp.h + RIDER_HEIGHT + 0.15);
    hud.renderPastille(ctx, g.x, g.y, `@${ghost.pseudo} · fantôme`, 0.8 * gp.alpha);
  } });
  if (ghosts.length > 1) items.push({ d: scene.depth(player.u + 0.01, player.v), draw: traineeSalto });
  items.push({ d: scene.depth(u, v), draw: () => {
    // Pas d'ombre sur la route quand on roule sur une halle ou un toit de voiture.
    drawRider(ctx, u, v, jy, paletteJoueur, pedal, 1, flip, solSous(v, jy) < 0.05, player.prevRoue + (player.roue - player.prevRoue) * alpha,
      player.jumpY <= rows.solAt(player.v) + 0.02 ? penteSol(v) : 0);
    if (jet.reste > 0) {
      drawJetpack(ctx, u, v, jy, jet.flamme, tAnim);
      // Jauge du jetpack au-dessus de la tête : elle se vide en 10 s.
      const g = scene.project(u, v, jy + RIDER_HEIGHT + 0.95), L = scene.scale() * 1.5, f = jet.reste / (window.CONFIG.jetpackDureeS || 10);
      ctx.save();
      ctx.fillStyle = "rgba(13,13,16,0.55)"; ctx.fillRect(g.x - L / 2 - 2, g.y - 5, L + 4, 10);
      ctx.fillStyle = f > 0.3 ? "#ffcf2e" : "#e13e26"; ctx.fillRect(g.x - L / 2, g.y - 3, L * f, 6);
      ctx.restore();
    }
    // Chevron « c'est toi » au-dessus de la tête : dans la meute, le joueur
    // se perdait parmi ses potes (même maillot possible).
    if (gameStarted && !game.ended) {
      const g = scene.project(u, v, jy + RIDER_HEIGHT + 0.45 + Math.sin(tAnim * 5) * 0.05);
      const t = scene.scale() * 0.2;
      ctx.save();
      ctx.fillStyle = "#ffffff"; ctx.strokeStyle = "rgba(0,0,0,0.5)"; ctx.lineWidth = 2; ctx.lineJoin = "round";
      ctx.beginPath(); ctx.moveTo(g.x - t, g.y - t * 0.8); ctx.lineTo(g.x + t, g.y - t * 0.8); ctx.lineTo(g.x, g.y + t * 0.5); ctx.closePath();
      ctx.stroke(); ctx.fill();
      ctx.restore();
    }
  } });
}
// LE FOND S'EFFACE DERRIÈRE LE JEU (15 novembre 2026 : « il y a beaucoup trop
// d'éléments au même plan visuellement, il n'y a pas de contraste, on comprend
// même pas »). Maisons, arbres, montagnes et ciel étaient peints avec la même
// netteté que les obstacles. Une PERSPECTIVE ATMOSPHÉRIQUE les recule : une
// fois tout le décor du fond peint, un voile de brume passe dessus — clair le
// jour, bleu nuit la nuit — et seulement ENSUITE viennent la route, ce qui y
// roule et le joueur, eux à pleine netteté. Un seul aplat par image.
// ⚠️ Le seuil laisse passer le fond des halles (rampe, plancher : on roule
// dessus) — il est à ROAD_HALF + 0,5, en deçà de la limite.
const VOILE_U = scene.ROAD_HALF + 1.0;
const VOILE_JOUR = [238, 234, 226], VOILE_NUIT = [18, 22, 44];
function voilerLeFond() {
  const n = scene.getNight();
  const c = VOILE_JOUR.map((x, i) => Math.round(x + (VOILE_NUIT[i] - x) * n));
  // Sur la PLAGE le voile s'AMINCIT : épais, il délavait tout le fond en un
  // rose laiteux où les voitures claires et les baigneurs se perdaient
  // (« c'est trop clair, bizarre derrière […] je ne vois pas les gens
  // arriver »). Le fond garde ses couleurs de couchant, plus sombres que ce
  // qui roule au premier plan.
  const a = 0.42 - 0.1 * n - 0.14 * plageFondu * (1 - n);
  const y = scene.project(VOILE_U, scene.getVCentre(), 0).y;
  // Un aplat simple (un dégradé plein écran coûtait ~0,3 ms à CPU ×4).
  ctx.save();
  ctx.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  ctx.fillRect(0, 0, width, y);
  ctx.restore();
}
function peindreObjets(items) {
  items.sort((a, b) => b.d - a.d);
  const dVoile = scene.depth(VOILE_U, scene.getVCentre());
  let voile = !gameStarted; // le menu garde son décor tel quel
  for (const it of items) {
    if (!voile && it.d < dVoile) { voile = true; voilerLeFond(); }
    // Un objet qui plante ne doit emporter ni l'image ni l'état du canvas.
    // Tout ce qui n'est pas décor reste ÉCLAIRÉ la nuit : un obstacle invisible
    // dans le noir tue sans prévenir.
    try { if (it.decor) it.draw(); else scene.eclaire(it.draw); } catch (e) { if (!rendusRates.has(String(e))) { rendusRates.add(String(e)); console.error("rendu d'objet :", e); } ctx.setTransform(dprCourant, 0, 0, dprCourant, 0, 0); ctx.globalAlpha = 1; }
  }
  if (!voile) voilerLeFond();
}
// Étincelles, halos des lampadaires, brume, météo, panneaux d'alerte, turbo.
// Renvoie le niveau de nuit (affiché par le debug).
function effetsDeScene(from, to, tm, tAnim) {
  dessinerExplosions();
  for (const sp of sparkles) {
    const g = scene.project(sp.u, sp.v, sp.h);
    ctx.globalAlpha = Math.max(0, 1 - sp.age / 0.6);
    ctx.fillStyle = sp.couleur || (sp.age < 0.2 ? "#fff6c0" : "#ffcf2e");
    const r = 2 + (1 - sp.age / 0.6) * 2;
    ctx.fillRect(g.x - r / 2, g.y - r / 2, r, r);
  }
  ctx.globalAlpha = 1;

  // Nuit : halos des lampadaires, par-dessus la scène.
  const night = scene.getNight();
  if (night > 0.2) {
    const a = Math.min(1, (night - 0.2) / 0.5);
    for (const l of scene.lampsIn(from, to)) {
      const p = scene.project(l.u, l.v, l.h);
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, scene.scale() * 2.6);
      g.addColorStop(0, `rgba(255,236,170,${0.55 * a * l.eclat})`);
      g.addColorStop(1, "rgba(255,236,170,0)");
      ctx.fillStyle = g;
      ctx.fillRect(p.x - scene.scale() * 2.6, p.y - scene.scale() * 2.6, scene.scale() * 5.2, scene.scale() * 5.2);
    }
  }
  scene.renderHaze(ctx);
  scene.renderMeteo(ctx, tAnim);
  renderAlertes(tm, speed);
  hud.renderTurbo(ctx, width, height, tAnim, Math.min(1, game.turbo * 2));
  return night;
}
// Flash de choc, pastilles et popups au-dessus du joueur.
function messagesSurJoueur(u, v, jy) {
  bulleTurbo(u, v, jy);
  if (damageFlash > 0) {
    ctx.fillStyle = `rgba(225, 62, 38, ${0.35 * damageFlash})`;
    ctx.fillRect(0, 0, width, height);
  }
  if (pastilles.length) {
    const g = scene.project(u, v, jy + RIDER_HEIGHT + 0.5);
    pastilles.forEach((pa, i) => {
      const a = Math.min(1, pa.age * 6, (pa.duree - pa.age) * 3);
      hud.renderPastille(ctx, g.x, g.y - 30 - (pastilles.length - 1 - i) * 26 - Math.min(1, pa.age * 5) * 8, pa.texte, a, true);
    });
  }
  if (popups.length) {
    const g = scene.project(u, v, jy + RIDER_HEIGHT + 0.3);
    const base = g.y;
    // Des pastilles à plat (21 novembre 2026 : plus aucune ombre ni contour
    // sous un texte), de la couleur du message.
    for (const pop of popups) {
      const t = pop.age / 1.1;
      hud.renderPastille(ctx, g.x, base - t * 46 - pop.decalage, pop.texte, t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3, pop.couleur);
    }
  }
}
// LE TURBO SE VOIT (15 novembre 2026 : « on comprend pas très bien le mode
// Turbo, il faudra une animation qui permette de comprendre qu'il est
// activé »). Le lait bu enveloppe le cycliste d'une BULLE blanche qui
// pulse — l'image de l'invincibilité dans tous les runners — et un anneau
// autour d'elle se vide en 5 s : on voit qu'on est protégé, et combien de
// temps il reste. Rien d'écrit.
function bulleTurbo(u, v, jy) {
  if (!(game.turbo > 0) || game.ended) return;
  const duree = window.CONFIG.laitDureeS || 5, reste = Math.max(0, Math.min(1, game.turbo / duree));
  const K = scene.scale(), c = scene.project(u, v, jy + RIDER_HEIGHT * 0.5);
  const t = game.turbo; // le temps du jeu, pas l'horloge murale : même rendu au pas à pas
  const pulse = MOUVEMENT_REDUIT ? 0 : Math.sin(t * 10) * 0.04;
  const R = K * (1.15 + pulse);
  // Elle clignote dans la dernière seconde : le turbo va finir.
  const fin = game.turbo < 1 && !MOUVEMENT_REDUIT ? 0.55 + 0.45 * Math.abs(Math.sin(t * 12)) : 1;
  ctx.save();
  ctx.globalAlpha = fin;
  const g = ctx.createRadialGradient(c.x, c.y, R * 0.55, c.x, c.y, R);
  g.addColorStop(0, "rgba(255,255,255,0)");
  g.addColorStop(0.75, "rgba(255,255,255,0.18)");
  g.addColorStop(1, "rgba(255,255,255,0.5)");
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(c.x, c.y, R, 0, Math.PI * 2); ctx.fill();
  // Plus d'anneau du temps autour (21 novembre 2026, « j'aime pas trop ») :
  // la bulle clignote dans la dernière seconde, ça suffit.
  ctx.restore();
}
// HUD, décompte, tuto, doigt qui tape, projecteur, bandeau, écran « terminé ».
function interfaceDeCourse(now, tAnim) {
  if (gameStarted && !game.ended && !projo.type && conseil.alpha > 0.01) {
    const cible = cibleConseil(tMonde());
    if (cible) hud.renderCible(ctx, width, height, cible, conseil.alpha, tAnim);
  }
  if (gameStarted && hudAlpha > 0.001) {
    ctx.save();
    ctx.globalAlpha = hudAlpha;
    const plein = friends.count() >= friends.max();
    const gaugeT = plein ? 1 : Math.max(0, Math.min(1, (game.points - palierPrecedent()) / Math.max(1, prochainPalier() - palierPrecedent())));
    hud.renderHud(ctx, width, height, {
      metres: game.metres, potes: friends.count(), potesMax: friends.max(), gaugeT,
      mult: multRegle(friends.count(), game.turbo > 0), restant: plein ? 0 : Math.max(0, prochainPalier() - game.points), plein,
      restantS: game.ended ? 0 : tempsRestant(), turbo: game.turbo > 0, safeTop, nuit: scene.getNight(), plage: plageFondu,
      avance: game.sprint ? Math.max(0, clock.now()) / (window.CONFIG.sprintDureeS || 60) : 1 - (game.ended ? 0 : tempsRestant()) / Math.max(1, window.CONFIG.dureeMorceau - departMorceau),
    });
    ctx.restore();
  }
  if (gameStarted && !game.ended) {
    if (now < COUNT_IN_GO_LINGER_S) hud.renderCountIn(ctx, width, height, now, clock.beatPeriod, COUNT_IN_BEATS, COUNT_IN_GO_LINGER_S);
    hud.renderTuto(ctx, width, height, conseilVue());
  }
  // Le doigt qui tape : 3 premières parties, jusqu'au premier saut.
  // Après le GO seulement, et jamais par-dessus une consigne ou un projecteur :
  // une seule indication à la fois.
  if (gameStarted && !game.ended && game.tapHint && now > COUNT_IN_GO_LINGER_S && !conseilVue() && !projo.type) hud.renderTapHint(ctx, width, height, tAnim, Math.min(1, (now - COUNT_IN_GO_LINGER_S) * 2));
  // Jetpack pris : une main qui RESTE appuyée montre le geste, jusqu'à ce que
  // le joueur appuie (ou 4 s). Le texte de la pastille ne suffisait pas.
  if (gameStarted && !game.ended && jet.reste > 0 && !jet.appuiVu) {
    const ecoule = (window.CONFIG.jetpackDureeS || 10) - jet.reste;
    if (ecoule < 4) hud.renderHoldHint(ctx, width, height, tAnim, Math.min(1, ecoule * 4, (4 - ecoule) * 2));
  }
  if (projo.type) hud.renderProjecteur(ctx, width, height, projo, PROJECTEURS[projo.type][projo.page], tAnim, PROJECTEURS[projo.type].length);
  if (gameStarted && hudAlpha > 0.001 && banner) {
    ctx.save();
    ctx.globalAlpha = hudAlpha;
    hud.renderBanner(ctx, width, height, banner, safeTop, null);
    ctx.restore();
  }
  if (game.finAge >= 0) hud.renderFin(ctx, width, height, game.finAge, game.sprint ? "Fin du sprint" : "Tu es allé au bout du morceau");

}

// --- Aperçu du cycliste (étape « Mon cycliste ») ------------------------------------
// Dessiné avec le VRAI moteur sur un petit canvas : on emprunte la projection
// avec un viewport élargi (K ≈ 50 px/unité) puis on la rend au jeu.
const skinCanvas = document.getElementById("skin-canvas");
const skinCtx = skinCanvas ? skinCanvas.getContext("2d") : null;
let apercuPedal = 0;
function renderApercu(pedal) {
  renderSplash();
  // Aussi APRÈS une course : le bouton « Menu » de l'écran de fin ramène ici.
  if (!skinCtx || !document.getElementById("overlay").classList.contains("visible") || !document.getElementById("onboarding").classList.contains("active") || screens.stepCourante() !== 3) return;
  apercuPedal += 0.12;
  dessinerCycliste(skinCanvas, skinCtx, 240, 140, apercuPedal, false);
}
// Un cycliste qui pédale, centré dans un petit canvas : l'aperçu du menu, et
// l'écran de chargement, où la route défile sous lui.
function dessinerCycliste(cv, c2, cw, ch, ped, route) {
  // Le chapeau CHOISI, jamais la couronne du premier de la ligue : elle
  // remplaçait le chapeau dans l'aperçu, et les puces « casquette / bob /
  // paille » semblaient ne rien faire (21 novembre 2026). Elle reste en course.
  const P = paletteDepuisSkin(screens.getSkin());
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (cv.width !== cw * dpr) { cv.width = cw * dpr; cv.height = ch * dpr; }
  c2.setTransform(dpr, 0, 0, dpr, 0, 0);
  c2.clearRect(0, 0, cw, ch);
  const VW = 700;
  scene.setViewport(VW, VW);
  scene.setJoueurX(0.36);
  scene.setCamera(0);
  const a = scene.project(0, 0, 0);
  c2.save();
  c2.translate(cw / 2 - a.x, ch * 0.88 - a.y);
  if (route) {
    scene.drawFlat(c2, -0.8, -3.4, 1.6, 6.8, "#3a3633");
    const pas = 1.7, decal = (ped * 0.22) % pas;
    for (let k = -3; k <= 3; k++) scene.drawFlat(c2, -0.05, k * pas - decal, 0.1, 0.8, "#f2ead8");
  } else scene.drawFlat(c2, -0.7, -1.4, 1.4, 2.8, "#565250");
  drawRider(c2, 0, 0, 0, P, ped, 1, 0);
  c2.restore();
  scene.setViewport(width, height);
}
// Le peloton de la carte « Joue avec tes potes » : le joueur devant (à
// droite), ses potes qui arrivent derrière lui un par un, « +10 % » qui jaillit
// au-dessus de chacun. Dessinés par le VRAI moteur : un dessin du jeu explique
// mieux que des étiquettes de couleur.
function dessinerPeloton(cv, t, arrivees) {
  const c2 = cv.getContext("2d");
  const cw = cv.clientWidth || 260, ch = cv.clientHeight || 124;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (cv.width !== Math.round(cw * dpr)) { cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); }
  c2.setTransform(dpr, 0, 0, dpr, 0, 0);
  c2.clearRect(0, 0, cw, ch);
  const VW = 470, ECART = 1.15;
  scene.setViewport(VW, VW);
  scene.setJoueurX(0.5);
  scene.setCamera(0);
  const ped = t * 9;
  const a = scene.project(0, 0, 0);
  c2.save();
  c2.translate(cw - 34 - a.x, ch * 0.9 - a.y);
  scene.drawFlat(c2, -0.8, -7.4, 1.6, 8.6, "#3a3633");
  const decal = (t * 1.6) % 1.7;
  for (let k = -5; k <= 1; k++) scene.drawFlat(c2, -0.05, k * 1.7 - decal, 0.1, 0.8, "#f2ead8");
  const P = paletteDepuisSkin(screens.getSkin());
  // Du dernier arrivé (le plus à gauche) au joueur, pour que chacun passe devant le précédent.
  for (let i = arrivees.length - 1; i >= 0; i--) {
    const age = t - arrivees[i], v = -(i + 1) * ECART - Math.max(0, 0.5 - age) * 3;
    drawRider(c2, 0, v, 0, PALETTES.potes[i % PALETTES.potes.length], ped + i * 0.7, Math.min(1, age * 4), 0);
  }
  drawRider(c2, 0, 0, 0, P, ped, 1, 0);
  // « +10 % » au-dessus de chaque pote, qui glisse AVEC lui, monte et s'efface —
  // et laisse la place dès que le suivant arrive (un seul à la fois : deux
  // étiquettes voisines se chevauchaient, les cyclistes ne sont qu'à ~37 px).
  for (let i = 0; i < arrivees.length; i++) {
    const age = t - arrivees[i];
    const suivant = i + 1 < arrivees.length ? t - arrivees[i + 1] : -1;
    if (age > 1.4 || suivant > 0.15) continue;
    const p = scene.project(0, -(i + 1) * ECART - Math.max(0, 0.5 - age) * 3, 2.05 + age * 0.45);
    c2.globalAlpha = Math.min(1, age * 4) * Math.max(0, 1 - Math.max(0, age - 0.8) / 0.6) * (suivant > 0 ? 1 - suivant / 0.15 : 1);
    c2.font = `900 ${Math.round(15 + 4 * Math.max(0, 0.25 - age) / 0.25)}px "Source Serif 2", Georgia, serif`;
    c2.textAlign = "center"; c2.textBaseline = "bottom";
    c2.fillStyle = "#e13e26"; c2.fillText("+10 %", p.x, p.y);
    c2.globalAlpha = 1;
  }
  c2.restore();
  scene.setViewport(width, height);
}
const splashVelo = document.getElementById("splash-velo");
const splashCtx = splashVelo ? splashVelo.getContext("2d") : null;
let splashPedal = 0;
function renderSplash() {
  if (!splashCtx || document.getElementById("splash").classList.contains("fini")) return;
  splashPedal += 0.16;
  dessinerCycliste(splashVelo, splashCtx, 200, 110, splashPedal, true);
}

if ("serviceWorker" in navigator && location.hostname !== "localhost") {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
}

// --- Préchauffage (pendant la barre de chargement) --------------------------------
// Construit 400 rangées, dessine chaque prop et chaque cycliste une fois hors
// écran : le premier vrai frame de course ne paie ni le hachage ni la
// compilation des chemins de rendu.
function prechauffer() {
  const off = document.createElement("canvas");
  off.width = 64; off.height = 64;
  const c = off.getContext("2d");
  let i = 0;
  const etapes = [
    () => { for (let r = 0; r < 400; r++) rows.rowAt(r); },
    () => { for (const k of Object.keys(rows.KINDS)) if (!rows.KINDS[k].traverse && !rows.KINDS[k].contresens) props.drawStatic(c, k, 0, 5, 0); },
    () => { props.drawCrosser(c, "tracteur", 0, 5, 1, 0); props.drawLanceurFace(c, 2, 5, 0, null); props.drawPouleJetee(c, 0, 5, 0); },
    () => { drawRider(c, 0, 0, 0, PALETTES.pmc, 0, 1, 0); drawRider(c, 0, 0, 0, PALETTES.soberland, 0, 1, 1); for (const P of PALETTES.potes) drawRider(c, 0, 0, 0, P, 0); },
    () => { c.translate(32, 32); drawCoin(c, 10, 0.3); drawCoin(c, 10, 0.3, true); c.setTransform(1, 0, 0, 1, 0, 0); scene.drawSign(c, 20, ["CYSOING", "59"]); },
    () => { for (let r = 0; r < 60; r++) scene.rowDecor(c, r, false).forEach((it) => it.draw()); },
  ];
  const suite = () => {
    try { etapes[i](); } catch (e) { /* le préchauffage ne doit jamais bloquer */ }
    i += 1;
    screens.setPrechauffage(i / etapes.length);
    if (i < etapes.length) setTimeout(suite, 60);
  };
  setTimeout(suite, 200);
}

// --- Boucle ------------------------------------------------------------------------
const perf = { fps: 0, frameMs: 0, acc: 0, n: 0 };
let lastTime = perfClock();
let accumulator = 0;

if (document.fonts && document.fonts.load) {
  Promise.all([
    document.fonts.load('900 40px "Source Serif 2"'),
  ]).catch(() => {});
}

// --- Le son du monde (ambiance.js) ---------------------------------------------
// Ce que le vélo a sous les roues : un toit de voiture, les planches des
// halles, la piste du bowling, la neige, le sable, le goudron.
function surfaceSous(sol = player.jumpY) {
  const ici = rows.solAt(player.v);
  if (sol > ici + 0.3) return "toit";
  const d = rows.halleA(Math.round(player.v));
  if (d !== null && ici > 0.05) return rows.typeHalle(d) === "bowling" ? "piste" : "bois";
  const b = rows.biomeDe(Math.round(player.v));
  return b === "neige" ? "neige" : b === "plage" ? "sable" : "route";
}
let tAir = 0;
function etatSon(dt) {
  tAir = player.auSol ? 0 : tAir + dt;
  const r = Math.round(player.v), d = rows.halleA(r);
  const enCourse = gameStarted && !game.ended && !isPaused() && clock.now() >= 0;
  return {
    etat: enCourse ? "course" : game.ended && game.finAge >= 0 && !isPaused() ? "fin" : "arret",
    finAge: game.finAge,
    vitesse: speed * (game.turbo > 0 ? (window.CONFIG.laitVitesse || 1.2) : 1) * (game.ended ? 0.6 : 1),
    vitesseMax: V_UNIT * (window.CONFIG.vitesseFinale || window.CONFIG.vitesseMax),
    auSol: player.auSol, tAir, surface: enCourse && player.auSol ? surfaceSous() : "route",
    turbo: game.turbo > 0, jetpack: jet.reste > 0, poussee: jet.flamme,
    nuit: scene.getNight(), biome: rows.biomeDe(r), zone: scene.zoneAt(r), halle: d === null ? null : rows.typeHalle(d),
    v: player.v, tm: tMonde(), tDecor: Math.max(0, clock.now()) + 30,
    ecranX: (v) => scene.project(0, v, 0).x / Math.max(1, width),
    ejectes,
  };
}

function frame(nowMs) {
  try { frameInterne(nowMs); } finally { requestAnimationFrame(frame); }
}
// Mode VIDÉO (harnais ?debug, outils/video.mjs) : horloge et simulation
// avancent à la main, image par image — une course filmée nette à 30 i/s
// quel que soit le temps que prend chaque capture.
let modeVideo = null;
// Harnais (?debug) : `__pote.videoAuDepart(rappel)` demandé avant JOUER fait
// jouer la course pas à pas dès sa toute première image, sur un départ
// toujours identique (même instant, même position dans le morceau ; `rappel`
// fige le hasard). Deux rendus de la même course sont alors identiques au
// pixel près (outils/rendu-identique.mjs).
let videoAuDepart = null;
function entrerVideoAuDepart() {
  const go = Math.ceil(LEAD_IN / clock.beatPeriod) * clock.beatPeriod;
  departMorceau = go;
  modeVideo = { t: 0 };
  audioDrivesClock = false;
  clock.setTimeSource(() => modeVideo.t);
  clock.jumpBy(-go);
  const rappel = videoAuDepart;
  videoAuDepart = null;
  if (typeof rappel === "function") rappel();
}
function frameInterne(nowMs) {
  if (modeVideo) { lastTime = nowMs / 1000; return; }
  const t0 = performance.now();
  const now = nowMs / 1000;
  const frameTime = Math.min(now - lastTime, MAX_FRAME_TIME);
  lastTime = now;
  accumulator += frameTime;
  while (accumulator >= STEP && !modeVideo) { step(STEP); accumulator -= STEP; }
  if (modeVideo) return; // la course vient de passer en pas à pas (harnais)
  render(accumulator / STEP);
  ambiance.pas(frameTime, etatSon(frameTime));
  screens.syncLoadingUi();
  const ms = performance.now() - t0;
  perf.acc += frameTime; perf.n += 1; perf.frameMs = ms;
  if (perf.acc >= 0.5) { perf.fps = Math.round(perf.n / perf.acc); perf.acc = 0; perf.n = 0; }
}

screens.init({
  tempsCourse: () => (gameStarted ? Math.max(0, clock.now()) : 0),
  dessinerPeloton,
  game,
  requestGameStart,
  isGameStartRequested,
  restartGame,
  openPause: () => { manualPaused = true; applyPauseState(); },
  closePause: () => { manualPaused = false; applyPauseState(); },
  isManuallyPaused: () => manualPaused,
});
screens.showOverlayOnLoad();
prechauffer();
if (debugOverlay.isEnabled()) {
  window.__pote = {
    player, game, rows, friends, clock, fantome, scoreParfait,
    // Harnais headless : poser un fantôme sans réseau (pts = [[u, v, h], …] à 10 Hz).
    injecterFantome: (pts, pseudo = "test") => { ghost = { graine: game.graine, pseudo, metres: 0, palette: PALETTES.potes[0], trace: { hz: fantome.HZ, pts } }; },
    estDemarre: () => gameStarted,
    projo: () => projo.type,
    tMonde: () => tMonde(),
    vitesse: () => speed,
    suivreAlertes: () => { debugAlertes = new Map(); },
    alertes: () => [...(debugAlertes || new Map())].map(([r, e]) => ({ r, ...e })),
    fps: () => perf.fps,
    frameMs: () => perf.frameMs,
    tombes: () => tombes.size,
    explosions: () => nbExplosions,
    setInvincible: (oui) => { invincible = !!oui; },
    bouclier: () => Math.max(0, reviveShieldUntil - clock.now()),
    lait: () => gagnerLait(player.u, player.v),
    eclats: () => eclats.length,
    conseil: () => ({ ...conseil, ralenti }),
    chocs: () => chocs.slice(),
    // Un choc de ce type, là où est le joueur (hors du conseil et de tout bouclier).
    choc: (kind) => toucherJoueur({ kind, r: player.v + 0.5 }),
    forcerJetpack: () => { jetpackForce = true; poserJetpack(); return jet.r; },
    jetPieces: () => jet.pieces.filter((c) => !c.pris).map((c) => ({ v: c.v, h: c.h })),
    conversion: () => screens.niveauConversionCourant(),
    videoAuDepart: (rappel) => { videoAuDepart = rappel || true; },
    videoDemarrer: () => { modeVideo = { t: clock.now() }; audioDrivesClock = false; clock.setTimeSource(() => modeVideo.t, true); },
    videoAvance: (jusque) => { while (clock.now() < jusque && !game.ended) { if (window.__pilote) window.__pilote(); modeVideo.t += STEP; step(STEP); } },
    videoPas: (dt) => { const n = Math.max(1, Math.round(dt / STEP)); for (let i = 0; i < n && !game.ended; i++) { if (window.__pilote) window.__pilote(); modeVideo.t += STEP; step(STEP); } render(1); ambiance.pas(dt, etatSon(dt)); },
    positionMorceau: () => departMorceau + clock.now(),
    jetpack: () => ({ r: jet.r, pris: jet.pris, reste: jet.reste, pieces: jet.pieces.length, prises: jet.pieces.filter((c) => c.pris).length }),
    marchand: () => ({ etat: audio.marchandEtat(), milieu: marcheMilieu }),
    tutos: () => game.tutos || [],
  };
}
requestAnimationFrame(frame);
