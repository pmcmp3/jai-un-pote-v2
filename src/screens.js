// screens.js — Écrans hors-jeu de « J'ai un pote » : menu en trois étapes,
// écran de fin, carte de mort, tiroir album (échelle de conversion), pause,
// son.
// Câblage DOM et présentation uniquement ; main.js garde l'état de partie et
// reçoit les actions en callbacks via init().

import * as audio from "./audio.js";
import * as sfx from "./sfx.js";
import * as bruitages from "./bruitages.js";
import * as net from "./net.js";
import * as friends from "./friends.js";
import { COULEURS, CHAPEAUX, SKIN_DEFAUT } from "./rider.js";

import { graineLigue } from "./regles.js";
import { installerTypo } from "./typo.js";
import { installerA11y, annoncer } from "./a11y.js";
import { vibrationsActives, setVibrations } from "./vibration.js";
const pts = (n) => `${Math.floor(Number(n) || 0).toLocaleString("fr-FR")} pts`;

let deps = null;
const $ = (id) => document.getElementById(id);

const overlay = $("overlay");
const onboardingEl = $("onboarding");
const endScreenEl = $("end-screen");
const pseudoInput = $("pseudo-input");
const playButton = $("play-button");
const loadingBlock = $("loading");
const loadingFill = $("loading-fill");
const loadingLabel = $("loading-label");
const ctaLink = $("cta-link");
const endCta = $("end-cta");
const scoreVal = $("score-val");
const endSub = $("end-sub");
const endBest = $("end-best");
const replayButton = $("replay-button");
const instaLink = $("insta-link");
const reviveSheet = $("revive-sheet");
const reviveArc = $("revive-arc");
const reviveTimer = $("revive-timer");
const reviveTimerNum = $("revive-timer-num");
const reviveTitle = $("revive-title");
const reviveText = $("revive-text");
const reviveCta = $("revive-cta");
const reviveReplay = $("revive-replay");
const reviveDecline = $("revive-decline");
const gateSheet = $("gate-sheet");
const gatePlatforms = $("gate-platforms");
const gateHint = $("gate-hint");
const gateEyebrow = $("gate-eyebrow");
const gateTitle = $("gate-title");
const gateText = $("gate-text");
const gateCta = $("gate-cta");
const gateCtaLabel = $("gate-cta-label");
const gateGo = $("gate-go");
const gateLater = $("gate-later");
const muteButton = $("mute-button");
const pauseButton = $("pause-button");
const pauseScreen = $("pause-screen");
const volMusique = $("volume-musique"), volEffets = $("volume-effets");
const resumeButton = $("resume-button");
const pauseReplayButton = $("pause-replay-button");

// --- Conversion ---------------------------------------------------------------
// Clés PROPRES à « J'ai un pote » (préfixe jp2) : quelqu'un qui a déjà franchi
// le tiroir sur « La ville est belle » (même origine) repasse par l'album ici.
const CLE_MORCEAU_OUVERT = "jp2MorceauOuvert";
const CLE_PMC_SUIVI = "jp2PmcSuivi";
const CLE_PLATEFORME = "jp2PlateformeAlbum";
const CLE_PSEUDO = "jp2Pseudo";
// Clé changée au concours de Noël (20 déc. 2026, classement reparti de zéro) :
// l'ancien record du téléphone ne s'affiche plus en « Meilleur score ».
const CLE_RECORD = "jp2RecordNoel";
const CLE_PARTIES = "jp2Parties";
const CLE_LIGUE = "jp2Ligue";
const CLE_INSTA = "jp2Insta", CLE_VILLE = "jp2Ville", CLE_SKIN = "jp2Skin", CLE_SOURCE = "jp2Source", CLE_SPRINT = "jp2Sprint";
const CLE_EMAIL = "jp2Email", CLE_NEWSLETTER = "jp2News", CLE_FICHE = "jp2Fiche";

// --- Bêta fermée -------------------------------------------------------------
// Une seule ligue pour les testeurs : on arrive par
// `…/jai-un-pote/?ligue=BETA`, le menu se réduit (pseudo → cycliste → JOUER),
// il n'y a ni choix de ligue, ni sprint, ni tiroir album, et l'écran de fin
// porte un bouton « Laisser un retour ». Les autres visiteurs, eux, gardent le
// jeu normal : le mode ne s'allume QUE si la ligue courante est celle-là.
const CODE_BETA = String(window.CONFIG.ligueBeta || "").toUpperCase();
export function enBeta() { return Boolean(CODE_BETA) && Boolean(ligue) && ligue.code === CODE_BETA; }

// `?zero` : tout effacer (pseudo, record, conversion), comme un joueur neuf.
// Seulement les clés de CE jeu (`jp2…`) : il partage son adresse avec « La
// ville est belle », dont le pseudo et les paliers ne doivent pas sauter.
function viderCeJeu() {
  for (const k of Object.keys(localStorage)) if (k.startsWith("jp2")) localStorage.removeItem(k);
}
try {
  const params = new URLSearchParams(location.search);
  if (params.has("zero")) {
    // Des liens `?zero&src=ig-dm` circulent en message privé : rouverts, ils ne
    // doivent pas effacer le pseudo et le record de la personne.
    if (params.get("src") !== "ig-dm") viderCeJeu();
    const url = new URL(location.href); url.searchParams.delete("zero"); history.replaceState(null, "", url.toString());
  }
  // `?premiere` : simule une toute première connexion. Tout effacer comme
  // `?zero`, puis ligue démo VIDE — on crée sa ligue, on « invite », des
  // potes fictifs arrivent un par un et le boost monte. Rien ne part au réseau.
  if (new URLSearchParams(location.search).has("premiere")) {
    viderCeJeu();
    localStorage.setItem("jp2Demo", "cree");
    const url = new URL(location.href); url.searchParams.delete("premiere"); history.replaceState(null, "", url.toString());
  }
} catch (e) { /* rien */ }
try {
  if (new URLSearchParams(location.search).has("neuf")) {
    localStorage.removeItem(CLE_MORCEAU_OUVERT);
    localStorage.removeItem(CLE_PMC_SUIVI);
    localStorage.removeItem("jp2Morts");
    localStorage.removeItem("jp2InvitePause");
    localStorage.removeItem(CLE_PLATEFORME);
    localStorage.removeItem("jp2-appris"); // le tuto contextuel se rejoue
    localStorage.removeItem("jp2-conseils-vus");
    const url = new URL(location.href); url.searchParams.delete("neuf"); history.replaceState(null, "", url.toString());
  }
} catch (e) { /* rien */ }

function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* navigation privée */ } }

function morceauDejaOuvert() { return lsGet(CLE_MORCEAU_OUVERT) === "1"; }
function pmcDejaSuivi() { return lsGet(CLE_PMC_SUIVI) === "1"; }
// Échelle de conversion. UNE demande à la fois, portée par la CARTE DE MORT :
//   1re carte de mort → l'album (CONTINUER comme REJOUER) ;
//   2e carte de mort  → l'abonnement à PMC, tant qu'il n'est pas fait ;
//   ensuite           → libre.
// Le REJOUER de l'écran de fin ne demande jamais l'abonnement : seulement
// l'album, s'il n'a jamais été ouvert.
const CLE_MORTS = "jp2Morts";
function getMorts() { return Number(lsGet(CLE_MORTS)) || 0; }
function niveauPour(action, depuisMort = action === "continuer") {
  if (!morceauDejaOuvert()) return "presave";
  if (depuisMort && getMorts() >= 2 && !pmcDejaSuivi()) return "suivre";
  return "libre";
}
export function niveauConversionCourant() { return `rejouer:${niveauPour("rejouer", true)} continuer:${niveauPour("continuer")} fin:${niveauPour("rejouer", false)} morts:${getMorts()} partie:${getParties()}`; }
// Événement de funnel avec ses détails (colonne `details`, schema-v2.sql).
function suivi(type, details = {}) { net.evenement(type, { pseudo: getPseudo() || null, ligue: ligue ? ligue.code : null, source: getSource(), details: { partie: getParties(), ...details } }); }
// Chaque bouton touché, sous un nom stable : jamais le texte affiché (il peut
// contenir un pseudo), jamais le pseudo ni la ligue.
function nomBouton(el) {
  if (el.id) return el.id;
  if (el.dataset.bouton) return el.dataset.bouton;
  if (el.dataset.vue) return `classement-${el.dataset.vue}`;
  const tenue = el.closest("[data-cle]");
  if (tenue) return `tenue-${tenue.dataset.cle}`;
  if (el.classList.contains("eclair")) return "bonus-eclair";
  return el.tagName === "SUMMARY" ? "email-reglement" : "autre";
}
function suivreClic(e) {
  const el = e.target instanceof Element && e.target.closest("button, a, summary, [role=button]");
  if (!el) return;
  net.evenement("clic", { source: getSource(), details: { bouton: nomBouton(el), ou: ou(), temps: Math.round(deps.tempsCourse ? deps.tempsCourse() : 0) } });
}

// OÙ en est le joueur — pour savoir à quel endroit on quitte le jeu.
export function ou() {
  if (!loadingDone) return "chargement";
  if (reviveSheet.classList.contains("visible")) return "mort";
  if (pauseScreen.classList.contains("visible")) return "pause";
  const ex = $("explication");
  if (ex && !ex.classList.contains("hidden")) return "explication";
  if (overlay.classList.contains("visible")) return endScreenEl.classList.contains("active") ? "fin" : `menu-${["", "pseudo", "ligue", "cycliste"][Number(onboarding.dataset.step)] || onboarding.dataset.step}`;
  return deps && deps.isGameStartRequested && deps.isGameStartRequested() ? "course" : "menu";
}
export function getPseudo() { return pseudoInput.value.trim().replace(/^@+/, ""); }
const instaInput = $("insta-input"), villeInput = $("ville-input");
const emailInput = $("email-input"), newsletterInput = $("newsletter-input");
export function getInsta() { return instaInput.value.trim().replace(/^@+/, ""); }
export function getVille() { return villeInput.value.trim(); }
export function getEmail() { return emailInput ? emailInput.value.trim() : ""; }
function getNewsletter() { return Boolean(newsletterInput && newsletterInput.checked); }
export function getSource() { return lsGet(CLE_SOURCE) || null; }
// Skin du joueur (personnalisation, étape 3 du menu).
let skin = null;
export function getSkin() {
  if (!skin) { try { skin = { ...SKIN_DEFAUT, ...(JSON.parse(lsGet(CLE_SKIN) || "{}")) }; } catch (e) { skin = { ...SKIN_DEFAUT }; } if (skin.velo === "roller") skin.velo = "enfant"; if (!CHAPEAUX.includes(skin.chapeau)) skin.chapeau = SKIN_DEFAUT.chapeau; }
  return skin;
}
function setSkin(cle, val) { getSkin()[cle] = val; lsSet(CLE_SKIN, JSON.stringify(skin)); majSkinUi(); }
// Choisir une puce ne RECONSTRUIT pas la rangée : on bascule seulement l'état
// actif — le bouton touché reste en place, rien ne bouge, rien ne perd le focus.
function majSkinUi() {
  const sk = getSkin();
  document.querySelectorAll("#skin-options .chips").forEach((box) => {
    for (const b of box.children) { const oui = sk[box.dataset.cle] === b.dataset.val; b.classList.toggle("actif", oui); b.setAttribute("aria-pressed", oui ? "true" : "false"); }
  });
}
function construireSkinUi() {
  const sk = getSkin();
  // Peu de réglages : le short et les chaussures se déduisent du maillot,
  // pour que la carte tienne sur un petit iPhone.
  const listes = { genre: [["Homme", "homme"], ["Femme", "femme"]], c1: COULEURS, chapeau: CHAPEAUX.map((c) => [c, c]), velo: [["VTT", "vtt"], ["Grand Bi", "grandbi"], ["Vélo enfant", "enfant"]] };
  document.querySelectorAll("#skin-options .chips").forEach((box) => {
    const cle = box.dataset.cle;
    box.textContent = "";
    box.setAttribute("role", "group");
    box.setAttribute("aria-label", box.previousElementSibling ? box.previousElementSibling.textContent : cle);
    for (const [label, val] of listes[cle]) {
      const b = document.createElement("button");
      b.type = "button";
      const couleur = cle === "c1" || cle === "short" || cle === "chaussures";
      b.className = `chip${couleur ? " couleur" : ""}${sk[cle] === val ? " actif" : ""}`;
      b.setAttribute("aria-pressed", sk[cle] === val ? "true" : "false");
      b.dataset.val = val;
      if (couleur) { b.style.background = val; b.title = label; b.setAttribute("aria-label", label); } else b.textContent = label;
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        setSkin(cle, val);
        // Le reste de la tenue suit le maillot : short foncé assorti,
        // chaussures claires ou sombres selon la couleur choisie.
        if (cle === "c1") {
          const clair = ["#f2ede2", "#ffcf2e"].includes(val);
          setSkin("c2", clair ? "#e13e26" : "#f2ede2");
          setSkin("short", clair ? "#3a3e4e" : "#33353d");
          setSkin("chaussures", clair ? "#33353d" : "#f2ede2");
        }
      });
      box.appendChild(b);
    }
  });
}

// --- Menu en trois étapes ----------------------------------------------------
const onboarding = $("onboarding");
let derniereEtape = null;
export function setStep(n) {
  if (enBeta() && n === 2) n = 3; // pas d'étape « ma ligue » en bêta : elle est imposée
  if (n !== derniereEtape) { derniereEtape = n; suivi("menu_etape", { etape: ["", "pseudo", "ligue", "cycliste"][n] || n }); }
  onboarding.dataset.step = String(n); if (n === 3) construireSkinUi(); if (n === 2) rafraichirBoost(); majSprint(); majBoutonJouer();
  requestAnimationFrame(centrerMenu);
}
// Ordre du premier passage : pseudo → cycliste (« Continuer ») → ligue
// (« Jouer ») — le personnage avant la ligue, le joueur veut jouer vite.
// Ensuite, le cycliste est l'accueil avec JOUER, la ligue reste à un tap
// (« Ma ligue »).
const CLE_LIGUE_VUE = "jp2LigueVue";
// DÉPART RAPIDE : au tout premier passage (ni pseudo ni partie jouée), l'étape 1
// ne demande rien : son bouton lance la course. Le pseudo est demandé sur
// l'écran de fin (#end-pseudo), pour entrer au classement, puis l'Insta
// (#end-insta) ; la ligue se crée au même endroit
// (#end-creer). À la visite suivante, même sans pseudo laissé : pseudo, cycliste,
// puis ligue. Un invité garde le départ rapide : sa ligue l'attend déjà.
let rapide = false;
function poserRapide(on) {
  rapide = on;
  onboarding.classList.toggle("rapide", on);
  const b = $("step1-next");
  if (b) b.textContent = on ? "Jouer" : "Continuer";
  $("step1-titre").textContent = on ? "Prêt ?" : "Qui es-tu ?";
}
function premierPassage() { return ligueDispo() && !ligue && !lsGet(CLE_LIGUE_VUE); }
function majBoutonJouer() {
  const premier = premierPassage();
  playButton.textContent = premier ? "Continuer" : "Jouer";
  playButton.disabled = getPseudo().length === 0 || (!premier && !loadingDone);
  const b = $("boost-ligue"), liens = $("step3-links");
  if (liens) liens.classList.toggle("hidden", premier);
  if (b) b.classList.add("hidden");
}
export function stepCourante() { return Number(onboarding.dataset.step) || 1; }
function enregistrerProfil() {
  if (!getPseudo()) return; // départ rapide : le profil naît sur l'écran de fin
  const nouveau = !lsGet(CLE_PSEUDO);
  lsSet(CLE_PSEUDO, getPseudo()); lsSet(CLE_INSTA, getInsta()); lsSet(CLE_VILLE, getVille());
  lsSet(CLE_EMAIL, getEmail()); lsSet(CLE_NEWSLETTER, getNewsletter() ? "1" : "");
  if (nouveau) net.evenement("inscription", { pseudo: getPseudo(), source: getSource(), ligue: ligue ? ligue.code : null });
  envoyerFiche();
}
// La FICHE DE CONTACT : la seule chose qui permettra de prévenir la ligue
// gagnante. Elle ne part que quand elle CHANGE (sinon une ligne par partie), et
// seulement si elle porte de quoi joindre quelqu'un. Table en insertion seule :
// ni le jeu ni personne ne peut la relire avec la clé publique.
function envoyerFiche() {
  const insta = getInsta(), email = getEmail();
  if (!getPseudo() || (!insta && !email)) return;
  const empreinte = [getPseudo(), insta, email, getNewsletter() ? 1 : 0, getVille(), ligue ? ligue.code : ""].join("|");
  if (lsGet(CLE_FICHE) === empreinte) return;
  lsSet(CLE_FICHE, empreinte);
  net.enregistrerJoueur({ pseudo: getPseudo(), insta, email, newsletter: getNewsletter(), ville: getVille(), ligue: ligue ? ligue.code : null });
}
export function getRecord() { return Number(lsGet(CLE_RECORD)) || 0; }
export function getParties() { return Number(lsGet(CLE_PARTIES)) || 0; }
export function compterPartie() { lsSet(CLE_PARTIES, String(getParties() + 1)); }
export function setRecord(m) { lsSet(CLE_RECORD, String(Math.floor(m))); }

