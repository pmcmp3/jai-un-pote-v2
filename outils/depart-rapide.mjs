// depart-rapide.mjs — Le joueur neuf : un bouton, et il roule.
// Premier passage : l'étape 1 ne montre QUE « Jouer » (aucun champ, ni
// cycliste, ni ligue avant). Le pseudo est demandé sur l'écran de fin, le score
// attend jusque-là dans le téléphone ; puis vient l'Insta. `?zero` est aussi
// relu ici, avec son exception pour les liens envoyés en message privé. Les événements de suivi ajoutés avec
// (champ touché/rempli, départ rapide, cause de la mort, sortie par pagehide)
// sont relus dans `window.__evenements`.
//   node outils/depart-rapide.mjs
import { createServer } from "vite";
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { verdict } from "./verdict.mjs";
import { rpcLigue, secretDe } from "./base-ligues.mjs";

const racine = fileURLToPath(new URL("..", import.meta.url));
const sorties = fileURLToPath(new URL("./sorties/", import.meta.url));
mkdirSync(sorties, { recursive: true });
const serveur = await createServer({ root: racine, logLevel: "error", server: { host: "localhost", port: 5191, strictPort: false, hmr: false, watch: { ignored: ["**/*"] } } });
await serveur.listen();
const port = serveur.httpServer.address().port;
const navigateur = await chromium.launch({ channel: "chrome", headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });
const page = await (await navigateur.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
const erreurs = [];
page.on("pageerror", (e) => erreurs.push(e.stack || e.message));
const echecs = [];
const ok = (c, quoi, detail = "") => { console.log(`${c ? "  ✓" : "  ✗"} ${quoi}${detail ? ` — ${detail}` : ""}`); if (!c) echecs.push(quoi); };
const evts = () => page.evaluate(() => (window.__evenements || []).map((e) => ({ type: e.type, d: e.details || {} })));
const visible = (sel) => page.evaluate((sel) => { const el = document.querySelector(sel); return !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden"; }, sel);

// La base est servie ici : rien ne sort, et chaque score envoyé est noté.
// `membres` = la ligue de l'invitation (« GAMERS »), complétée par les entrées.
const scores = [], membres = [{ code: "GAMERS", pseudo: "lola", skin: null }];
const base = { ligues: [{ code: "GAMERS", nom: "Les Gamers" }], membres };
await page.context().route(/supabase\.co/, async (route) => {
  const r = route.request(), table = new URL(r.url()).pathname.split("/").pop();
  if (r.method() !== "GET") {
    const corps = JSON.parse(r.postData() || "{}");
    const rep = rpcLigue(base, table, corps);
    if (rep !== undefined) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(rep) });
    if (table === "ligue_scores") scores.push(corps);
    return route.fulfill({ status: 201, body: "" });
  }
  let corps = [];
  if (table === "ligue_membres") corps = membres;
  else if (table === "ligues") corps = [{ code: "GAMERS", nom: "Les Gamers" }];
  else if (table === "concours_joueurs") corps = scores.map((x, i) => ({ rang: i + 1, pseudo: x.pseudo, metres: x.metres, commission: 0, potes: 0, code: null, nom: null, total: x.metres, classes: 1 }));
  return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(corps) });
});
const pret = () => page.waitForFunction(() => !document.getElementById("overlay").hasAttribute("inert"), null, { timeout: 20000 });
// Lance la course depuis le bouton de l'étape 1, en passant l'explication.
async function rouler() {
  await page.click("#step1-next");
  for (let i = 0; i < 40 && !(await page.evaluate(() => window.__pote && window.__pote.estDemarre())); i++) {
    await page.evaluate(() => { const b = document.getElementById("explication"); if (b && !b.classList.contains("hidden")) b.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); });
    await page.waitForTimeout(250);
  }
}
const finVisible = async () => { await page.waitForFunction(() => document.getElementById("end-screen").classList.contains("active") && document.getElementById("overlay").classList.contains("visible"), null, { timeout: 20000 }); await page.waitForTimeout(800); };

