// depart-rapide.mjs — Le joueur neuf : un pseudo, et il roule.
// Premier passage : l'étape 1 ne montre QUE le pseudo, son bouton lance la
// course (ni Insta, ni cycliste, ni ligue avant). L'Insta est demandé sur
// l'écran de fin, puis ne l'est plus. Les événements de suivi ajoutés avec
// (champ touché/rempli, départ rapide, cause de la mort, sortie par pagehide)
// sont relus dans `window.__evenements`.
//   node outils/depart-rapide.mjs
import { createServer } from "vite";
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { verdict } from "./verdict.mjs";

const racine = fileURLToPath(new URL("..", import.meta.url));
const sorties = fileURLToPath(new URL("./sorties/", import.meta.url));
mkdirSync(sorties, { recursive: true });
const serveur = await createServer({ root: racine, logLevel: "error", server: { port: 5191, strictPort: false, hmr: false, watch: { ignored: ["**/*"] } } });
await serveur.listen();
const port = serveur.config.server.port;
const navigateur = await chromium.launch({ channel: "chrome", headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });
const page = await (await navigateur.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
const erreurs = [];
page.on("pageerror", (e) => erreurs.push(e.stack || e.message));
const echecs = [];
const ok = (c, quoi, detail = "") => { console.log(`${c ? "  ✓" : "  ✗"} ${quoi}${detail ? ` — ${detail}` : ""}`); if (!c) echecs.push(quoi); };
const evts = () => page.evaluate(() => (window.__evenements || []).map((e) => ({ type: e.type, d: e.details || {} })));
const visible = (sel) => page.evaluate((sel) => { const el = document.querySelector(sel); return !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden"; }, sel);

// Joueur neuf : rien dans le téléphone.
await page.addInitScript(() => { if (sessionStorage.getItem("vide")) return; sessionStorage.setItem("vide", "1"); localStorage.clear(); });
await page.goto(`http://localhost:${port}/?debug`);
await page.waitForFunction(() => !document.getElementById("overlay").hasAttribute("inert"), null, { timeout: 20000 });

// 1. L'étape 1 : le pseudo seul.
ok(await page.evaluate(() => document.getElementById("onboarding").dataset.step === "1"), "un joueur neuf arrive sur l'étape pseudo");
ok(await visible("#pseudo-input"), "le champ pseudo est là");
ok(!(await visible("#insta-input")) && !(await visible("#ville-input")) && !(await visible("#plus-contact")), "ni Insta, ni village, ni email au premier départ");
ok((await page.textContent("#step1-next")).trim() === "Jouer", "le bouton dit « Jouer »", await page.textContent("#step1-next"));
ok(await page.isDisabled("#step1-next"), "bouton éteint tant que le pseudo est vide");
await page.screenshot({ path: `${sorties}70-depart-rapide.png` });
await page.tap("#pseudo-input");
await page.fill("#pseudo-input", "neuf");
ok(!(await page.isDisabled("#step1-next")), "un pseudo suffit à allumer le bouton");

// 2. Entrée = la course part (par l'explication), sans cycliste ni ligue.
await page.press("#pseudo-input", "Enter");
for (let i = 0; i < 40 && !(await page.evaluate(() => window.__pote && window.__pote.estDemarre())); i++) {
  await page.evaluate(() => { const b = document.getElementById("explication"); if (b && !b.classList.contains("hidden")) b.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); });
  await page.waitForTimeout(250);
}
ok(await page.evaluate(() => window.__pote && window.__pote.estDemarre()), "la course démarre depuis l'étape pseudo");
let e = await evts();
const etapes = e.filter((x) => x.type === "menu_etape").map((x) => x.d.etape);
ok(!etapes.includes("ligue") && !etapes.includes("cycliste"), "ni l'étape ligue ni l'étape cycliste avant la course", etapes.join(", "));
ok(e.some((x) => x.type === "depart_rapide"), "événement depart_rapide");
ok(e.some((x) => x.type === "champ" && x.d.champ === "pseudo" && x.d.action === "touche"), "champ pseudo touché noté");
ok(e.some((x) => x.type === "champ" && x.d.champ === "pseudo" && x.d.action === "rempli"), "champ pseudo rempli noté");
ok(!JSON.stringify(e.filter((x) => x.type === "champ")).includes("neuf"), "la valeur saisie n'est jamais envoyée");
ok(e.some((x) => x.type === "inscription"), "inscription notée au départ");
ok(await page.evaluate(() => localStorage.getItem("jp2Pseudo") === "neuf" && !localStorage.getItem("jp2Insta")), "pseudo enregistré, pas d'Insta");

// 3. Un choc sans pote : la mort dit ce qui a tué.
await page.evaluate(() => window.__pote.videoDemarrer());
await page.evaluate(() => { const P = window.__pote; P.videoAvance(P.clock.now() + 6); let n = 0; const mort = () => (window.__evenements || []).some((x) => x.type === "mort");
  while (!mort() && n++ < 12) { P.choc("tracteur"); if (!mort()) P.videoAvance(P.clock.now() + 3); } });
e = await evts();
const mort = e.find((x) => x.type === "mort");
ok(Boolean(mort && mort.d.cause === "tracteur"), "la mort porte sa cause", mort ? `cause=${mort.d.cause} à ${mort.d.temps} s` : "aucune mort");

// 4. Fin de course : l'Insta est demandé, une fois.
await page.evaluate(() => { const s = document.getElementById("revive-sheet"); if (s && s.classList.contains("visible")) document.getElementById("revive-decline").click(); });
await page.waitForTimeout(300);
if (!(await page.evaluate(() => document.getElementById("end-screen").classList.contains("active")))) await page.keyboard.press("KeyF");
await page.waitForFunction(() => document.getElementById("end-screen").classList.contains("active") && document.getElementById("overlay").classList.contains("visible"), null, { timeout: 20000 });
await page.waitForTimeout(800);
ok(await visible("#end-insta"), "écran de fin : la demande d'Insta est là");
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

// 6. Retour au menu puis rechargement : un habitué n'est plus en départ rapide.
await page.click("#end-menu");
await page.waitForTimeout(400);
ok(await page.evaluate(() => document.getElementById("onboarding").dataset.step === "3"), "Menu → l'étape cycliste");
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
verdict(!erreurs.length && !echecs.length, echecs.length ? `départ rapide : ${echecs.length} point(s) en échec — ${echecs.join(" ; ")}` : "un pseudo et on roule, l'Insta demandé à la fin, mort/champs/sortie notés");
await navigateur.close(); await serveur.close();