export function showOverlay() { overlay.classList.add("visible"); requestAnimationFrame(centrerMenu); }

// --- Menu centré ---------------------------------------------------------------
// La marge haute de l'overlay (--centre) centre le bloc titre + carte + album
// sur l'écran. Les champs font 16 px : en
// dessous, Safari zoome dans la page à l'ouverture du clavier. Clavier ouvert,
// c'est placerSaisie (plus bas) qui pose la carte : centrerMenu ne s'en mêle pas.
function centrerMenu() {
  if (overlay.classList.contains("clavier")) return;
  const enMenu = overlay.classList.contains("visible") && onboardingEl.classList.contains("active") && !overlay.classList.contains("end-view");
  if (!enMenu) { overlay.style.setProperty("--centre", "0px"); return; }
  const blocs = [...overlay.children].filter((e) => e.getClientRects().length && !/^(fixed|absolute)$/.test(getComputedStyle(e).position));
  if (!blocs.length) return;
  let haut = Infinity, bas = -Infinity;
  for (const e of blocs) {
    const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
    haut = Math.min(haut, r.top - parseFloat(cs.marginTop || 0));
    bas = Math.max(bas, r.bottom + parseFloat(cs.marginBottom || 0));
  }
  const sonde = $("safe-probe");
  const padHaut = 16 + (sonde ? sonde.getBoundingClientRect().top : 0);
  const padBas = parseFloat(getComputedStyle(overlay).paddingBottom || 0);
  const libre = overlay.clientHeight - padHaut - padBas - (bas - haut);
  overlay.style.setProperty("--centre", `${Math.max(0, Math.round(libre / 2))}px`);
}

// --- Clavier ouvert -------------------------------------------------------------
// ⚠️ UNE seule règle, pour ne pas se battre avec le défilement d'iOS (dans
// Instagram, plusieurs mécanismes concurrents — marge recentrée, overlay recalé
// à chaque événement, overlay défilé — faisaient sauter la carte et la
// coupaient) : clavier ouvert, la carte (même forme, même espacement : 270 px,
// elle tient au-dessus du clavier d'un iPhone SE dans Instagram) est posée par
// une TRANSLATION, centrée dans la zone visible.
// Au focus, cette zone est ESTIMÉE (la part de l'écran que prend le clavier,
// mesurée et retenue la première fois, sinon une estimation — volontairement
// un peu trop : le champ ne passe jamais sous le clavier, iOS n'a rien à faire
// défiler, donc pas de saut). La carte glisse UNE fois, avec le clavier ;
// une fois le clavier là, on corrige seulement si l'estimation s'est trompée.
// Seulement sur écran tactile : avec un vrai clavier, rien ne bouge.
const CLE_CLAVIER = "jp2Clavier";
const TACTILE = (() => { try { return matchMedia("(pointer: coarse)").matches; } catch (e) { return "ontouchstart" in window; } })();
let hauteurRef = window.innerHeight;
let clavierT = 0, saisieT = 0, dernierOff = 0;
function carteActive() { return onboardingEl.querySelector(`.step[data-step="${onboardingEl.dataset.step}"]`); }
// Haut de la carte sans translation, dans le repère de l'écran (l'overlay est
// fixe en 0 ; on ne le fait jamais défiler pendant la saisie).
function hautNaturel(carte) { return carte.offsetTop - overlay.scrollTop; }
function poserY(carte, y, anime) {
  if (!anime) carte.style.transition = "none";
  carte.style.setProperty("--saisie-y", `${Math.round(y)}px`);
  if (!anime) { void carte.offsetHeight; carte.style.transition = ""; }
}
function zoneSaisie() {
  const vv = window.visualViewport;
  const V = vv ? vv.height : window.innerHeight;
  if (hauteurRef - V > 120) return { V, off: vv ? vv.offsetTop : 0 }; // clavier déjà là (on change de champ)
  // Ce que le clavier va cacher : la part retenue la dernière fois, sinon une
  // estimation d'après la hauteur de l'ÉCRAN (clavier + barre « ^ v OK »
  // d'un iPhone : 362 px mesurés sur un écran de 812 dans Instagram, ~304
  // sur un SE, ~390 sur un Pro Max), arrondie vers le haut : la carte
  // s'arrête au pire un rien trop haut et se pose, sans passer sous le clavier.
  // Android n'a pas cette barre (44 px) : la compter ferait redescendre la carte.
  const memo = Number(lsGet(CLE_CLAVIER));
  const ecran = (window.screen && window.screen.height) || hauteurRef;
  const cache = memo > 0.25 && memo < 0.7 ? memo * hauteurRef : Math.min(hauteurRef * 0.6, Math.max(hauteurRef * 0.38, 0.32 * ecran + (/Android/i.test(navigator.userAgent) ? 58 : 102)));
  return { V: hauteurRef - cache, off: 0 };
}
// Où poser le haut de la carte dans la zone [off, off + V] : elle ne bouge
// QUE si le clavier la cacherait, et seulement du nécessaire. Recentrer à
// chaque fois la faisait glisser deux fois (l'estimation, puis la vraie
// zone) et revenir ensuite : le « glitch » vu dans Safari.
// Le sticker dépasse de 15 px au-dessus de la carte.
function cibleSaisie(carte, V, off) {
  const H = carte.offsetHeight, STICKER = 15, MARGE = 10;
  if (H + STICKER + 2 * MARGE <= V) {
    // Place de la carte AVANT le clavier (la classe .clavier change la mise en page).
    const naturel = topAvantClavier == null ? hautNaturel(carte) : topAvantClavier;
    return Math.max(off + STICKER + MARGE, Math.min(naturel, off + V - MARGE - H));
  }
  // Ne tient pas (écran minuscule) : le bouton juste au-dessus du clavier,
  // sans jamais laisser le champ actif passer au-dessus du bord.
  let haut = off + V - MARGE - H;
  const a = document.activeElement;
  if (a && carte.contains(a)) {
    const relHaut = a.getBoundingClientRect().top - carte.getBoundingClientRect().top;
    if (haut + relHaut < off + MARGE) haut = off + MARGE - relHaut;
  }
  return haut;
}
let zonePosee = null, topAvantClavier = null;
function placerSaisie(zone, anime = true) {
  const carte = carteActive();
  if (!carte || !overlay.classList.contains("clavier")) return;
  zonePosee = zone;
  overlay.scrollTop = 0;
  poserY(carte, cibleSaisie(carte, zone.V, zone.off) - hautNaturel(carte), anime);
}
function entrerSaisie(champ) {
  const carte = carteActive();
  if (!carte) return;
  if (!overlay.classList.contains("clavier")) {
    // Même image : la carte reste où elle était (translation compensée)…
    const avant = carte.getBoundingClientRect().top;
    topAvantClavier = avant;
    const champBas = champ.getBoundingClientRect().bottom;
    overlay.classList.add("clavier", "fige");
    dernierOff = 0;
    poserY(carte, avant - hautNaturel(carte), false);
    // … puis glisse vers le centre de la zone estimée. Si le champ touché
    // est déjà plus bas que le haut du futur clavier, elle y va d'un coup :
    // sinon iOS ferait défiler la page pour le montrer (le saut).
    const z = zoneSaisie();
    placerSaisie(z, champBas < z.off + z.V - 12);
    return;
  }
  placerSaisie(zoneSaisie());
}
function sortirSaisie() {
  if (!overlay.classList.contains("clavier")) return; // aucun clavier à refermer
  const carte = carteActive();
  const avant = carte ? carte.getBoundingClientRect().top : 0;
  overlay.classList.add("fige", "retour");
  overlay.classList.remove("clavier");
  onboardingEl.querySelectorAll(".step").forEach((c) => { if (c !== carte) poserY(c, 0, false); });
  window.scrollTo(0, 0); // Safari laisse parfois la page décalée après le clavier
  overlay.scrollTop = 0;
  centrerMenu();
  if (carte) { poserY(carte, avant - hautNaturel(carte), false); poserY(carte, 0, true); }
  clavierT = setTimeout(() => overlay.classList.remove("fige", "retour"), 450);
}
// Le clavier a fini de bouger (iOS : la zone visible ; Android : la page
// elle-même) : on recale sur la VRAIE zone, et on retient la part de l'écran
// qu'il prend pour la prochaine fois.
function surZoneVisible() {
  if (!overlay.classList.contains("clavier")) return;
  const vv = window.visualViewport;
  // Si iOS fait quand même défiler la zone visible, la carte la suit DANS LA
  // MÊME IMAGE, sans glisser : à l'écran, elle ne bouge pas.
  if (vv && zonePosee && Math.abs(vv.offsetTop - dernierOff) >= 1) {
    dernierOff = vv.offsetTop;
    placerSaisie({ V: zonePosee.V, off: dernierOff }, false);
  }
  clearTimeout(saisieT);
  saisieT = setTimeout(() => {
    if (!overlay.classList.contains("clavier")) return;
    const V = vv ? vv.height : window.innerHeight, off = vv ? vv.offsetTop : 0;
    if (hauteurRef - V > 120) lsSet(CLE_CLAVIER, ((hauteurRef - V) / hauteurRef).toFixed(3));
    dernierOff = off;
    placerSaisie({ V, off });
  }, 70);
}
function brancherCentrage() {
  try { new ResizeObserver(() => centrerMenu()).observe(onboardingEl); } catch (e) { /* vieux navigateur : centrage au resize seulement */ }
  window.addEventListener("resize", () => {
    if (!overlay.classList.contains("clavier")) hauteurRef = window.innerHeight;
    requestAnimationFrame(centrerMenu);
  });
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", surZoneVisible);
    window.visualViewport.addEventListener("scroll", surZoneVisible);
  }
  // Un focus que personne n'a demandé (aucun doigt, aucune touche depuis
  // 1,5 s) est rendu aussitôt : dans Instagram, il ouvrirait le clavier tout
  // seul. Clavier déjà ouvert, on laisse passer (flèches ^ v d'iOS).
  let geste = -1e9;
  for (const t of ["pointerdown", "touchstart", "keydown"]) window.addEventListener(t, () => { geste = performance.now(); }, true);
  onboardingEl.addEventListener("focusin", (e) => {
    if (!e.target.matches("input")) return;
    if (!overlay.classList.contains("clavier") && performance.now() - geste > 1500) { e.target.blur(); return; }
    if (!TACTILE) return;
    clearTimeout(clavierT);
    entrerSaisie(e.target);
  });
  if (!TACTILE) return;
  // ⚠️ Seulement quand un CHAMP perd le focus, clavier ouvert. Sur Android,
  // toucher un BOUTON lui donne le focus (pas sur iPhone) : réagir à toute
  // perte de focus « refermerait le clavier » à chaque choix de puce (retour
  // en haut du menu, carte rejouée depuis le bas).
  onboardingEl.addEventListener("focusout", (e) => {
    if (!(e.target instanceof Element) || !e.target.matches("input") || !overlay.classList.contains("clavier")) return;
    clearTimeout(clavierT);
    clavierT = setTimeout(() => {
      const a = document.activeElement;
      if (a && onboardingEl.contains(a) && a.matches("input")) return; // on passe d'un champ à l'autre
      sortirSaisie();
    }, 120);
  });
}
export function hideOverlay() { overlay.classList.remove("visible"); }
export function showOverlayOnLoad() { requestAnimationFrame(() => requestAnimationFrame(showOverlay)); }

function setView(view) {
  onboardingEl.classList.toggle("active", view === "onboarding");
  endScreenEl.classList.toggle("active", view === "end");
  overlay.classList.toggle("end-view", view === "end");
  ctaLink.style.display = "none"; // « L'album est sorti » retiré du menu le 15 novembre 2026
  requestAnimationFrame(centrerMenu);
}

// --- Décompte circulaire (carte de mort) -----------------------------------
const REVIVE_DELAI_S = 10;
const REVIVE_TICK_MAX_S = 0.3;
const ARC = 2 * Math.PI * 33;

function creerDecompte(boite, num, arc) {
  let id = 0, restant = 0, total = 1;
  const maj = () => {
    num.textContent = `${Math.max(0, Math.ceil(restant))}`;
    arc.style.strokeDashoffset = `${ARC * (1 - Math.max(0, restant) / total)}`;
  };
  return {
    get restant() { return restant; },
    arreter() { clearInterval(id); id = 0; },
    demarrer(duree, onZero) {
      clearInterval(id);
      total = duree; restant = duree;
      boite.classList.remove("hidden");
      maj();
      audio.setReviveIntensity(0);
      let precedent = performance.now();
      id = setInterval(() => {
        const maintenant = performance.now();
        const ecoule = Math.min((maintenant - precedent) / 1000, REVIVE_TICK_MAX_S);
        precedent = maintenant;
        if (document.hidden) return;
        restant -= ecoule;
        maj();
        audio.setReviveIntensity(1 - Math.max(0, restant) / total);
        if (restant <= 0) { clearInterval(id); id = 0; onZero(); }
      }, 100);
    },
  };
}
const decompteRevive = creerDecompte(reviveTimer, reviveTimerNum, reviveArc);

let reviveCallbacks = null;

// `potes` = nombre de potes au maximum de la course : la carte les promet de
// retour (ressort émotionnel : les potes s'en vont, ouvre l'album pour les
// rattraper).
export function openReviveSheet({ metres, potes, onAccept, onDecline, onReplay }) {
  reviveCallbacks = { onAccept, onDecline, onReplay };
  lsSet(CLE_MORTS, String(getMorts() + 1));
  reviveTitle.textContent = potes > 0 ? "Tes potes t'attendent" : "Ta course n'est pas finie";
  reviveText.textContent = potes > 0
    ? `Reprends à ${pts(metres)}, et ${Math.min(2, potes)} pote${Math.min(2, potes) > 1 ? "s" : ""} te retombe${Math.min(2, potes) > 1 ? "nt" : ""} dessus.`
    : `Reprends pile ici, à ${pts(metres)}.`;
  reviveCta.classList.remove("locked");
  reviveSheet.classList.add("visible");
  reviveSheet.setAttribute("aria-hidden", "false");
  decompteRevive.demarrer(REVIVE_DELAI_S, () => reviveResoudre("onDecline"));
}
function closeReviveSheet() {
  decompteRevive.arreter();
  reviveSheet.classList.remove("visible");
  reviveSheet.setAttribute("aria-hidden", "true");
}
function reviveResoudre(issue) {
  if (!reviveCallbacks) return;
  const cb = reviveCallbacks[issue];
  reviveCallbacks = null;
  closeReviveSheet();
  cb();
}
function reprendreDecompteRevive(restant) {
  if (!reviveCallbacks) return;
  if (restant <= 0) { reviveResoudre("onDecline"); return; }
  decompteRevive.demarrer(restant, () => reviveResoudre("onDecline"));
}

// --- Tiroir album ------------------------------------------------------------
let gateEtat = null;
let gateRetourTimer = 0;

// Le TITRE « J'ai un pote » d'abord : c'est lui qu'on pousse, une seule
// destination. L'album sert de repli si la liste du titre est vide.
// A/B : la variante « spotify » ne montre qu'une plateforme — on mesure si le
// choix entre trois freine le clic ou s'il l'aide.
function plateformes() {
  const C = window.CONFIG;
  const brut = Array.isArray(C.plateformesTitre) && C.plateformesTitre.length ? C.plateformesTitre : C.plateformesAlbum;
  const liste = Array.isArray(brut) ? brut.filter((p) => p && p.url && p.nom) : [];
  if (net.variante("ecoute") === "spotify") {
    const un = liste.find((p) => p.id === "spotify");
    if (un) return [un];
  }
  return liste;
}
function construirePlateformes() {
  const liste = plateformes();
  gatePlatforms.textContent = "";
  if (!liste.length) return false;
  // Des liens tous de la même taille, sans « préféré ».
  liste.forEach((p) => {
    const a = document.createElement("a");
    a.className = "plat-btn";
    a.dataset.bouton = `ecoute-${p.id || "autre"}`;
    a.href = p.url; a.target = "_blank"; a.rel = "noopener noreferrer";
    const dot = document.createElement("span"); dot.className = "plat-dot"; dot.style.background = p.couleur || "#0d0d10";
    const nom = document.createElement("span"); nom.className = "plat-nom"; nom.textContent = p.nom;
    const fl = document.createElement("span"); fl.className = "plat-fleche"; fl.textContent = "↗";
    a.append(dot, nom, fl);
    a.addEventListener("click", () => {
      if (!gateEtat || gateEtat.phase !== "demande") return;
      lsSet(CLE_PLATEFORME, p.id || p.nom);
      lsSet(CLE_MORCEAU_OUVERT, "1");
      suivi("clic_album", { plateforme: p.id || p.nom, action: gateEtat.action });
      setTimeout(gatePhaseAbsence, 0);
    });
    gatePlatforms.appendChild(a);
  });
  return true;
}