// 0. `?zero` vide le téléphone, sauf sur les liens envoyés en message privé.
await page.goto(`http://localhost:${port}/?debug`);
for (const [params, attendu] of [["zero&src=ig-dm", "ancien"], ["zero", null]]) {
  await page.evaluate(() => localStorage.setItem("jp2Pseudo", "ancien"));
  await page.goto(`http://localhost:${port}/?debug&${params}`);
  const lu = await page.evaluate(() => ({ pseudo: localStorage.getItem("jp2Pseudo"), url: location.search }));
  ok(lu.pseudo === attendu && !lu.url.includes("zero"), `?${params} : pseudo ${attendu ? "gardé" : "effacé"}, « zero » retiré de l'adresse`, JSON.stringify(lu));
}

// Joueur neuf : rien dans le téléphone.
await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
await page.goto(`http://localhost:${port}/?debug&base`);
await pret();

// 1. L'étape 1 : aucun champ, un bouton.
ok(await page.evaluate(() => document.getElementById("onboarding").dataset.step === "1"), "un joueur neuf arrive sur l'étape 1");
ok(!(await visible("#pseudo-input")) && !(await visible("#insta-input")) && !(await visible("#ville-input")) && !(await visible("#plus-contact")), "aucun champ au premier départ");
ok((await page.textContent("#step1-next")).trim() === "Jouer", "le bouton dit « Jouer »", await page.textContent("#step1-next"));
await page.waitForFunction(() => !document.getElementById("step1-next").disabled, null, { timeout: 20000 });
ok(true, "« Jouer » s'allume sans rien écrire");
await page.screenshot({ path: `${sorties}70-depart-rapide.png` });

// 2. La course part, sans pseudo, sans cycliste ni ligue.
await rouler();
ok(await page.evaluate(() => window.__pote && window.__pote.estDemarre()), "la course démarre au premier bouton");
let e = await evts();
const etapes = e.filter((x) => x.type === "menu_etape").map((x) => x.d.etape);
ok(!etapes.includes("ligue") && !etapes.includes("cycliste"), "ni l'étape ligue ni l'étape cycliste avant la course", etapes.join(", "));
ok(e.some((x) => x.type === "depart_rapide"), "événement depart_rapide");
ok(!e.some((x) => x.type === "inscription"), "pas d'inscription tant qu'il n'y a pas de pseudo");
ok(await page.evaluate(() => !localStorage.getItem("jp2Pseudo")), "aucun pseudo enregistré");

// 3. Un choc sans pote : la mort dit ce qui a tué.
await page.evaluate(() => window.__pote.videoDemarrer());
await page.evaluate(() => { const P = window.__pote; P.videoAvance(P.clock.now() + 6); let n = 0; const mort = () => (window.__evenements || []).some((x) => x.type === "mort");
  while (!mort() && n++ < 12) { P.choc("tracteur"); if (!mort()) P.videoAvance(P.clock.now() + 3); } });
e = await evts();
const mort = e.find((x) => x.type === "mort");
ok(Boolean(mort && mort.d.cause === "tracteur"), "la mort porte sa cause", mort ? `cause=${mort.d.cause} à ${mort.d.temps} s` : "aucune mort");