// Même tiroir, même formulation pour toutes les entrées : rejouer et
// continuer passent par exactement la même condition.
function gateTextes(action, niveau) {
  const continuer = action === "continuer";
  const presave = niveau === "presave";
  return {
    // Sticker rouge, comme toutes les cartes (cohérence des menus).
    eyebrow: presave ? "Le son du jeu" : "Dernière étape",
    titre: presave
      ? (continuer ? "Ajoute « J'ai un pote » à ta bibliothèque pour continuer la partie" : "Ajoute « J'ai un pote » à ta bibliothèque pour rejouer")
      : (continuer ? "Abonne-toi à PMC sur Spotify pour continuer la partie" : "Abonne-toi à PMC sur Spotify, et rejoue autant que tu veux"),
    texte: "",
    ctaLabel: presave ? "Écouter le son" : "S'abonner à PMC",
    goLabel: continuer ? "Continuer ma course" : "Rejouer",
  };
}

function ouvrirGate({ action, onUnlocked, onCancel, niveauForce, goLabelForce = null, ecoute = false }) {
  const niveau = niveauForce || niveauPour(action);
  if (!ecoute) suivi("porte_vue", { niveau, action });
  const t = gateTextes(action, niveau);
  gateEtat = { action, onUnlocked, onCancel, niveau, phase: "demande" };
  gateEyebrow.textContent = t.eyebrow;
  gateEyebrow.classList.toggle("hidden", !t.eyebrow);
  gateTitle.textContent = t.titre;
  gateText.textContent = t.texte;
  gateText.classList.toggle("hidden", !t.texte);
  gateCtaLabel.textContent = t.ctaLabel;
  gateCta.href = niveau === "presave" ? ((plateformes()[0] || {}).url || "#") : (window.CONFIG.lienSuivre || "#");
  const panneau = niveau === "presave" && construirePlateformes();
  gatePlatforms.classList.toggle("hidden", !panneau);
  gateHint.classList.add("hidden");
  gateCta.classList.toggle("hidden", panneau);
  gateGo.textContent = goLabelForce || t.goLabel;
  gateGo.classList.add("hidden");
  gateGo.classList.add("locked");
  gateLater.textContent = "Fermer";
  gateSheet.classList.add("visible");
  gateSheet.setAttribute("aria-hidden", "false");
}
function gatePhaseAbsence() {
  if (!gateEtat) return;
  gateEtat.phase = "absence";
  gateTitle.textContent = gateEtat.niveau === "presave" ? "Tu l'as ajouté ? Merci !" : "Abonnement enregistré, merci !";
  gateText.textContent = gateEtat.action === "ecouter" ? "Reviens dans le jeu quand tu veux." : "Reviens dans le jeu quand tu veux, c'est débloqué.";
  gateText.classList.remove("hidden");
  gatePlatforms.classList.add("hidden");
  gateHint.classList.add("hidden");
  gateCta.classList.add("hidden");
  gateGo.classList.remove("hidden");
  gateGo.classList.add("locked");
  audio.setReviveIntensity(0);
  clearTimeout(gateRetourTimer);
  gateRetourTimer = setTimeout(() => { if (gateEtat && gateEtat.phase === "absence" && !document.hidden) gatePhasePret(); }, 1800);
}
function gatePhasePret() {
  if (!gateEtat) return;
  clearTimeout(gateRetourTimer);
  gateEtat.phase = "pret";
  audio.setReviveIntensity(1);
  gateTitle.textContent = gateEtat.action === "ecouter" ? "Merci !" : "C'est reparti !";
  gateText.textContent = gateEtat.action === "continuer" ? "Tes potes reviennent. Reprends quand tu es prêt." : gateEtat.action === "ecouter" ? "Bonne écoute." : "Nouvelle course, quand tu veux.";
  gateText.classList.remove("hidden");
  gateGo.classList.remove("hidden");
  gateGo.classList.remove("locked");
}
function fermerGate() {
  clearTimeout(gateRetourTimer);
  gateSheet.classList.remove("visible");
  gateSheet.setAttribute("aria-hidden", "true");
}
function gateResoudre(issue) {
  if (!gateEtat) return;
  const cb = issue === "onUnlocked" ? gateEtat.onUnlocked : gateEtat.onCancel;
  gateEtat = null;
  fermerGate();
  if (cb) cb();
}
export function ouvrirEcoute() {
  if (!plateformes().length) return;
  // Depuis l'écran de fin, le bouton armé au retour relance une course ;
  // depuis le menu, il ferme simplement (JOUER est juste là).
  const enFin = endScreenEl.classList.contains("active");
  suivi("ecouter_album", { depuis: enFin ? "fin" : "menu" });
  ouvrirGate({
    action: "rejouer", niveauForce: "presave", ecoute: true,
    // Le REJOUER armé au retour passe quand même par l'échelle (sinon « écouter
    // l'album » contournerait l'abonnement demandé à partir de la 3e partie).
    onUnlocked: enFin ? () => exigerConversion({ action: "rejouer", onOk: () => { hideOverlay(); showPauseButton(); deps.restartGame(); }, onCancel: () => {} }) : null,
    onCancel: null,
    goLabelForce: enFin ? null : "Fermer",
  });
}
function exigerConversion({ action, onOk, onCancel, depuisMort = false }) {
  // En bêta, aucune porte : les testeurs sont déjà des fans et doivent
  // pouvoir enchaîner les parties pour trouver des bugs.
  const niveau = enBeta() ? "libre" : niveauPour(action, depuisMort);
  if (niveau === "libre") { suivi(action === "continuer" ? "continuer" : "rejouer", { niveau }); onOk(); return; }
  ouvrirGate({ action, onUnlocked: () => { suivi(action === "continuer" ? "continuer" : "rejouer", { niveau, apresPorte: true }); onOk(); }, onCancel, niveauForce: niveau });
}

// --- Ligue entre potes ---------------------------------------------------------
// Un code à 5 lettres, stocké en local. Les autres membres deviennent les
// potes du peloton ; chaque course envoie un score ; l'écran de fin montre le
// classement de la ligue. `?ligue=CODE` dans l'URL = invitation.
const ligueBloc = $("ligue-bloc"), ligueSans = $("ligue-sans"), ligueAvec = $("ligue-avec");
const ligueInput = $("ligue-input"), ligueRejoindre = $("ligue-rejoindre"), ligueCreer = $("ligue-creer");
const ligueCodeEl = $("ligue-code"), ligueMembresEl = $("ligue-membres"), liguePartager = $("ligue-partager"), ligueQuitter = $("ligue-quitter"), ligueMsg = $("ligue-msg");
const endLigue = $("end-ligue"), endLigueCode = $("end-ligue-code"), endLigueListe = $("end-ligue-liste"), endLiguePartager = $("end-ligue-partager");
// { code, secret, ouverte, nom, membres: [], enAttente }. `code` = identifiant
// public (route, scores, classements) ; `secret` = ce qui fait ENTRER, jamais
// envoyé ailleurs que dans le lien d'invitation (net.js, « ligues fermées »).
let ligue = null;
let ligueAvant = null;      // sa ligue d'avant une invitation : rendue si l'invitation échoue
let invitationLue = null;   // promesse : l'invitation (ou le secret de sa ligue) en cours de lecture
// Ce qu'on donne à un pote pour entrer. "" = pas encore connu.
function cleLigue() { return !ligue ? "" : ligue.demo || ligue.ouverte ? ligue.code : ligue.secret || ""; }
const MSG_FERMEE = "Cette ligue est fermée : demande le lien à un pote.";

export function getLigue() { return ligue; }
// --- LIGUE DÉMO -----------------------------------------------------------------
// `?demo` dans l'URL : une ligue locale, sans réseau, pour montrer le système
// — 6 potes ont « joué », boost ×1,6 actif, classement de fin où l'on se
// compare à eux. Rien n'est envoyé nulle part. Mémorisé (jp2Demo) jusqu'à `?zero`.
const DEMO = { code: "DEMO", noms: ["lea", "marius", "ines", "hugo", "nita", "oscar"] };
let demo = false, demoCree = false; // demoCree : ligue démo à créer soi-même (`?premiere`)
try {
  if (new URLSearchParams(location.search).has("demo")) { localStorage.setItem("jp2Demo", "1"); const u = new URL(location.href); u.searchParams.delete("demo"); history.replaceState(null, "", u.toString()); }
  const m = localStorage.getItem("jp2Demo");
  demo = m === "1" || m === "cree"; demoCree = m === "cree";
} catch (e) { demo = false; }
// `?premiere` : après « Inviter des potes », les potes fictifs rejoignent la
// ligue un par un (le partage réel enverrait un lien vers une ligue qui n'existe pas).
let arriveesDemo = [];
function stopperArrivees() { arriveesDemo.forEach(clearTimeout); arriveesDemo = []; }
function simulerArrivees() {
  if (arriveesDemo.length || !ligue) return;
  const deja = new Set(ligue.membres.map((m) => m.nom));
  const noms = DEMO.noms.filter((n) => !deja.has(n));
  if (!noms.length) { ligueMessage("Tous tes potes sont là !"); return; }
  ligueMessage("Ici c'est pour de faux : tes potes reçoivent le lien…");
  noms.forEach((nom, i) => arriveesDemo.push(setTimeout(() => {
    if (!ligue) return;
    ligue.membres.push({ nom, skin: null });
    memoriserLigue(); appliquerNomsLigue(); afficherLigue(); rafraichirBoost();
    ligueMessage(`@${nom} a joué : tes points +${Math.round((boost.mult - 1) * 100)} %`);
    if (i === noms.length - 1) arriveesDemo = [];
  }, 1800 + i * 1500)));
}
// Classement fake : les potes démo s'étagent SOUS une course terminée (on veut
// voir « tu es premier »), au-dessus d'une course écourtée.
function autresDemo() { const moi = getPseudo(); return ligue ? ligue.membres.map((m) => m.nom).filter((n) => n !== moi) : []; }
function classementDemo(metres, fin) {
  const base = fin ? metres : Math.max(metres * 1.6, 900);
  const f = [0.93, 0.81, 0.7, 0.58, 0.44, 0.31];
  const rows = autresDemo().slice(0, f.length).map((n, i) => ({ pseudo: n, metres: Math.round(base * f[i]) }));
  rows.push({ pseudo: getPseudo() || "toi", metres: Math.floor(metres) });
  const moi = getPseudo() || "toi";
  return rows.sort((a, b) => b.metres - a.metres || (a.pseudo === moi ? -1 : b.pseudo === moi ? 1 : 0));
}
// Boost de ligue : { potes: [pseudos], mult }.
let boost = { potes: [], mult: 1 };
export function getBoost() { return boost; }
function calculerBoost(potes) {
  const C = window.CONFIG;
  const n = Math.min(potes.length, C.boostLigueMaxPotes || 20);
  boost = { potes, mult: Math.round((1 + n * (C.boostLigueParPote || 0.1)) * 100) / 100 };
  afficherBoost();
  majBonusLigue();
}
// Le bonus de ligue sur l'écran « Ma ligue », au-dessus d'Inviter : le
// pourcentage acquis en gros, la règle en une phrase. Les pourcentages de la
// règle (ici et sur la carte « Joue avec tes potes ») viennent de config.js.
let bonusAffiche = null;
function majBonusLigue() {
  const pct = Math.round((window.CONFIG.boostLigueParPote || 0.1) * 100);
  document.querySelectorAll(".pct-pote").forEach((e) => { e.textContent = String(pct); });
  document.querySelectorAll(".pct-cinq").forEach((e) => { e.textContent = String(pct * 5); });
  const el = $("ligue-bonus-val");
  if (!el) return;
  const v = Math.round((boost.mult - 1) * 100);
  el.textContent = `+${v}\u00a0%`;
  if (bonusAffiche !== null && v > bonusAffiche) { el.classList.remove("pop"); void el.offsetWidth; el.classList.add("pop"); }
  bonusAffiche = v;
}
function afficherBoost() {
  const el = $("boost-ligue");
  if (!el) return;
  // Sans base Supabase, pas de ligue : le boost ne peut compter personne
  // (sauf en ligue démo).
  // ⚠️ Retiré de l'écran du cycliste le 15 novembre 2026 (« juste, les gens
  // font leur cycliste ») : la règle s'explique sur la carte « Joue avec tes
  // potes » au lancement. Le calcul du boost, lui, ne change pas.
  el.classList.add("hidden");
  return;
  const C = window.CONFIG, pct = Math.round((C.boostLigueParPote || 0.1) * 100);
  const n = ligue && !ligue.enAttente ? ligue.membres.filter((m) => m.nom !== getPseudo()).length : 0;
  // Explication en deux lignes, la plus simple possible : le chiffre, puis la règle.
  el.innerHTML = "";
  const titre = document.createElement("b");
  // En POURCENTAGE : « +60 % » se lit mieux qu'un multiplicateur « ×1,6 ».
  titre.textContent = `TES POINTS +${Math.round((boost.mult - 1) * 100)} %`;
  const ligne1 = document.createElement("span");
  ligne1.textContent = n ? ` · ${n} pote${n > 1 ? "s" : ""} dans ta ligue` : "";
  const regle = document.createElement("small");
  regle.textContent = `+${pct} % par pote qui joue · Inviter →`;
  el.append(titre, ligne1, regle);
}
async function rafraichirBoost() {
  if (demo) { calculerBoost(autresDemo()); return; }
  if (!ligue || ligue.enAttente || !net.estConfigure()) { calculerBoost([]); return; }
  const p = await net.potesActifs(ligue.code, getPseudo());
  if (p) calculerBoost(p);
}

// Deux places pour les messages : sans ligue, sous le champ du code
// (erreurs) ; avec une ligue, le bandeau jaune SOUS le code.
let statutLigue = "";
const MSG_CREEE = "Ta ligue est créée.";
function ligueMessage(txt) {
  if (ligue) { statutLigue = txt || ""; ligueMsg.classList.add("hidden"); majStatut(); return; }
  ligueMsg.textContent = txt || ""; ligueMsg.classList.toggle("hidden", !txt);
}
function majStatut() {
  const el = $("ligue-statut");
  if (!el) return;
  const autres = ligue ? ligue.membres.filter((m) => m.nom !== getPseudo()) : [];
  const t = !ligue || ligue.enAttente ? "" : statutLigue || (autres.length === 0 ? MSG_CREEE : "");
  el.textContent = t; el.classList.toggle("hidden", !t);
}
// Le peloton compte au moins 4 cyclistes : des bots « Bot 1 », « Bot 2 »,
// « Bot 3 », remplacés au fur et à mesure par les vrais membres qui arrivent.
// Mêmes noms dans le jeu (friends.js).
export const BOTS_LIGUE = 3;
let pelotonAffiche = new Set();
function afficherLigue() {
  majLigueFin();
  if (!ligueDispo()) { ligueBloc.classList.add("hidden"); return; }
  ligueBloc.classList.remove("hidden");
  ligueSans.classList.toggle("hidden", !!ligue);
  ligueAvec.classList.toggle("hidden", !ligue);
  ligueQuitter.classList.toggle("hidden", !ligue);
  const suivant = $("step2-next");
  // Hiérarchie : sans ligue → CRÉER en rouge, « Jouer sans ligue » en petit ;
  // dans une ligue → INVITER est le seul bouton rouge, même quand des potes
  // sont déjà là (deux rouges, et l'œil part sur JOUER). En attente d'une
  // invitation (Inviter caché), JOUER reprend le rouge.
  const autres = ligue ? ligue.membres.filter((m) => m.nom !== getPseudo()) : [];
  const attente = !!ligue && !!ligue.enAttente;
  suivant.textContent = ligue ? "Jouer" : "Jouer sans ligue";
  suivant.classList.toggle("btn-primary", attente);
  suivant.classList.toggle("btn-secondary", !attente);
  suivant.classList.toggle("btn-petit", !ligue);
  if (!ligue) {
    pelotonAffiche = new Set(); statutLigue = "";
    majConcoursMenu();
    return;
  }
  const cle = cleLigue();
  ligueCodeEl.textContent = cle || "…";
  ligueCodeEl.style.fontSize = cle.length > 11 ? "18px" : cle.length > 7 ? "24px" : "";
  $("ligue-titre").textContent = ligue.demo ? "Ma ligue" : ligue.nom || (attente ? "La ligue de tes potes" : ligue.code.toLowerCase());
  const lienEl = $("ligue-lien");
  // Le lien reste dans la page (lecteurs d'écran, tests) mais ne s'affiche plus :
  // le code en gros et « Inviter tes potes » suffisent (21 novembre 2026, « trop de texte »).
  if (lienEl) { lienEl.textContent = cle ? lienCourt(cle) : ""; lienEl.classList.add("hidden"); }
  liguePartager.classList.toggle("hidden", !!ligue.enAttente);
  const bonusEl = $("ligue-bonus");
  if (bonusEl) bonusEl.classList.toggle("hidden", !!ligue.enAttente);
  majBonusLigue();
  const ul = $("ligue-peloton");
  ul.textContent = "";
  const slots = [{ nom: getPseudo() || "toi", cls: "moi" }].concat(autres.map((m) => ({ nom: m.nom, cls: "" })));
  for (let k = autres.length + 1; k <= BOTS_LIGUE; k++) slots.push({ nom: `bot ${k}`, cls: "bot" });
  const vus = new Set();
  slots.forEach((sl) => {
    const li = document.createElement("li");
    li.className = sl.cls + (sl.cls === "" && pelotonAffiche.size && !pelotonAffiche.has(sl.nom) ? " nouveau" : "");
    li.textContent = sl.cls === "bot" ? sl.nom.replace("bot", "Bot") : `@${sl.nom}`;
    ul.appendChild(li); vus.add(sl.nom);
  });
  pelotonAffiche = vus;
  ligueMembresEl.textContent = ligue.enAttente ? "Tu en fais partie." : "";
  ligueMembresEl.classList.toggle("hidden", !ligueMembresEl.textContent);
  majStatut();
  majArrivees();
  majConcoursMenu();
}
function ligueDispo() { return (net.estConfigure() || demo) && !enBeta(); }
function memoriserLigue() { if (ligue) lsSet(CLE_LIGUE, JSON.stringify(ligue)); else { try { localStorage.removeItem(CLE_LIGUE); } catch (e) { /* rien */ } } }
function appliquerNomsLigue() {
  const moi = getPseudo();
  friends.setNomsLigue(ligue && !ligue.enAttente ? ligue.membres.filter((m) => m.nom !== moi) : null);
}
let erreurLigue = null; // la dernière erreur de la base, pour l'écran de fin
async function rejoindre(code, creer = false) {
  const pseudo = getPseudo();
  if (!pseudo) { ligueMessage("Écris ton pseudo d'abord."); pseudoInput.focus(); return false; }
  code = net.normaliserCode(code);
  if (code.length < 3) { ligueMessage(creer ? "Nom de ligue trop court : 3 lettres minimum." : "Écris le code envoyé par ton pote."); return false; }
  if (demo) {
    // Démo : créer = une ligue où l'on est seul ; rejoindre = la ligue démo pleine.
    ligue = { code, membres: creer ? [{ nom: pseudo, skin: null }] : DEMO.noms.map((nom) => ({ nom, skin: null })), demo: true };
    memoriserLigue(); appliquerNomsLigue(); afficherLigue(); ligueMessage(creer ? MSG_CREEE : ""); rafraichirBoost();
    return true;
  }
  ligueMessage("…");
  const invitation = !!(ligue && ligue.enAttente);
  // Ce téléphone se souvient-il d'être DÉJÀ dans cette ligue ? Si oui, un
  // pseudo déjà présent, c'est le sien ; sinon c'est peut-être un homonyme.
  const dejaDedans = !!(ligue && (ligue.code === code || ligue.secret === code) && !ligue.enAttente);
  const nomEl = $("ligue-nom");
  const r = creer ? await net.creerLigue(code, pseudo, getSkin(), nomEl ? nomEl.value : "") : await net.rejoindreLigue(code, pseudo, getSkin(), dejaDedans);
  erreurLigue = r.erreur || null;
  if (r.erreur) {
    const texte = r.erreur === "pris" ? `Le nom « ${(nomEl && nomEl.value.trim()) || code.toLowerCase()} » est déjà pris. Change-le ou ajoute un chiffre.` : r.erreur === "complete" ? `Cette ligue est complète (${r.plafond || net.LIGUE_MAX} max).` : r.erreur === "fermee" ? MSG_FERMEE : r.erreur === "inexistante" ? "Ce code n'existe pas : demande le lien à un pote." : r.erreur === "vague" ? `${window.CONFIG.liguesParVague || 5} ligues sont déjà en course cette semaine. La tienne démarre lundi : réessaie à ce moment-là.` : "Pas de réseau, réessaie.";
    if (ligue && ligue.enAttente) rendreLigueAvant();
    ligueMessage(texte);
    return false;
  }
  code = r.code; ligueAvant = null;
  ligue = { code, secret: r.secret, ouverte: r.ouverte, membres: r.membres, nom: r.nom || (creer && nomEl ? nomEl.value.trim() : null) || null };
  // La ligue porte le nom du village : on le garde aussi comme village du joueur.
  if (creer && nomEl && nomEl.value.trim() && !getVille()) { villeInput.value = nomEl.value.trim().slice(0, 24); lsSet(CLE_VILLE, getVille()); }
  if (creer && nomEl) { nomEl.value = ""; majApercuNom(); }
  memoriserLigue(); appliquerNomsLigue(); afficherLigue(); appliquerModeBeta();
  // Un « tom » était déjà là : si ce n'est pas lui, leurs deux scores vont se
  // confondre en un seul (une ligne par pseudo au classement). On le dit.
  ligueMessage(r.homonyme ? `Un « ${pseudo} » est déjà dans cette ligue. Si ce n'est pas toi, prends un autre pseudo : sinon vos deux scores n'en feront qu'un.` : creer ? MSG_CREEE : "");
  rafraichirBoost();
  if (invitation) net.evenement("invitation_acceptee", { pseudo, ligue: code, source: getSource() });
  return true;
}
// Une invitation qui échoue ne fait pas perdre la ligue où l'on était déjà.
function rendreLigueAvant() {
  ligue = ligueAvant; ligueAvant = null;
  memoriserLigue(); appliquerNomsLigue(); afficherLigue(); rafraichirBoost();
}
// Au démarrage : l'invitation du lien (?ligue=secret) prend son vrai nom et son
// vrai code ; une ligue où l'on est déjà récupère son secret (membres d'avant
// la fermeture, ou secret changé après une exclusion). Sans réseau, rien ne bouge.
async function lireLigue() {
  const l = ligue;
  if (!l || demo || !net.estConfigure()) return;
  const attente = !!l.enAttente;
  let r = await net.lireInvitation(attente ? l.secret : l.code);
  // Membre d'avant la fermeture dont le téléphone n'est pas encore connu.
  if (!attente && r && r.erreur === "fermee" && !l.secret && getPseudo()) r = await net.rejoindreLigue(l.code, getPseudo(), getSkin(), true);
  if (!r || ligue !== l) return; // pas de réseau, ou il a changé de ligue entre-temps
  if (r.erreur) {
    if (r.erreur !== "fermee" && !(attente && r.erreur === "inexistante")) return;
    if (!attente) ligueAvant = null;
    rendreLigueAvant();
    ligueMessage(attente && r.erreur === "inexistante" ? "Ce lien d'invitation n'existe pas : redemande-le à ton pote." : MSG_FERMEE);
    return;
  }
  if (attente && ligueAvant && ligueAvant.code === r.code) { ligue = ligueAvant; ligueAvant = null; }
  Object.assign(ligue, { code: r.code, secret: r.secret, ouverte: !!r.ouverte, nom: r.nom || ligue.nom || null });
  if (!ligue.enAttente) memoriserLigue();
  afficherLigue();
}
// Le lien d'invitation porte le SECRET en minuscules (?ligue=k7m2p9xa) ; le jeu
// le remet en capitales à l'arrivée.
function lienLigue(code) { return `${window.CONFIG.lienJeu || location.origin + location.pathname}?ligue=${String(code).toLowerCase()}`; }
function lienCourt(code) { return lienLigue(code).replace(/^https?:\/\//, ""); }
// Nom de ligue → code. Rien de tapé : un code au hasard, comme avant.
function codeACreer() {
  const nomEl = $("ligue-nom");
  const brut = nomEl ? nomEl.value.trim() : "";
  return brut ? net.codeDepuisNom(brut) : net.genererCode();
}
// Sous le champ du nom : le lien que ce nom donnera, en direct.
function majApercuNom() {
  const el = $("ligue-nom-apercu"), nomEl = $("ligue-nom");
  if (!el || !nomEl) return;
  const code = net.codeDepuisNom(nomEl.value);
  el.textContent = "";
  if (!nomEl.value.trim()) { el.textContent = ""; return; }
  if (code.length < 3) { el.textContent = "3 lettres minimum."; return; }
  // Plus de lien affiché sous le champ (21 novembre 2026, « pas très beau ») :
  // on crée la ligue, puis on invite. Le code reste lisible par les tests.
  el.dataset.code = code;
}

// --- LE CONCOURS -----------------------------------------------------------------
// LA RÈGLE : score au général = ton record + une commission sur le record de
// chaque pote de ta ligue. À la clôture, le PREMIER du général l'emporte :
// il fait son morceau avec PMC et ses potes. Tout est calculé par la base
// (vue `concours_joueurs`) : le jeu ne voit que son propre score.
let concoursInfo = null;      // { debut, fin, plafond_score } — lu une fois

// « 9 jours », « 6 heures », « 12 min » : l'unité qui reste lisible d'un coup
// d'œil. Jamais un compte à rebours à la seconde — ça ne se lit pas, et ça
// obligerait à repeindre l'écran en permanence.
function formaterRestant(ms) {
  if (ms === null) return null;
  if (ms <= 0) return "Concours terminé";
  const jours = Math.floor(ms / 86400000);
  if (jours >= 2) return `${jours} jours restants`;
  const heures = Math.floor(ms / 3600000);
  if (heures >= 2) return `${heures} heures restantes`;
  return `${Math.max(1, Math.round(ms / 60000))} min restantes`;
}
function tempsRestant() { return formaterRestant(net.restantMs(concoursInfo)); }

async function chargerConcours() {
  concoursInfo = await net.concours();
  majConcoursMenu();
}
// Sous le peloton, dans « Ma ligue » : la règle, puis le temps qui reste.
function majConcoursMenu() {
  const el = $("ligue-concours");
  if (!el) return;
  const t = tempsRestant();
  if (!t || !ligue || ligue.enAttente || demo) { el.classList.add("hidden"); return; }
  el.textContent = "";
  const b = document.createElement("b");
  b.textContent = t;
  el.append("Clôture : ", b);
  el.classList.remove("hidden");
}

function commissionPct() {
  const t = concoursInfo && concoursInfo.commission != null ? Number(concoursInfo.commission) : window.CONFIG.commissionParPote;
  return Math.round((t || 0.1) * 100);
}
function formaterRang(n) { return n === 1 ? "1er" : `${n}e`; }
function lignePotes(n) { return `${n} pote${n > 1 ? "s" : ""}`; }

// Sur l'écran de fin : LE classement, rien d'autre (21 novembre 2026 : « trop
// d'informations […] tu mets le classement et tu encadres toi »). Les trois
// premiers du général, puis ta ligne à ton vrai rang si tu es plus loin. Un
// ÉCLAIR à côté d'un total dit « bonus de potes » ; on le touche pour le détail.
const ECLAIR_SVG = '<svg viewBox="0 0 10 13" aria-hidden="true"><path d="M6.2.6 1 7.4h3.2L3.6 12.4 9 5.4H5.6z" fill="#ffcf2e" stroke="#0d0d10" stroke-width="1" stroke-linejoin="round"/></svg>';
function ligneRang(r, moiPseudo) {
  const li = document.createElement("li");
  if (r.pseudo === moiPseudo) li.className = "moi";
  const rang = document.createElement("span"); rang.className = "rang";
  if (Number(r.rang) === 1) rang.innerHTML = COURONNE_SVG; else rang.textContent = `${r.rang}`;
  const nom = document.createElement("span"); nom.className = "nom"; nom.textContent = `@${r.pseudo}`;
  li.append(rang, nom);
  if (Number(r.commission) > 0 && Number(r.potes) > 0) {
    const e = document.createElement("button");
    e.type = "button"; e.className = "eclair";
    e.setAttribute("aria-label", `Bonus : ${lignePotes(r.potes)}`);
    e.innerHTML = ECLAIR_SVG;
    e.append(`${r.potes}`);
    e.addEventListener("click", () => ouvrirBonus(r, r.pseudo === moiPseudo));
    li.append(e);
  }
  const m = document.createElement("span"); m.className = "m"; m.textContent = pts(r.total);
  li.append(m);
  return li;
}
let bonusRetour = null;
function ouvrirBonus(r, moi) {
  bonusRetour = document.activeElement;
  $("bonus-titre").textContent = `Bonus +${pts(r.commission)}`;
  $("bonus-texte").textContent = moi
    ? `Bonus de points : tu as ${lignePotes(r.potes)} dans ta ligue. Plus tu en invites, plus il monte.`
    : `Bonus de points : @${r.pseudo} a invité ${lignePotes(r.potes)} dans sa ligue. Invite les tiens, tu auras le même.`;
  $("bonus-pop").classList.remove("hidden");
  $("bonus-fermer").focus();
}
function fermerBonus() {
  if ($("bonus-pop").classList.contains("hidden")) return;
  $("bonus-pop").classList.add("hidden");
  if (bonusRetour && bonusRetour.focus) bonusRetour.focus();
}
async function afficherConcours() {
  const bloc = $("end-concours");
  if (!bloc) return;
  bloc.classList.add("hidden");
  if (demo || !net.estConfigure()) return;
  const moi = await net.maPlace(getPseudo());
  if (!moi) return;
  const haut = (await net.classementGeneral(3)) || [];
  const liste = $("end-top");
  liste.textContent = "";
  for (const r of haut) liste.appendChild(ligneRang(r, moi.pseudo));
  if (!haut.some((r) => r.pseudo === moi.pseudo)) {
    if (Number(moi.rang) > haut.length + 1) { const t = document.createElement("li"); t.className = "ecart"; t.setAttribute("aria-hidden", "true"); liste.appendChild(t); }
    liste.appendChild(ligneRang(moi, moi.pseudo));
  }
  bloc.classList.remove("hidden");
  annoncer(`Classement général : ${formaterRang(moi.rang)} sur ${moi.classes}, avec ${pts(moi.total)}.`);
}

// --- Tiroir des classements ------------------------------------------------------
// Trois vues : le général (celui du lot), les joueurs de ta ligue, les ligues
// entre elles (pour l'honneur).
const classementSheet = $("classement-sheet");
let classementVue = "general";
let classementJeton = 0; // un changement d'onglet rapide : seule la dernière réponse s'affiche
function ouvrirClassement() {
  suivi("classement_vu", { vue: classementVue });
  classementSheet.classList.add("visible");
  classementSheet.setAttribute("aria-hidden", "false");
  remplirClassement();
}
function fermerClassement() {
  classementSheet.classList.remove("visible");
  classementSheet.setAttribute("aria-hidden", "true");
}
function regleClassement(vue) {
  const C = window.CONFIG;
  if (vue === "general") return `Ton record + ${commissionPct()}\u00a0% de celui de chaque pote. Le premier gagne ${C.concoursLot || "le morceau"}. `;
  if (vue === "ligue") return "";
  return "Pour l'honneur : le morceau se joue au général. ";
}
function ligneJoueur(r, position, moiPseudo, sousTitre) {
  const li = document.createElement("li");
  if (r.pseudo === moiPseudo) li.classList.add("moi");
  const rang = document.createElement("span"); rang.className = "rang"; rang.textContent = `${position}`;
  const nom = document.createElement("span"); nom.className = "nom"; nom.textContent = `@${r.pseudo}`;
  const sous = document.createElement("small");
  const calcul = Number(r.commission) > 0 ? `${pts(r.metres)} + ${pts(r.commission)}` : "";
  sous.textContent = sousTitre || calcul; // une seule information sous le pseudo
  if (sous.textContent) nom.appendChild(sous);
  const m = document.createElement("span"); m.className = "m"; m.textContent = pts(r.total);
  li.append(rang, nom, m);
  return li;
}
async function remplirClassement() {
  const jeton = ++classementJeton;
  const liste = $("classement-liste"), vide = $("classement-vide"), regle = $("classement-regle");
  const monCode = ligue && !ligue.enAttente && !demo ? ligue.code : null, monPseudo = getPseudo();
  const ongletLigue = $("classement-onglets").querySelector('[data-vue="ligue"]');
  ongletLigue.classList.toggle("hidden", !monCode);
  if (classementVue === "ligue" && !monCode) classementVue = "general";
  const vue = classementVue;
  for (const b of $("classement-onglets").children) b.classList.toggle("actif", b.dataset.vue === vue);
  regle.textContent = regleClassement(vue);
  if (window.CONFIG.reglementUrl) {
    const a = document.createElement("a");
    a.href = window.CONFIG.reglementUrl; a.target = "_blank"; a.rel = "noopener";
    a.textContent = "Règlement";
    regle.appendChild(a);
  }
  liste.textContent = "";
  vide.classList.add("hidden");
  const rows = vue === "general" ? await net.classementGeneral(100) : vue === "ligue" ? await net.joueursDeLigue(monCode) : await net.classementLigues();
  if (jeton !== classementJeton) return; // un autre onglet a été ouvert entre-temps
  if (!rows || !rows.length) { vide.classList.remove("hidden"); return; }
  if (vue === "ligues") {
    rows.slice(0, 100).forEach((r, i) => {
      const li = document.createElement("li");
      if (r.code === monCode) li.classList.add("moi");
      const rang = document.createElement("span"); rang.className = "rang"; rang.textContent = `${i + 1}`;
      const nom = document.createElement("span"); nom.className = "nom"; nom.textContent = r.nom || r.code;
      const sous = document.createElement("small");
      sous.textContent = `${r.joueurs} joueur${r.joueurs > 1 ? "s" : ""}`;
      nom.appendChild(sous);
      const m = document.createElement("span"); m.className = "m"; m.textContent = pts(r.total);
      li.append(rang, nom, m);
      liste.appendChild(li);
    });
    return;
  }
  rows.forEach((r, i) => {
    const li = ligneJoueur(r, vue === "general" ? r.rang : i + 1, monPseudo, vue === "general" ? (r.nom || "Sans ligue") : "");
    if (vue === "general" && r.rang === 1) li.classList.add("podium");
    liste.appendChild(li);
    if (vue === "general" && r.rang === 1 && rows.length > 1) {
      const sep = document.createElement("li");
      sep.className = "coupure";
      sep.textContent = "Le premier gagne le morceau";
      liste.appendChild(sep);
    }
  });
  // Au-delà du haut du classement : ta ligne quand même, avec ton vrai rang.
  if (vue === "general" && monPseudo && !rows.some((r) => r.pseudo === monPseudo)) {
    const moi = await net.maPlace(monPseudo);
    if (moi && jeton === classementJeton) liste.appendChild(ligneJoueur(moi, moi.rang, monPseudo, moi.nom || "Sans ligue"));
  }
}
function initClassement() {
  const voir = $("end-concours-voir");
  if (voir) voir.addEventListener("click", ouvrirClassement);
  for (const b of $("classement-onglets").children) {
    b.addEventListener("click", () => { classementVue = b.dataset.vue; suivi("classement_vu", { vue: classementVue }); remplirClassement(); });
  }
  $("classement-fermer").addEventListener("click", fermerClassement);
  $("bonus-fermer").addEventListener("click", fermerBonus);
  $("bonus-pop").addEventListener("click", (e) => { if (e.target.id === "bonus-pop") fermerBonus(); });
  window.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("bonus-pop").classList.contains("hidden")) { e.stopImmediatePropagation(); fermerBonus(); } }, true);
  $("classement-veil").addEventListener("click", fermerClassement);
}