// 4. Fin de course : le pseudo d'abord, facultatif ; le score attend.
await page.evaluate(() => { const s = document.getElementById("revive-sheet"); if (s && s.classList.contains("visible")) document.getElementById("revive-decline").click(); });
await page.waitForTimeout(300);
if (!(await page.evaluate(() => document.getElementById("end-screen").classList.contains("active")))) await page.keyboard.press("KeyF");
await finVisible();
ok(await visible("#end-pseudo") && !(await visible("#end-insta")), "écran de fin : le pseudo est demandé, pas encore l'Insta");
ok(!(await visible("#end-concours")), "pas de classement sans pseudo");
const tailles = await page.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); return { champ: Math.round(r("#end-pseudo-input").width), bouton: Math.round(r("#end-pseudo-ok").right), carte: Math.round(r("#replay-button").right) }; });
ok(tailles.champ >= 150 && tailles.bouton <= tailles.carte, "le champ est large et « OK » tient dans la carte", JSON.stringify(tailles));
await page.screenshot({ path: `${sorties}71a-fin-pseudo.png` });
const attente = await page.evaluate(() => JSON.parse(localStorage.getItem("jp2ScoreAttente") || "null"));
ok(scores.length === 0 && attente && attente.metres > 0, "aucun score envoyé, il attend dans le téléphone", attente ? `${Math.round(attente.metres)} pts` : "rien");

// Fermer sans répondre et revenir : toujours neuf, une course plus courte ne
// remplace pas le meilleur score en attente.
await page.evaluate(() => { const c = JSON.parse(localStorage.getItem("jp2ScoreAttente")); c.metres = 54321; localStorage.setItem("jp2ScoreAttente", JSON.stringify(c)); });
await page.goto(`http://localhost:${port}/?debug&base&ligue=${secretDe("GAMERS")}`);
await pret();
await page.waitForFunction(() => !document.getElementById("step1-next").disabled, null, { timeout: 20000 });
ok(!(await visible("#pseudo-input")), "deuxième visite sans pseudo, par une invitation : toujours aucun champ");
await rouler();
await page.waitForTimeout(500);
ok(membres.length === 1, "l'invité n'entre pas dans la ligue sans pseudo");
await page.keyboard.press("KeyF");
await finVisible();
ok(await visible("#end-pseudo"), "le pseudo est redemandé");
// Le clavier ouvert ne cache pas le champ.
await page.tap("#end-pseudo-input");
await page.setViewportSize({ width: 375, height: 420 }); await page.waitForTimeout(500);
const champ = await page.evaluate(() => { const r = document.getElementById("end-pseudo-input").getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom), innerHeight]; });
ok(champ[0] >= 0 && champ[1] <= champ[2], "clavier ouvert : le champ reste en vue", champ.join(" / "));
await page.screenshot({ path: `${sorties}71b-fin-pseudo-clavier.png` });
await page.press("#end-pseudo-input", "Enter");
ok(await visible("#end-pseudo"), "Entrée sur un champ vide ne valide rien");
await page.fill("#end-pseudo-input", "@neuf");
await page.press("#end-pseudo-input", "Enter");
await page.setViewportSize({ width: 375, height: 812 });
for (let i = 0; i < 100 && !scores.length; i++) await page.waitForTimeout(50);
await page.waitForTimeout(800);
ok(await page.evaluate(() => localStorage.getItem("jp2Pseudo") === "neuf"), "pseudo enregistré sans l'@");
ok(scores.length === 1 && scores[0].pseudo === "neuf" && scores[0].metres === 54321, "un seul score envoyé, le meilleur, sous le pseudo", JSON.stringify(scores.map((x) => [x.code, x.pseudo, x.metres])));
ok(membres.some((m) => m.pseudo === "neuf" && m.code === "GAMERS") && scores[0] && scores[0].code === "GAMERS", "l'invité entre dans la ligue, son score avec");
ok(await page.evaluate(() => !localStorage.getItem("jp2ScoreAttente")), "plus rien en attente");
ok(await visible("#end-concours"), "sa place au classement s'affiche");
ok(await page.evaluate(() => document.getElementById("end-screen").classList.contains("active") && !document.getElementById("overlay").classList.contains("hidden")), "Entrée ne relance pas la course");
e = await evts();
ok(["pseudo_demande", "pseudo_donne"].every((t) => e.some((x) => x.type === t)) && e.filter((x) => x.type === "inscription").length === 1, "pseudo_demande, pseudo_donne, une inscription");
ok(e.some((x) => x.type === "champ" && x.d.champ === "pseudo_fin" && x.d.action === "rempli") && !JSON.stringify(e.filter((x) => x.type === "champ")).includes("neuf"), "champ pseudo_fin noté, jamais sa valeur");