// --- « @x a rejoint ta ligue » --------------------------------------------------
// Récompense l'invitant : sans ça, inviter ne se voit jamais. Mémorisé PAR
// ligue, et la première fois qu'on regarde une ligue on ne crie pas que tout le
// monde vient d'arriver.
const CLE_VUS = "jp2LigueVus";
function majArrivees() {
  const el = $("ligue-arrivees");
  if (!el) return;
  if (!ligue || ligue.enAttente) { el.classList.add("hidden"); return; }
  const moi = getPseudo();
  const noms = ligue.membres.map((m) => m.nom).filter((n) => n !== moi);
  let vus = null;
  try { const j = JSON.parse(lsGet(CLE_VUS) || "null"); if (j && j.code === ligue.code && Array.isArray(j.noms)) vus = j.noms; } catch (e) { vus = null; }
  lsSet(CLE_VUS, JSON.stringify({ code: ligue.code, noms }));
  const nouveaux = vus ? noms.filter((n) => !vus.includes(n)) : [];
  if (!nouveaux.length) { el.classList.add("hidden"); return; }
  el.textContent = nouveaux.length === 1
    ? `@${nouveaux[0]} a rejoint ta ligue !`
    : `${nouveaux.length} potes ont rejoint ta ligue !`;
  el.classList.remove("hidden");
}

// --- Partage --------------------------------------------------------------------
// ⚠️ Dans certains navigateurs INTÉGRÉS (Instagram…), le partage natif manque
// ou échoue, et l'API presse-papiers y est refusée aussi — un repli sur elle
// seule ne fait rien du tout. Donc : le partage natif d'abord, partout où il
// existe (il marche dans Instagram sur iPhone) ; s'il manque ou échoue, un
// tiroir maison. Le lien y est AFFICHÉ et sélectionnable — la seule voie qui
// marche partout —, avec un bouton copier et des raccourcis WhatsApp /
// Messages / Snapchat. NAVIGATEUR_INTEGRE ne sert qu'au suivi (événements).
const UA = navigator.userAgent || "";
const NAVIGATEUR_INTEGRE = /Instagram|FBAN|FBAV|FB_IAB|FBIOS|Messenger|Snapchat|TikTok|musical_ly|Bytedance|\bLine\/|LinkedInApp|Pinterest|Twitter/i.test(UA);
const DANS_INSTAGRAM = /Instagram/i.test(UA);
// D'où vient CETTE visite : l'appli dont le navigateur intégré est ouvert, le
// site d'avant (son nom seulement, jamais la page), l'étiquette ?src= du lien.
const APPLIS = [["instagram", /Instagram/i], ["tiktok", /TikTok|musical_ly|Bytedance/i], ["snapchat", /Snapchat/i], ["messenger", /Messenger/i], ["facebook", /FBAN|FBAV|FB_IAB|FBIOS/i]];
const PARAMS_ARRIVEE = new URLSearchParams(location.search); // lu avant que ?ligue= soit retiré de l'adresse
function provenance() {
  let referent = null;
  try { referent = document.referrer ? new URL(document.referrer).hostname.slice(0, 80) || null : null; } catch (e) { /* adresse illisible */ }
  const appli = APPLIS.find(([, motif]) => motif.test(UA));
  return { appli: appli ? appli[0] : NAVIGATEUR_INTEGRE ? "autre" : null, referent, lien: (PARAMS_ARRIVEE.get("src") || "").slice(0, 32) || null, invite: PARAMS_ARRIVEE.has("ligue") };
}
const IOS = /iPhone|iPad|iPod/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1);
// Copie fiable : execCommand d'abord, DANS le geste (webviews et Safari
// l'acceptent là où l'API presse-papiers est refusée), l'API ensuite.
function copierTexte(t) {
  let ok = false;
  try {
    const ta = document.createElement("textarea");
    ta.value = t;
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;top:0;left:0;width:2px;height:2px;opacity:0;border:0;padding:0;margin:0;font-size:16px";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, t.length);
    ok = document.execCommand("copy");
    ta.remove();
    const sel = window.getSelection && window.getSelection();
    if (sel) sel.removeAllRanges();
  } catch (e) { ok = false; }
  if (!ok && navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t).then(() => true, () => false);
  return Promise.resolve(ok);
}
// Le MESSAGE d'invitation : ce qu'on écrit à son pote. Le ton est celui du
// morceau — on dit à ses potes qu'on les aime sans le dire. Celui qui s'ouvre
// par défaut est tiré de la variante A/B du joueur ; il peut en choisir un
// autre, et c'est le message RÉELLEMENT envoyé qui est mesuré.
const CLE_MSG = "jp2Msg";
function messagesInvitation() {
  const l = window.CONFIG.messagesInvitation;
  return Array.isArray(l) ? l.filter((m) => m && m.id && m.texte) : [];
}
let messageChoisi = null;
function messageDefaut() {
  const liste = messagesInvitation();
  if (!liste.length) return null;
  const garde = lsGet(CLE_MSG);
  if (garde && liste.some((m) => m.id === garde)) return garde;
  const v = net.variante("invitation");
  return liste.some((m) => m.id === v) ? v : liste[0].id;
}
function texteMessage() {
  const liste = messagesInvitation();
  const m = liste.find((x) => x.id === messageChoisi);
  return m ? m.texte : null;
}
function construireMessages(avecLigue) {
  const sel = $("partage-select");
  if (!sel) return;
  const liste = avecLigue ? messagesInvitation() : [];
  sel.textContent = "";
  sel.classList.toggle("hidden", !liste.length);
  liste.forEach((m) => {
    const o = document.createElement("option");
    o.value = m.id; o.textContent = m.texte; o.selected = m.id === messageChoisi;
    sel.appendChild(o);
  });
  sel.onchange = () => {
    const m = liste.find((x) => x.id === sel.value);
    if (!m) return;
    messageChoisi = m.id;
    lsSet(CLE_MSG, m.id);
    if (partageEtat) { partageEtat.texte = avecNomLigue(m.texte); appliquerPartage(); }
  };
}

// « …rejoins ma ligue. Ligue « les gamers » : https://…?ligue=lesgamers »
function avecNomLigue(t) {
  if (!ligue || ligue.enAttente || demo || !ligue.code) return t;
  return `${t} Ligue « ${ligue.nom || ligue.code.toLowerCase()} » :`;
}
const partageSheet = $("partage-sheet"), partageHint = $("partage-hint"), partageCopier = $("partage-copier");
let partageEtat = null;
// Le lien et les trois applis se recalculent dès que le message change.
function appliquerPartage() {
  if (!partageEtat) return;
  const { texte, url } = partageEtat;
  partageEtat.message = `${texte} ${url}`;
  $("partage-lien").textContent = url;
  $("partage-whatsapp").href = `https://wa.me/?text=${encodeURIComponent(partageEtat.message)}`;
  // iOS veut « sms:&body= », Android « sms:?body= ».
  $("partage-sms").href = `sms:${IOS ? "&" : "?"}body=${encodeURIComponent(partageEtat.message)}`;
  $("partage-snap").href = `https://www.snapchat.com/scan?attachmentUrl=${encodeURIComponent(url)}`;
}
function ouvrirPartage(texte, url) {
  partageEtat = { texte, url, message: `${texte} ${url}` };
  appliquerPartage();
  $("partage-plus").classList.toggle("hidden", !navigator.share);
  partageHint.classList.add("hidden");
  $("partage-lien").classList.add("hidden");
  partageCopier.textContent = "Copier le lien";
  partageCopier.classList.remove("fait");
  partageSheet.classList.add("visible");
  partageSheet.setAttribute("aria-hidden", "false");
}
function fermerPartage() {
  partageSheet.classList.remove("visible");
  partageSheet.setAttribute("aria-hidden", "true");
}
function partageFait(via) {
  net.evenement("invitation_envoyee", { pseudo: getPseudo() || null, ligue: ligue ? ligue.code : null, source: getSource(), details: { via, message: messageChoisi, integre: NAVIGATEUR_INTEGRE, depuis: ou() } });
  // Démo : les potes fictifs n'arrivent qu'une fois le lien vraiment parti.
  if (demo) simulerArrivees();
}
function copierLienPartage(via) {
  if (!partageEtat) return;
  copierTexte(partageEtat.message).then((ok) => {
    partageHint.classList.remove("hidden");
    partageHint.classList.toggle("echec", !ok);
    partageHint.textContent = ok
      ? (via === "insta" ? "Copié. Colle-le dans Instagram." : via === "tiktok" ? "Copié. Colle-le dans TikTok." : "Copié.")
      : "Copie bloquée : appuie longuement sur le lien, puis Copier.";
    $("partage-lien").classList.toggle("hidden", ok);
    const ico = via === "insta" || via === "tiktok" ? $(`partage-${via}`) : null;
    if (ok && ico) { ico.classList.add("fait"); setTimeout(() => ico.classList.remove("fait"), 1600); }
    if (ok) { partageCopier.textContent = "Lien copié ✓"; partageCopier.classList.add("fait"); }
    partageFait(via);
  });
}
function initPartage() {
  partageCopier.addEventListener("click", () => copierLienPartage("copie"));
  $("partage-insta").addEventListener("click", () => copierLienPartage("insta"));
  $("partage-tiktok").addEventListener("click", () => copierLienPartage("tiktok"));
  $("partage-whatsapp").addEventListener("click", () => partageFait("whatsapp"));
  $("partage-sms").addEventListener("click", () => partageFait("sms"));
  $("partage-snap").addEventListener("click", () => partageFait("snapchat"));
  $("partage-plus").addEventListener("click", () => {
    if (!partageEtat || !navigator.share) return;
    navigator.share({ title: "J'ai un pote", text: partageEtat.texte, url: partageEtat.url }).then(() => partageFait("natif"), () => { /* annulé */ });
  });
  $("partage-fermer").addEventListener("click", fermerPartage);
  $("partage-veil").addEventListener("click", fermerPartage);
}
// `texteSansLigue` : sans VRAIE ligue (aucune, en attente, ou démo — elle
// n'existe nulle part), on partage le JEU, sans code. ⚠️ Sans ça, l'écran de
// fin enverrait « …?ligue= » avec un code vide à tous ceux qui n'ont pas de
// ligue (donc à tout le monde tant que la base n'est pas en place).
async function partagerLigue(texte, texteSansLigue = "Viens jouer à « J'ai un pote », le jeu de PMC : plus on est de potes, plus on marque") {
  suivi("partage_ouvert", { depuis: ou() });
  // Secret pas encore reçu (réseau lent au démarrage) : on le redemande. Sans
  // lui, le lien ne ferait entrer personne : on partage alors le jeu tout court.
  if (ligue && !ligue.enAttente && !demo && !cleLigue()) await lireLigue();
  const vraie = !!(ligue && !ligue.enAttente && !demo && cleLigue());
  const code = vraie ? ligue.code : "";
  const url = vraie ? lienLigue(cleLigue()) : `${window.CONFIG.lienJeu || location.origin + location.pathname}?src=partage`; // avec une ligue, ?ligue= dit déjà que c'est une invitation
  messageChoisi = vraie ? messageDefaut() : null;
  const perso = vraie ? texteMessage() : null;
  const msg = vraie ? avecNomLigue(perso || texte) : texteSansLigue;
  construireMessages(vraie);
  net.evenement("invitation_ouverte", { pseudo: getPseudo() || null, ligue: code || null, source: getSource(), details: { integre: NAVIGATEUR_INTEGRE } });
  // Le partage natif du téléphone d'abord, partout où il existe — y compris
  // dans Instagram sur iPhone. Le tiroir maison ne sert que s'il manque
  // (navigateur d'Instagram sur Android, par exemple) ou s'il échoue.
  if (navigator.share) {
    try { await navigator.share({ title: "J'ai un pote", text: msg, url }); partageFait("natif"); return; }
    catch (e) { if (e && e.name === "AbortError") return; /* sinon : le tiroir */ }
  }
  ouvrirPartage(msg, url);
}
// @pmc.mp3 : dans le navigateur d'Instagram, un lien https vers le profil
// s'ouvre DANS ce navigateur (version web, souvent sans connexion) au lieu de
// l'appli — le schéma instagram:// y ouvre le profil dans l'appli elle-même.
// Partout ailleurs, le lien https (lien
// universel : l'appli s'ouvre si elle est installée).
function lienInstaPmc() {
  const web = window.CONFIG.lienInsta;
  const m = /instagram\.com\/([^/?#]+)/.exec(web || "");
  return DANS_INSTAGRAM && m ? `instagram://user?username=${m[1]}` : web;
}
// Rafraîchit les membres au démarrage d'une course (les potes qui ont
// rejoint depuis apparaissent).
export async function preparerLigue() {
  if (demo) { appliquerNomsLigue(); await rafraichirBoost(); return; }
  if (invitationLue) await invitationLue;
  if (ligue && ligue.enAttente && !getPseudo()) {
    // Invité sans pseudo : il court déjà avec les potes de la ligue, et la
    // rejoint en donnant son pseudo sur l'écran de fin.
    const deja = await net.membres(ligue.code);
    friends.setNomsLigue(deja && deja.length ? deja : null);
    return;
  }
  if (ligue && ligue.enAttente) await rejoindre(ligue.secret);
  else if (ligue && !cleLigue()) await lireLigue();
  if (!ligue) { friends.setNomsLigue(null); return; }
  const membres = await net.membres(ligue.code);
  if (membres) { ligue.membres = membres; memoriserLigue(); }
  appliquerNomsLigue(); afficherLigue();
  await rafraichirBoost();
}
// Le score d'un joueur sans pseudo attend dans le téléphone (la base exige un
// pseudo) : le MEILLEUR de ses courses, envoyé une fois quand il en donne un.
const CLE_SCORE_ATTENTE = "jp2ScoreAttente";
function lireScoreAttente() { try { return JSON.parse(lsGet(CLE_SCORE_ATTENTE) || "null"); } catch (e) { return null; } }
function garderScore(course) {
  const avant = lireScoreAttente();
  if (!avant || course.metres > avant.metres) lsSet(CLE_SCORE_ATTENTE, JSON.stringify(course));
}
async function envoyerScoreAttente() {
  const c = lireScoreAttente();
  if (!c) return;
  try { localStorage.removeItem(CLE_SCORE_ATTENTE); } catch (e) { /* navigation privée */ }
  await finLigue(c.metres, c.potes, c.mode, c.bilan);
}
// Fin de course : envoi du score, puis classement de la ligue sur la carte.
// `bilan` = { graine, trace, scoreMax } (main.js) : la graine de la route et
// la trace du fantôme, envoyée SEULEMENT si la course bat le record de la
// ligue sur cette route.
export async function finLigue(metres, potes, mode = "course", bilan = {}) {
  endLigue.classList.add("hidden");
  if (mode === "sprint") lsSet(CLE_SPRINT, net.jourSprint());
  const code = ligue ? ligue.code : (window.CONFIG.ligueDemo || "PMCMP");
  if (demo && mode !== "sprint") { afficherClassement(ligue.code, classementDemo(metres, bilan.fin)); return; }
  if (!getPseudo()) { garderScore({ metres, potes, mode, bilan }); return; }
  // Sans ligue : le score part sous le code de la ligue de démo, pour que le joueur
  // figure quand même au classement général (la base ne le compte dans aucune ligue).
  if (!ligue && mode !== "sprint") {
    await net.envoyerScore(code, getPseudo(), metres, potes, mode, { graine: bilan.graine, trace: null, duree: bilan.duree });
    await afficherConcours();
    return;
  }
  let trace = null;
  if (mode !== "sprint" && bilan.trace) {
    const avant = await net.classement(ligue.code, bilan.graine);
    const meilleur = avant && avant.length ? Math.max(...avant.map((r) => Number(r.metres) || 0)) : 0;
    if (Math.floor(metres) > meilleur) trace = bilan.trace;
  }
  await net.envoyerScore(code, getPseudo(), metres, potes, mode, { graine: bilan.graine, trace, duree: bilan.duree });
  const endRelais = $("end-relais");
  if (mode === "sprint") {
    // Classement du sprint du jour, toutes ligues confondues.
    const rows = await net.classementSprint(net.jourSprint());
    if (!rows) return;
    endLigueCode.textContent = "Sprint du dimanche";
    endLigueListe.textContent = "";
    const moi = getPseudo();
    rows.slice(0, 10).forEach((r, i) => {
      const li = document.createElement("li");
      if (r.pseudo === moi) li.className = "moi";
      li.innerHTML = `<span class="rang">${i + 1}</span><span class="nom"></span><span class="m">${pts(r.metres)}</span>`;
      li.querySelector(".nom").textContent = `@${r.pseudo}`;
      endLigueListe.appendChild(li);
    });
    endRelais.classList.add("hidden");
    endLigue.classList.remove("hidden");
    return;
  }
  const rows = await net.classement(ligue.code, bilan.graine);
  if (!rows) return;
  const relais = await net.relais(ligue.code);
  const objectif = window.CONFIG.relaisDistance || 30000;
  // Le relais n'est plus affiché sur l'écran de fin : une ligne de plus que
  // personne ne lisait. Il reste calculé (net.relais) pour le jour où il revient.
  void relais; void objectif;
  endRelais.classList.add("hidden");
  afficherClassement(ligue.code, rows);
  await afficherConcours();
}
// Classement de la ligue sur l'écran de fin, avec le rang du joueur en tête
// de carte (« Tu es 1er de ta ligue ! »).
// Le PREMIER de la ligue porte une couronne, dans la course de ses potes et
// sur l'écran de fin. Retenu par ligue : la course suivante le sait d'avance.
// En démo, avant toute course terminée, c'est le premier pote fictif.
const CLE_LEADER = "jp2Leader";
export function getLeader() {
  if (!ligue) return null;
  try { const l = JSON.parse(lsGet(CLE_LEADER) || "null"); if (l && l.code === ligue.code && l.pseudo) return l.pseudo; } catch (e) { /* illisible : on recalcule */ }
  return ligue.demo ? autresDemo()[0] || null : null;
}
function retenirLeader(code, pseudo) { if (pseudo) lsSet(CLE_LEADER, JSON.stringify({ code, pseudo })); }
// Ligue réelle : le classement de SA course (même graine pour tous).
async function rafraichirLeader() {
  if (!ligue || ligue.demo) return;
  const rows = await net.classement(ligue.code, graineLigue(ligue.code));
  if (rows && rows.length) retenirLeader(ligue.code, rows[0].pseudo);
}
const COURONNE_SVG = '<svg class="couronne" viewBox="0 0 16 12" aria-hidden="true"><path d="M1.5 10.5h13l1-8-4.2 3.2L8 1 4.7 5.7.5 2.5z" fill="#ffcf2e" stroke="#0d0d10" stroke-width="1.2" stroke-linejoin="round"/></svg>';
function afficherClassement(code, rows, titre = null) {
  endLigueCode.textContent = titre || (ligue && code === ligue.code && ligue.nom) || code;
  if (!titre && ligue && code === ligue.code && rows.length) retenirLeader(code, rows[0].pseudo);
  endLigueListe.textContent = "";
  const moi = getPseudo() || "toi";
  const rang = rows.findIndex((r) => r.pseudo === moi) + 1;
  const annonce = $("end-rang");
  if (annonce) { annonce.textContent = rang === 1 ? "Tu es 1er de ta ligue !" : rang > 0 ? `Tu es ${rang}e de ta ligue` : ""; annonce.classList.toggle("hidden", !rang); }
  // Ce qui fait relancer : l'écart avec celui qui est juste devant.
  const ecart = $("end-ecart");
  if (ecart) {
    ecart.textContent = "";
    if (rang === 1 && rows.length > 1) ecart.textContent = "La couronne est à toi : tes potes la verront sur toi dans leur course.";
    else if (rang > 1) {
      const devant = rows[rang - 2], manque = Math.max(1, Math.floor(Number(devant.metres)) - Math.floor(Number(rows[rang - 1].metres)) + 1);
      const b1 = document.createElement("b"), b2 = document.createElement("b");
      b1.textContent = pts(manque); b2.textContent = `@${devant.pseudo}`;
      ecart.append("Il te manque ", b1, " pour passer devant ", b2);
    }
    ecart.classList.toggle("hidden", !ecart.textContent);
  }
  rows.slice(0, enBeta() ? 12 : 7).forEach((r, i) => {
    const li = document.createElement("li");
    if (r.pseudo === moi) li.className = "moi";
    const rang = document.createElement("span"); rang.className = "rang";
    if (i === 0) rang.innerHTML = COURONNE_SVG; else rang.textContent = `${i + 1}`;
    const nom = document.createElement("span"); nom.className = "nom"; nom.textContent = `@${r.pseudo}`;
    const m = document.createElement("span"); m.className = "m"; m.textContent = pts(r.metres);
    li.append(rang, nom, m);
    endLigueListe.appendChild(li);
  });
  endLigue.classList.remove("hidden");
}
function initLigue() {
  initPartage();
  initClassement();
  setTimeout(chargerConcours, 0);
  setTimeout(rafraichirLeader, 0);
  afficherBoost();
  rafraichirBoost();
  const b = $("boost-ligue");
  if (b) b.addEventListener("click", () => { if (ligue && !ligue.enAttente) partagerLigue(`Viens jouer 30 s dans ma ligue « J'ai un pote » : ça me booste mes points !`); else if (!enBeta()) setStep(2); });
  try { const j = lsGet(CLE_LIGUE); if (j) ligue = JSON.parse(j); } catch (e) { ligue = null; }
  if (demo && !demoCree) ligue = { code: DEMO.code, membres: DEMO.noms.map((nom) => ({ nom, skin: null })), demo: true };
  try {
    const code = new URLSearchParams(location.search).get("ligue");
    // Le lien d'invitation suffit : la personne fait déjà partie de la ligue,
    // elle n'a plus qu'à écrire son pseudo (l'adhésion part au JOUER).
    if (code) {
      const cle = net.normaliserCode(code);
      if (!ligue || (ligue.code !== cle && ligue.secret !== cle)) { ligueAvant = ligue; ligue = { code: cle, secret: cle, membres: [], enAttente: true }; }
      const url = new URL(location.href); url.searchParams.delete("ligue"); history.replaceState(null, "", url.toString());
    }
  } catch (e) { /* rien */ }
  afficherLigue(); appliquerNomsLigue();
  invitationLue = lireLigue();
  // Le boost compte les potes de la ligue : on le recalcule une fois la ligue lue.
  rafraichirBoost();
  ligueRejoindre.addEventListener("click", () => rejoindre(ligueInput.value));
  ligueCreer.addEventListener("click", () => rejoindre(codeACreer(), true));
  const nomEl = $("ligue-nom");
  if (nomEl) {
    nomEl.addEventListener("input", () => { majApercuNom(); ligueMessage(""); });
    nomEl.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); rejoindre(codeACreer(), true); } });
    ["pointerdown", "touchstart", "touchmove", "mousedown"].forEach((t) => nomEl.addEventListener(t, (e) => e.stopPropagation()));
    majApercuNom();
  }
  ligueQuitter.addEventListener("click", () => { stopperArrivees(); ligue = null; memoriserLigue(); appliquerNomsLigue(); afficherLigue(); appliquerModeBeta(); });
  const copierCode = async () => {
    if (!ligue) return;
    const cle = cleLigue();
    if (!cle) { ligueMessage("Pas de réseau, réessaie."); return; }
    const ok = await copierTexte(cle);
    ligueMessage(ok ? `Code ${cle} copié !` : `Ton code : ${cle}`);
    const aide = $("ligue-code-aide"); if (aide && ok) { aide.textContent = "Copié !"; setTimeout(() => { aide.textContent = "Touche pour copier"; }, 1600); }
  };
  $("ligue-code-btn").addEventListener("click", copierCode);
  $("end-ligue-titre").addEventListener("click", async () => {
    if (!ligue || ligue.demo || !cleLigue()) return;
    const ok = await copierTexte(lienLigue(cleLigue()));
    const c = $("end-ligue-copier"); if (c && ok) { c.textContent = "lien copié !"; setTimeout(() => { c.textContent = "copier le lien"; }, 1600); }
  });
  liguePartager.addEventListener("click", () => partagerLigue(`Tu es dans ma ligue « J'ai un pote » : tu pédales derrière moi, viens battre mon score`));
  $("end-creer").addEventListener("submit", envoyerCreerFin);
  endLiguePartager.addEventListener("click", () => sansLigueFin() ? ouvrirCreerFin() : partagerLigue(`J'ai fait ${scoreVal.textContent} pts dans notre ligue « J'ai un pote », même course pour tout le monde. Viens me battre`, `J'ai fait ${scoreVal.textContent} pts à « J'ai un pote », le jeu de PMC. Viens me battre`));
  ["pointerdown", "touchstart", "touchmove", "mousedown"].forEach((t) => ligueInput.addEventListener(t, (e) => e.stopPropagation()));
  ligueInput.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); rejoindre(ligueInput.value); } });
}

// --- Sprint du dimanche --------------------------------------------------------
const sprintButton = $("sprint-button"), sprintNote = $("sprint-note");
function majSprint() {
  if (!window.CONFIG.sprintDimanche || enBeta() || !net.estConfigure() || !net.sprintOuvert()) { sprintButton.classList.add("hidden"); sprintNote.classList.add("hidden"); return; }
  const fait = lsGet(CLE_SPRINT) === net.jourSprint();
  sprintButton.classList.toggle("hidden", fait);
  sprintNote.classList.remove("hidden");
  sprintNote.textContent = fait ? "Sprint du dimanche déjà couru : une seule tentative, le classement est sur ton écran de fin." : "Une seule tentative, la même route pour tout le monde.";
}

// --- Chargement --------------------------------------------------------------
// Au moins `config.chargementMinS` secondes de 0 à 100 % (un chargement de
// quelques secondes fait sérieux), le temps de mettre en cache le morceau,
// les polices et de préchauffer le moteur (main.js,
// prechauffer()). La barre ne dépasse jamais ce qui est VRAIMENT chargé.
let loadingDone = false;
let syncEtape1 = () => {}; // posé par init() : réveille le bouton de l'étape 1
const loadingT0 = performance.now();
const ETAPES = ["Le morceau arrive", "Les potes s'échauffent", "La route se construit", "Les poules se placent", "C'est prêt"];
let prechauffe = 0; // 0..1, rempli par main.js
export function setPrechauffage(p) { prechauffe = Math.max(prechauffe, Math.min(1, p)); }
export function syncLoadingUi() {
  if (loadingDone) return;
  if (audio.getLoadError()) {
    loadingDone = true;
    loadingBlock.classList.add("failed");
    loadingLabel.textContent = "Son indisponible, le jeu reste jouable";
    suivi("chargement_fini", { secondes: Math.round((performance.now() - loadingT0) / 100) / 10, son: false });
    playButton.disabled = false;
    syncEtape1();
    setTimeout(finSplash, 1500);
    return;
  }
  const minS = window.CONFIG.chargementMinS || 0;
  const tempsT = minS > 0 ? Math.min(1, (performance.now() - loadingT0) / 1000 / minS) : 1;
  const reel = (audio.isReadyToStart() ? 1 : audio.getProgress()) * 0.7 + prechauffe * 0.3;
  const p = Math.min(reel, tempsT);
  const pct = Math.round(p * 100);
  loadingFill.style.width = `${pct}%`;
  loadingLabel.textContent = `${ETAPES[Math.min(ETAPES.length - 1, Math.floor(p * ETAPES.length))]} · ${pct} %`;
  if (p >= 1) { loadingDone = true; loadingBlock.classList.add("done"); finSplash(); majBoutonJouer(); syncEtape1(); suivi("chargement_fini", { secondes: Math.round((performance.now() - loadingT0) / 100) / 10, son: true }); }
}
// Le menu reste INERTE (ni tap ni focus possibles) tant que l'écran de
// chargement est là, et jusqu'à la fin de son fondu : dans Instagram, le
// moindre focus ouvre le clavier et cache l'animation d'intro.
function finSplash() {
  const splash = $("splash");
  if (splash.classList.contains("fini")) return;
  splash.classList.add("fini");
  setTimeout(() => overlay.removeAttribute("inert"), 480);
}