// 4 bis. L'Insta prend la place du pseudo, une fois.
ok(!(await visible("#end-pseudo")) && (await visible("#end-insta")), "l'Insta est demandé à la place du pseudo");
await page.screenshot({ path: `${sorties}71-fin-insta.png` });
const placeReplay = await page.evaluate(() => { const b = document.getElementById("replay-button"); b.scrollIntoView({ block: "nearest" }); const r = b.getBoundingClientRect(); return r.bottom <= innerHeight; });
ok(placeReplay, "REJOUER reste atteignable");
e = await evts();
ok(e.some((x) => x.type === "insta_demandee"), "insta_demandee noté");
await page.tap("#end-insta-input");
await page.fill("#end-insta-input", "@neuf.mp3");
await page.press("#end-insta-input", "Enter");
await page.waitForTimeout(300);
ok(await page.evaluate(() => localStorage.getItem("jp2Insta") === "neuf.mp3"), "Insta enregistré sans l'@", await page.evaluate(() => localStorage.getItem("jp2Insta")));
ok(await page.evaluate(() => (localStorage.getItem("jp2Fiche") || "").includes("neuf.mp3")), "la fiche de contact part avec l'Insta");
ok(!(await visible("#end-insta")), "la demande disparaît une fois remplie");
e = await evts();
ok(e.some((x) => x.type === "insta_donnee"), "insta_donnee noté");
ok(e.some((x) => x.type === "champ" && x.d.champ === "insta_fin" && x.d.action === "touche"), "champ insta_fin touché noté");

// 5. Sortie : pagehide noté une seule fois, même s'il suit un visibilitychange.
await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false })));
await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false })));
e = await evts();
const sorties2 = e.filter((x) => x.type === "cachee");
ok(sorties2.length === 1 && sorties2[0].d.via === "pagehide" && sorties2[0].d.ou === "fin", "pagehide : une ligne « cachee » via pagehide, où = fin", JSON.stringify(sorties2.map((x) => [x.d.via, x.d.ou])));

// 6. Rechargement : un habitué n'est plus en départ rapide (l'écran de fin
// n'a plus de bouton Menu).
await page.reload();
await page.waitForFunction(() => !document.getElementById("overlay").hasAttribute("inert"), null, { timeout: 20000 });
ok(await page.evaluate(() => document.getElementById("onboarding").dataset.step === "3" && !document.getElementById("onboarding").classList.contains("rapide")), "au rechargement : étape cycliste, plus de départ rapide");
await page.click("#step3-profil");
await page.waitForTimeout(300);
ok(await visible("#insta-input") && (await page.inputValue("#insta-input")) === "neuf.mp3", "Mon profil : l'Insta est là, prérempli");
ok((await page.textContent("#step1-next")).trim() === "Continuer", "Mon profil : le bouton redevient « Continuer »");
// Un habitué sans Insta n'est pas renvoyé à l'étape 1.
await page.evaluate(() => localStorage.removeItem("jp2Insta"));
await page.reload();
await page.waitForFunction(() => !document.getElementById("overlay").hasAttribute("inert"), null, { timeout: 20000 });
ok(await page.evaluate(() => document.getElementById("onboarding").dataset.step === "3"), "pseudo sans Insta : directement à l'étape cycliste");

console.log(erreurs.length ? "ERREURS :\n" + erreurs.join("\n") : "aucune erreur JS");
verdict(!erreurs.length && !echecs.length, echecs.length ? `départ rapide : ${echecs.length} point(s) en échec — ${echecs.join(" ; ")}` : "un bouton et on roule, pseudo puis Insta demandés à la fin, mort/champs/sortie notés");
await navigateur.close(); await serveur.close();