// --- Fin de partie -----------------------------------------------------------
export function showEndScreen({ metres, potesMax, record, fin, sprint, scoreMax }) {
  suivi("fin_vue", { score: Math.floor(metres), potes: potesMax, arrivee: !!fin, sprint: !!sprint, record: !!record, temps: Math.round(deps.tempsCourse ? deps.tempsCourse() : 0) });
  scoreVal.textContent = Math.floor(metres).toLocaleString("fr-FR");
  annoncer(`Course terminée : ${pts(metres)}.`);
  derniereCourse = { metres: Math.floor(metres), potes: potesMax, fin: !!fin };
  // Ligne d'encouragement (meilleur score à battre) et rappel du boost de
  // ligue — plutôt que le score parfait de la route.
  const endMax = $("end-max");
  const pct = Math.round((window.CONFIG.boostLigueParPote || 0.1) * 100);
  const ligneBoost = sprint || (!net.estConfigure() && !demo) ? "" : boost.potes.length
    ? `Tes potes te donnent <b>+${Math.round((boost.mult - 1) * 100)} %</b> · +${pct} % par nouveau pote, plus ${commissionPct()} % de son record`
    : `<b>+${pct} %</b> de points par pote invité qui joue, plus ${commissionPct()} % de son record`;
  const meilleur = Math.max(getRecord(), Math.floor(metres));
  const mieux = record ? "" : `Meilleur score : ${pts(meilleur)} · tu peux le battre.`;
  // ⚠️ Retirées le 15 novembre 2026 (« il faut simplifier beaucoup de
  // choses ») : ni rappel du boost ni meilleur score sous le chiffre. Le rang
  // dans la ligue et ce qui manque pour passer devant suffisent.
  void mieux; void ligneBoost;
  endMax.classList.add("hidden");
  // Le but : arriver au bout du morceau avec un max de potes.
  const potesTxt = potesMax === 0 ? "0 pote" : `${potesMax} pote${potesMax > 1 ? "s" : ""}`;
  // Sous-titre sobre : record éventuel + nombre maximum de potes. Pas de
  // sticker « record » à part (doublon avec cette ligne, et la place manque
  // sur les iPhone récents).
  endSub.textContent = "";
  endSub.classList.add("hidden");
  endBest.classList.add("hidden");
  $("end-eyebrow").textContent = sprint ? "Sprint du dimanche" : "Ta course";
  void potesTxt;
  majPseudoFin();
  majInstaFin();
  fermerCreerFin();
  setTimeout(() => { setView("end"); showOverlay(); }, fin ? 1500 : 600);
}
// Le pseudo qu'on n'a pas demandé au départ : facultatif, REJOUER reste
// possible sans. Le donner inscrit le joueur, le fait entrer dans la ligue qui
// l'a invité, envoie son score et affiche sa place.
function majPseudoFin() {
  const manque = !getPseudo();
  $("end-pseudo").classList.toggle("hidden", !manque);
  if (!manque) return;
  $("end-concours").classList.add("hidden");
  $("end-pseudo-input").value = "";
  suivi("pseudo_demande");
}
async function envoyerPseudoFin(e) {
  if (e) e.preventDefault();
  const champ = $("end-pseudo-input");
  const val = champ.value.trim().replace(/^@+/, "").trim();
  if (!val) { champ.focus(); return; }
  if (getPseudo()) return; // double tap sur OK
  champ.blur();
  pseudoInput.value = val;
  enregistrerProfil();
  suivi("pseudo_donne");
  $("end-pseudo").classList.add("hidden");
  annoncer("Pseudo noté, ton score part au classement.");
  majInstaFin();
  await preparerLigue();
  await envoyerScoreAttente();
}
// La ligue depuis l'écran de fin : un joueur parti vite et qui enchaîne les
// courses ne repasse jamais par le menu. Sans ligue, le bouton d'invitation
// devient « Créer ma ligue » ; il exige un pseudo (la base aussi).
// ⚠️ Un nom déjà pris ne propose PLUS d'entrer dans la ligue (23 décembre 2026) :
// c'est par là, et par le menu, qu'on entrait chez des inconnus.
function sansLigueFin() { return ligueDispo() && !demo && !ligue; }
function majLigueFin() {
  const sans = sansLigueFin();
  endLiguePartager.querySelector(".share-inner > span").textContent = sans ? "Créer ma ligue" : "Inviter des potes";
  endLiguePartager.querySelector(".share-apps").classList.toggle("hidden", sans);
}
function fermerCreerFin() {
  $("end-creer").classList.add("hidden");
  endLiguePartager.classList.remove("hidden");
  majLigueFin();
}
function texteCreerFin(t) { $("end-creer-texte").textContent = t; }
function ouvrirCreerFin() {
  if (!getPseudo()) { annoncer("Écris ton pseudo d'abord."); $("end-pseudo-input").focus(); return; }
  $("end-creer-input").value = "";
  $("end-creer-row").classList.remove("hidden");
  texteCreerFin("Donne un nom à ta ligue, puis invite tes potes :");
  endLiguePartager.classList.add("hidden");
  $("end-creer").classList.remove("hidden");
  $("end-creer-input").focus();
  suivi("ligue_fin_ouverte");
}
async function envoyerCreerFin(e) {
  if (e) e.preventDefault();
  const champ = $("end-creer-input"), bouton = $("end-creer-ok"), nom = champ.value.trim();
  if (bouton.disabled) return;
  if (net.normaliserCode(nom).length < 3) { texteCreerFin("3 lettres minimum :"); champ.focus(); return; }
  bouton.disabled = true;
  $("ligue-nom").value = nom;
  const ok = await rejoindre(nom, true);
  bouton.disabled = false;
  if (!ok) {
    if (erreurLigue === "pris") texteCreerFin(`La ligue « ${nom} » existe déjà. C'est celle de tes potes ? Demande-leur le lien. Sinon, change le nom.`);
    else texteCreerFin(ligueMsg.textContent || "Ça n'a pas marché, réessaie.");
    return;
  }
  champ.blur();
  $("end-creer-row").classList.add("hidden");
  texteCreerFin(`Ta ligue « ${ligue.nom || nom} » est créée. Invite tes potes !`);
  endLiguePartager.classList.remove("hidden");
  suivi("ligue_fin_faite", { creee: true });
}
// L'Insta qu'on n'a pas demandé au départ : sur l'écran de fin, tant qu'il
// manque. C'est par là qu'on prévient la ligue gagnante du concours.
function majInstaFin() {
  const form = $("end-insta");
  if (!form) return;
  const manque = !lsGet(CLE_INSTA) && !enBeta() && Boolean(getPseudo());
  form.classList.toggle("hidden", !manque);
  if (manque) { $("end-insta-input").value = ""; suivi("insta_demandee"); }
}
function envoyerInstaFin(e) {
  if (e) e.preventDefault();
  const champ = $("end-insta-input");
  const val = champ.value.trim().replace(/^@+/, "");
  if (!val) { champ.focus(); return; }
  champ.blur();
  instaInput.value = val;
  lsSet(CLE_INSTA, getInsta());
  envoyerFiche();
  suivi("insta_donnee");
  $("end-insta").classList.add("hidden");
  annoncer("Merci, ton Insta est noté.");
}

// --- Retour des testeurs (bêta fermée) -------------------------------------------
// « Laisser un retour » sur l'écran de fin : une carte, un champ libre, un
// envoi, une confirmation dans la MÊME carte (pas de second pop-up qui se
// referme tout seul). Le retour part avec le pseudo, le score de la course
// qui vient de finir et le numéro de partie — table retours_beta, jamais
// relue par le jeu. Un échec réseau le dit et garde le texte à l'écran.
const retourSheet = $("retour-sheet"), retourForm = $("retour-form"), retourOk = $("retour-ok");
const retourInput = $("retour-input"), retourEnvoyer = $("retour-envoyer"), retourCompteur = $("retour-compteur");
let derniereCourse = null;
const TEXTE_RETOUR = "Ce qui t'a plu, ce qui t'a saoulé, ce qui bugue. Écris tout, c'est exactement ce qu'il me faut.";

export function ouvrirRetour() {
  retourForm.classList.remove("hidden");
  retourOk.classList.add("hidden");
  $("retour-title").textContent = "Ton retour";
  $("retour-text").textContent = TEXTE_RETOUR;
  retourEnvoyer.textContent = "Envoyer";
  retourEnvoyer.classList.remove("locked");
  majCompteurRetour();
  retourSheet.classList.add("visible");
  retourSheet.setAttribute("aria-hidden", "false");
  setTimeout(() => retourInput.focus(), 120);
}
function fermerRetour() {
  retourSheet.classList.remove("visible");
  retourSheet.setAttribute("aria-hidden", "true");
}
function majCompteurRetour() {
  const n = retourInput.value.trim().length;
  retourCompteur.textContent = `${retourInput.value.length}/1200`;
  retourEnvoyer.disabled = n < 3;
}
async function envoyerRetour() {
  const texte = retourInput.value.trim();
  if (texte.length < 3) return;
  retourEnvoyer.disabled = true;
  retourEnvoyer.classList.add("locked");
  retourEnvoyer.textContent = "Envoi…";
  const c = derniereCourse || {};
  const ok = await net.envoyerRetour({
    ligue: ligue ? ligue.code : null,
    pseudo: getPseudo() || null,
    texte,
    score: c.metres !== undefined ? c.metres : null,
    potes: c.potes !== undefined ? c.potes : null,
    fin: c.fin !== undefined ? c.fin : null,
    partie: getParties(),
    appareil: navigator.userAgent.slice(0, 180),
  });
  if (!ok.ok) {
    retourEnvoyer.disabled = false;
    retourEnvoyer.classList.remove("locked");
    retourEnvoyer.textContent = "Réessayer";
    $("retour-title").textContent = "Pas parti, réessaie";
    $("retour-text").textContent = `${ok.detail || "envoi impossible"} — réessaie, ou envoie-moi ça sur WhatsApp.`;
    return;
  }
  $("retour-text").textContent = TEXTE_RETOUR;
  retourInput.value = "";
  majCompteurRetour();
  retourForm.classList.add("hidden");
  retourOk.classList.remove("hidden");
  net.evenement("retour_beta", { pseudo: getPseudo(), ligue: ligue ? ligue.code : null, source: getSource() });
}

// Bascule visuelle du mode bêta : menu réduit, sprint et tiroir album hors
// jeu, bouton de retour sur l'écran de fin.
function appliquerModeBeta() {
  const on = enBeta();
  document.body.classList.toggle("beta", on);
  $("beta-tag").classList.toggle("hidden", !on);
  $("beta-note").classList.toggle("hidden", !on);
  $("end-retour").classList.toggle("hidden", !(on && window.CONFIG.betaRetours !== false));
  if (on) $("beta-tag").textContent = `Bêta-test · ligue ${ligue.code}`;
}

// --- Pause / son -------------------------------------------------------------
export function showPauseButton() { pauseButton.hidden = false; muteButton.hidden = true; }
export function hidePauseButton() { pauseButton.hidden = true; muteButton.hidden = false; if (deps.isManuallyPaused()) closePauseMenu(); }
function syncVolumes() {
  volMusique.value = String(Math.round(audio.getVolumeMusique() * 100));
  volEffets.value = String(Math.round(audio.getVolumeEffets() * 100));
}
function openPauseMenu() {
  if (deps.isManuallyPaused() || pauseButton.hidden) return;
  deps.openPause();
  syncVolumes();
  pauseScreen.classList.remove("reglages");
  pauseScreen.querySelector(".step-eyebrow").textContent = "Pause";
  pauseScreen.classList.add("visible");
  suivi("pause", { temps: Math.round(deps.tempsCourse ? deps.tempsCourse() : 0) });
}
function closePauseMenu() {
  if (!deps.isManuallyPaused()) return;
  deps.closePause();
  pauseScreen.classList.remove("visible");
}
// Le bouton ♪ du menu : le même panneau, réduit aux deux curseurs.
function openSonMenu() {
  syncVolumes();
  pauseScreen.classList.add("reglages");
  pauseScreen.querySelector(".step-eyebrow").textContent = "Son";
  pauseScreen.classList.add("visible");
}
function closeSonMenu() {
  if (!pauseScreen.classList.contains("reglages")) return;
  pauseScreen.classList.remove("visible", "reglages");
}
function syncMuteIcon() {
  const coupe = audio.getVolumeMusique() <= 0 && audio.getVolumeEffets() <= 0;
  muteButton.classList.toggle("muted", coupe);
  muteButton.textContent = coupe ? "✕" : "♪";
}
// Les deux curseurs sont retenus d'une visite à l'autre.
function lireVolume(cle) {
  try { const v = parseFloat(localStorage.getItem(cle)); return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 1; } catch (e) { return 1; }
}
function ecrireVolume(cle, v) { try { localStorage.setItem(cle, String(v)); } catch (e) { /* stockage indisponible */ } }

// --- Démarrage ---------------------------------------------------------------
// Explication au lancement, en deux cartes : 1) monte le son ; 2) sauter
// (tap, appui maintenu, re-tap en l'air). Un tap passe à l'étape suivante ;
// après la dernière, la course part toute seule. La carte « potes » n'y est
// pas : elle sert de PAUSE au début de la deuxième partie (montrerInvitePotes),
// quand le joueur a aimé la première et veut faire mieux. Le contexte audio
// est débloqué AVANT, dans le geste du JOUER. 3 premières parties + toujours
// en ligue démo.
// ⚠️ Les cartes se reconnaissent à leur NOM (data-e), pas à leur rang.
// Durées par carte :
const EXPL_DUREES = { son: 5.0, saut: 6.5, potes: 9.6 };
// « Monte le son » reste ~5 s avant le départ : deux bruitages pour régler le
// volume.
let annonceSon = false;
export function consommerAnnonceSon() { const a = annonceSon; annonceSon = false; return a; }
function montrerExplication(ensuite, opts = {}) {
  const box = $("explication");
  const invite = !!opts.invite;
  if (!box || (!invite && ((!demo && getParties() >= 3) || enBeta()))) { ensuite(); return; }
  const etapes = [...box.querySelectorAll(".expl-etape")].filter((e) => invite ? e.dataset.e === "potes" : e.dataset.e !== "potes");
  box.querySelectorAll(".expl-etape").forEach((e) => e.classList.remove("on"));
  box.classList.toggle("invite", invite);
  const barre = box.querySelector("#expl-barre i"), eyebrow = $("expl-eyebrow");
  let minuteurs = [], idx = -1, fini = false, rafPeloton = 0;
  const vider = () => { minuteurs.forEach(clearTimeout); minuteurs = []; cancelAnimationFrame(rafPeloton); };
  const finir = () => { if (fini) return; fini = true; vider(); box.classList.add("hidden"); overlay.classList.remove("estompe"); ensuite(); };
  // « Joue avec tes potes » : un score de 1 000, une invitation part, un vrai
  // pote rejoint la ligue, le score prend +10 %. Puis la même chose en
  // accéléré, jusqu'à +50 %. C'est l'INVITATION qui rapporte — pas les
  // cyclistes de la course, que des joueurs prenaient pour la règle.
  const ICO_ENV = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5.5" width="18" height="13" rx="1.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3.5 6.5 12 13l8.5-6.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
  const ICO_OK = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#0d0d10"/><path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke="#ffcf2e" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const animerInvitations = () => {
    const fil = $("expl-fil"), val = $("expl-score-val"), score = $("expl-score"), gain = $("expl-gain");
    if (!fil || !val) return;
    fil.textContent = ""; gain.classList.remove("on"); gain.textContent = "";
    const BASE = 1000, fmt = (n) => Math.round(n).toLocaleString("fr-FR");
    val.textContent = fmt(BASE);
    // [pseudo, invitation envoyée à (s), arrivée après (s)] : de plus en plus vite.
    // Deux potes seulement, et le TEMPS de voir chaque étape (21 novembre 2026 :
    // « prends le temps de faire l'animation »).
    const ICO_VELO = '<svg class="ico" viewBox="0 0 30 30" aria-hidden="true"><circle cx="7" cy="20" r="5" fill="none" stroke="#0d0d10" stroke-width="2"/><circle cx="23" cy="20" r="5" fill="none" stroke="#0d0d10" stroke-width="2"/><path d="M7 20l5-9h7l4 9M12 11l5 9M10 8h4M19 11l-1-4h3" fill="none" stroke="#0d0d10" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const potes = [["ines", 0.5, 1.9], ["marius", 5.0, 1.6]];
    let affiche = BASE, cible = BASE, t0 = performance.now(), dernier = t0;
    potes.forEach(([nom, envoi, delai], k) => {
      minuteurs.push(setTimeout(() => {
        if (fini) return;
        const li = document.createElement("li");
        li.className = "envoi";
        li.innerHTML = `${ICO_ENV}<span class="txt">Tu invites @${nom}</span>`;
        fil.textContent = ""; fil.appendChild(li);
      }, envoi * 1000));
      minuteurs.push(setTimeout(() => {
        if (fini) return;
        const li = [...fil.children].find((l) => l.textContent.includes(`@${nom}`)) || fil.firstChild;
        if (li) { li.className = "rejoint"; li.innerHTML = `${ICO_VELO}<span class="txt">@${nom} a rejoint ta ligue</span>`; }
        cible = BASE * (1 + 0.1 * (k + 1));
        gain.textContent = `+${(k + 1) * 10} %`;
        gain.classList.remove("on"); void gain.offsetWidth; gain.classList.add("on");
        score.classList.remove("pop"); void score.offsetWidth; score.classList.add("pop");
        try { sfx.piece(); } catch (e) { /* pas de son, tant pis */ }
      }, (envoi + delai) * 1000));
    });
    // Le score MONTE (il ne saute pas) : c'est ce qu'on doit voir.
    const boucle = (now) => {
      if (fini) return;
      const dt = Math.min(0.05, (now - dernier) / 1000); dernier = now;
      affiche += (cible - affiche) * Math.min(1, dt * 2.6);
      if (Math.abs(cible - affiche) < 0.5) affiche = cible;
      val.textContent = fmt(affiche);
      rafPeloton = requestAnimationFrame(boucle);
    };
    void t0;
    rafPeloton = requestAnimationFrame(boucle);
  };
  const etape = (i) => {
    vider();
    if (i >= etapes.length) { finir(); return; }
    idx = i;
    const nom = etapes[i].dataset.e, duree = EXPL_DUREES[nom] || 4.5;
    etapes.forEach((e, k) => e.classList.toggle("on", k === i));
    eyebrow.textContent = invite ? "Pause" : `Comment jouer · ${i + 1}/${etapes.length}`;
    $("expl-passer").textContent = invite ? "Touche pour reprendre" : i < etapes.length - 1 ? "Touche pour continuer" : "Touche pour jouer";
    barre.style.transition = "none"; barre.style.width = "0";
    requestAnimationFrame(() => requestAnimationFrame(() => { barre.style.transition = `width ${duree}s linear`; barre.style.width = "100%"; }));
    if (nom === "potes") { majBonusLigue(); animerInvitations(); }
    // « Monte le son » : un klaxon puis la sonnette du vélo, les vrais bruitages
    // du jeu (bruitages.js), un peu plus fort qu'en course.
    if (nom === "son") { annonceSon = true; [[300, "klaxon_contresens"], [1300, "sonnette"]].forEach(([ms, son]) => minuteurs.push(setTimeout(() => { try { bruitages.jouer(son, { volume: 1.6, prioritaire: true }); } catch (e) { /* pas de son */ } }, ms))); }
    // En pause (invitation), pas de minuteur : la course attend le joueur.
    if (!invite) minuteurs.push(setTimeout(() => etape(i + 1), duree * 1000));
    else { barre.style.transition = "none"; barre.style.width = "0"; }
  };
  if (!box.dataset.branche) {
    box.dataset.branche = "1";
    // Le tap qui fait avancer ne doit pas devenir un saut (input.js écoute window).
    ["touchstart", "mousedown", "touchend", "mouseup"].forEach((t) => box.addEventListener(t, (e) => e.stopPropagation()));
  }
  box.onpointerdown = (e) => {
    e.stopPropagation();
    if (e.target.closest && e.target.closest("#expl-inviter")) return; // le bouton a son propre clic
    etape(idx + 1);
  };
  const btnInviter = $("expl-inviter");
  if (btnInviter) btnInviter.onclick = invite ? (e) => {
    e.stopPropagation();
    suivi("invite_pause_clic", {});
    partagerLigue("Viens jouer dans ma ligue « J'ai un pote » : plus on est de potes, plus on marque");
  } : null;
  overlay.classList.add("estompe");
  box.classList.remove("hidden");
  etape(0);
}
// Deuxième partie : une PAUSE peu après le départ, « invite des potes pour
// un meilleur score ». Une seule fois par appareil ; jamais en bêta ni en
// sprint. Événements invite_pause_vue / invite_pause_clic pour mesurer.
const CLE_INVITE_PAUSE = "jp2InvitePause";
export function doitProposerInvite() {
  return !enBeta() && getParties() === 2 && !lsGet(CLE_INVITE_PAUSE);
}
export function montrerInvitePotes(ensuite) {
  lsSet(CLE_INVITE_PAUSE, "1");
  suivi("invite_pause_vue", {});
  montrerExplication(ensuite, { invite: true });
}
function startGame(opts = {}) {
  // Après une course, JOUER (depuis le menu, atteint par « Menu » sur l'écran
  // de fin) relance une course neuve — par la MÊME porte que REJOUER, sinon
  // le détour par le menu la contournerait.
  if (deps.isGameStartRequested()) {
    exigerConversion({ action: "rejouer", onOk: () => { enregistrerProfil(); hideOverlay(); showPauseButton(); deps.restartGame(opts); }, onCancel: () => {} });
    return;
  }
  audio.unlock();
  enregistrerProfil();
  const lancer = () => {
    audio.play();
    preparerLigue();
    deps.requestGameStart(opts);
    hideOverlay();
    showPauseButton();
  };
  if (opts.sprint) lancer(); else montrerExplication(lancer);
}

export function init(d) {
  installerTypo();
  installerA11y();
  const vibrations = $("vibrations-input");
  vibrations.checked = vibrationsActives();
  vibrations.addEventListener("change", () => setVibrations(vibrations.checked));
  deps = d;
  [ctaLink, endCta].forEach((lien) => {
    lien.removeAttribute("href"); lien.removeAttribute("target"); lien.setAttribute("role", "button");
    lien.addEventListener("click", (e) => { e.preventDefault(); ouvrirEcoute(); });
  });
  instaLink.href = lienInstaPmc();
  const credit = $("credit-insta"); if (credit) credit.href = lienInstaPmc();
  if (DANS_INSTAGRAM) { instaLink.removeAttribute("target"); if (credit) credit.removeAttribute("target"); }
  try { const src = new URLSearchParams(location.search).get("src"); if (src) lsSet(CLE_SOURCE, src.slice(0, 32)); } catch (e) { /* rien */ }
  pseudoInput.value = lsGet(CLE_PSEUDO) || "";
  instaInput.value = lsGet(CLE_INSTA) || "";
  if (emailInput) emailInput.value = lsGet(CLE_EMAIL) || "";
  if (newsletterInput) newsletterInput.checked = lsGet(CLE_NEWSLETTER) === "1";
  villeInput.value = lsGet(CLE_VILLE) || "";
  // Une ligue = un village : son nom est prérempli avec celui du joueur.
  if ($("ligue-nom") && !$("ligue-nom").value && getVille()) { $("ligue-nom").value = getVille(); majApercuNom(); }
  const step1Next = $("step1-next");
  // Seul le pseudo est exigé ; en départ rapide, rien ne l'est, et le bouton
  // attend la fin du chargement puisqu'il lance la course.
  const syncPlay = () => { majBoutonJouer(); step1Next.disabled = rapide ? !loadingDone : getPseudo().length === 0; };
  syncEtape1 = syncPlay;
  pseudoInput.addEventListener("input", syncPlay);
  instaInput.addEventListener("input", syncPlay);
  // Entrée sur le pseudo : passe à l'Insta ; Entrée sur l'Insta = Continuer.
  pseudoInput.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    instaInput.focus();
  });
  instaInput.addEventListener("keydown", (e) => { if (e.key === "Enter" && !step1Next.disabled) { e.preventDefault(); instaInput.blur(); step1Next.click(); } });
  brancherCentrage();
  syncPlay();
  // Page cachée (appli quittée, onglet fermé, retour à Instagram) puis
  // revenue : où, et à quel moment de la course. La dernière « cachée » d'une
  // visite, c'est l'endroit où l'on a quitté le jeu.
  // `cachee` : la page passe en arrière-plan ou se ferme. `pagehide` rattrape
  // les fermetures qu'aucun visibilitychange n'annonce (onglet tué, retour
  // arrière, navigateur intégré d'Instagram) — une seule ligne par sortie.
  let sortieNotee = false;
  const noterSortie = (via) => {
    if (sortieNotee) return;
    sortieNotee = true;
    suivi("cachee", { ou: ou(), temps: Math.round(deps.tempsCourse ? deps.tempsCourse() : 0), via, ...(loadingDone ? {} : { chargement: Math.round((performance.now() - loadingT0) / 100) / 10 }) });
  };
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") noterSortie("cachee");
    else { sortieNotee = false; suivi("revenue", { ou: ou() }); }
  });
  window.addEventListener("pagehide", () => noterSortie("pagehide"));
  // En capture : l'écran noté est celui où l'on touche, avant que le bouton n'en change.
  document.addEventListener("click", suivreClic, true);
  // La boucle du début du morceau tourne pendant le menu : elle part au
  // PREMIER toucher (iOS n'autorise le son qu'après un geste), en phase de
  // capture pour passer avant tout stopPropagation des champs.
  const GESTES = ["touchend", "click", "keydown"];
  const premierGeste = () => {
    GESTES.forEach((t) => document.removeEventListener(t, premierGeste, true));
    if (!deps.isGameStartRequested()) audio.lancerBoucleMenu();
  };
  GESTES.forEach((t) => document.addEventListener(t, premierGeste, true));
  [pseudoInput, instaInput, villeInput, emailInput, $("end-pseudo-input"), $("end-insta-input"), $("end-creer-input")].filter(Boolean).forEach((inp) => ["pointerdown", "touchstart", "touchmove", "mousedown"].forEach((t) => inp.addEventListener(t, (e) => e.stopPropagation())));
  // Les champs : touché (focus) puis rempli, une fois par visite chacun —
  // pour voir lequel fait partir les gens. Jamais la valeur saisie.
  const champsVus = new Set();
  [["pseudo", pseudoInput], ["insta", instaInput], ["ville", villeInput], ["email", emailInput], ["pseudo_fin", $("end-pseudo-input")], ["insta_fin", $("end-insta-input")], ["ligue_fin", $("end-creer-input")]].forEach(([nom, inp]) => {
    if (!inp) return;
    const noter = (action) => { const k = `${nom}:${action}`; if (champsVus.has(k)) return; champsVus.add(k); net.evenement("champ", { source: getSource(), details: { champ: nom, action, ou: ou(), partie: getParties() } }); };
    inp.addEventListener("focus", () => noter("touche"));
    inp.addEventListener("change", () => { if (inp.value.trim()) noter("rempli"); });
  });
  step1Next.addEventListener("click", () => {
    if (rapide) { if (!loadingDone) return; suivi("depart_rapide"); startGame(); return; }
    if (!getPseudo()) { pseudoInput.focus(); return; }
    enregistrerProfil(); setStep(3);
  });
  $("step2-next").addEventListener("click", () => { if (!loadingDone) return; lsSet(CLE_LIGUE_VUE, "1"); if (getPseudo().length === 0) { setStep(1); return; } startGame(); });
  $("step2-back").addEventListener("click", () => setStep(3));
  $("step3-ligue").addEventListener("click", () => setStep(2));
  $("step3-profil").addEventListener("click", () => { poserRapide(false); syncPlay(); setStep(1); });
  playButton.addEventListener("click", () => {
    if (getPseudo().length === 0) { setStep(1); pseudoInput.focus(); return; }
    if (premierPassage()) { lsSet(CLE_LIGUE_VUE, "1"); setStep(2); return; }
    startGame();
  });
  sprintButton.addEventListener("click", () => { if (getPseudo().length === 0) { setStep(1); return; } startGame({ sprint: true }); });
  net.evenement("arrivee", { pseudo: lsGet(CLE_PSEUDO) || null, source: getSource(), ligue: null, details: provenance() });
  // ⚠️ Pas de MutationObserver sur `disabled` : il se redéclenche lui-même en
  // boucle et gèle la page — syncLoadingUi relit le champ à la fin du
  // chargement, l'input le relit à chaque frappe.

  $("end-pseudo").addEventListener("submit", envoyerPseudoFin);
  $("end-insta").addEventListener("submit", envoyerInstaFin);
  $("end-retour").addEventListener("click", ouvrirRetour);
  retourInput.addEventListener("input", majCompteurRetour);
  ["pointerdown", "touchstart", "touchmove", "mousedown"].forEach((t) => retourSheet.addEventListener(t, (e) => e.stopPropagation()));
  retourEnvoyer.addEventListener("click", envoyerRetour);
  $("retour-fermer").addEventListener("click", fermerRetour);
  $("retour-ok-fermer").addEventListener("click", fermerRetour);
  // Entrée envoie, Maj+Entrée fait un retour à la ligne.
  retourInput.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); envoyerRetour(); } });

  replayButton.addEventListener("click", () => {
    exigerConversion({ action: "rejouer", onOk: () => { hideOverlay(); showPauseButton(); deps.restartGame(); }, onCancel: () => {} });
  });

  function porteDepuisCarteDeMort(action, issue) {
    if (!reviveCallbacks) return;
    const restant = decompteRevive.restant;
    decompteRevive.arreter();
    exigerConversion({ action, depuisMort: true, onOk: () => reviveResoudre(issue), onCancel: () => reprendreDecompteRevive(restant) });
  }
  reviveCta.addEventListener("click", () => { suivi("mort_choix", { choix: "continuer" }); porteDepuisCarteDeMort("continuer", "onAccept"); });
  reviveReplay.addEventListener("click", () => { suivi("mort_choix", { choix: "rejouer" }); porteDepuisCarteDeMort("rejouer", "onReplay"); });
  reviveDecline.addEventListener("click", () => { suivi("mort_choix", { choix: "score" }); reviveResoudre("onDecline"); });

  gateCta.addEventListener("click", () => {
    if (!gateEtat || gateEtat.phase !== "demande") return;
    if (gateEtat.niveau === "presave") { lsSet(CLE_MORCEAU_OUVERT, "1"); suivi("clic_album", { plateforme: "lien", action: gateEtat.action }); }
    else { lsSet(CLE_PMC_SUIVI, "1"); suivi("clic_suivre", { action: gateEtat.action }); }
    setTimeout(gatePhaseAbsence, 0);
  });
  gateGo.addEventListener("click", () => { if (!gateEtat || gateEtat.phase !== "pret") return; gateResoudre("onUnlocked"); });
  gateLater.addEventListener("click", () => gateResoudre("onCancel"));
  document.addEventListener("visibilitychange", () => {
    if (!gateEtat) return;
    if (document.hidden) { audio.setReviveIntensity(0); return; }
    if (gateEtat.phase === "absence") gatePhasePret();
  });

  audio.setVolumeMusique(lireVolume("jp2VolMusique"));
  audio.setVolumeEffets(lireVolume("jp2VolEffets"));
  syncMuteIcon();
  muteButton.addEventListener("click", (e) => { e.stopPropagation(); openSonMenu(); });
  $("son-fermer").addEventListener("click", (e) => { e.stopPropagation(); closeSonMenu(); });
  pauseScreen.addEventListener("click", (e) => { if (e.target === pauseScreen) closeSonMenu(); });
  pauseButton.addEventListener("click", (e) => { e.stopPropagation(); openPauseMenu(); });
  resumeButton.addEventListener("click", (e) => { e.stopPropagation(); closePauseMenu(); });
  pauseReplayButton.addEventListener("click", (e) => { e.stopPropagation(); closePauseMenu(); deps.restartGame(); });
  volMusique.addEventListener("input", () => { const v = Number(volMusique.value) / 100; audio.setVolumeMusique(v); ecrireVolume("jp2VolMusique", v); syncMuteIcon(); });
  volEffets.addEventListener("input", () => { const v = Number(volEffets.value) / 100; audio.setVolumeEffets(v); ecrireVolume("jp2VolEffets", v); syncMuteIcon(); });
  // En lâchant le curseur des effets : un bruitage, pour entendre le réglage.
  volEffets.addEventListener("change", () => { try { bruitages.jouer("sonnette", { prioritaire: true }); } catch (e) { /* pas de son */ } });
  ["pointerdown", "pointerup", "touchstart", "touchmove", "touchend", "mousedown"].forEach((t) => {
    pauseScreen.addEventListener(t, (e) => e.stopPropagation());
    [muteButton, pauseButton].forEach((b) => b.addEventListener(t, (e) => e.stopPropagation()));
  });
  window.addEventListener("keydown", (e) => {
    if (e.code === "Escape") { if (deps.isManuallyPaused()) closePauseMenu(); else openPauseMenu(); }
    if ((e.code === "Enter") && overlay.classList.contains("visible") && e.target !== ligueInput && stepCourante() === 3) {
      if (endScreenEl.classList.contains("active")) replayButton.click();
      else if (!playButton.disabled) startGame();
    }
  });
  initLigue();
  appliquerModeBeta();
  setView("onboarding");
  // Habitué → directement « Mon cycliste » ; invitation → « Ma ligue » ; sinon l'inscription.
  poserRapide(!lsGet(CLE_PSEUDO) && !enBeta() && (getParties() === 0 || !!(ligue && ligue.enAttente)));
  syncPlay();
  setStep(!lsGet(CLE_PSEUDO) ? 1 : (ligue && ligue.enAttente) ? 2 : 3);
}
