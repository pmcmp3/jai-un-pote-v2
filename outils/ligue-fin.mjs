// La ligue depuis l'écran de fin : un joueur parti sans rien écrire crée la
// sienne après la course, le lien partagé la porte, et un nom déjà pris ne
// fait entrer personne (ligues fermées). Base simulée : rien ne sort.
import { createServer } from "vite";
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { verdict } from "./verdict.mjs";
import { rpcLigue, secretDe } from "./base-ligues.mjs";

const racine = fileURLToPath(new URL("..", import.meta.url));
const sorties = fileURLToPath(new URL("./sorties/", import.meta.url));
mkdirSync(sorties, { recursive: true });
const serveur = await createServer({ root: racine, logLevel: "error", server: { host: "localhost", port: 5187, strictPort: false, hmr: false, watch: { ignored: ["**/*"] } } });
await serveur.listen();
const port = serveur.httpServer.address().port;
const navigateur = await chromium.launch({ channel: "chrome", headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });
const echecs = [], erreurs = [];
const ok = (c, quoi, detail = "") => { console.log(`${c ? "  ✓" : "  ✗"} ${quoi}${detail ? ` — ${detail}` : ""}`); if (!c) echecs.push(quoi); };

async function joueurEnFin() {
  const ligues = [{ code: "GAMERS", nom: "Gamers" }], membres = [{ code: "GAMERS", pseudo: "lola", skin: null }], scores = [];
  const contexte = await navigateur.newContext({ viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true });
  await contexte.addInitScript(() => { window.__partages = []; navigator.share = async (d) => { window.__partages.push(d); }; });
  const page = await contexte.newPage();
  page.on("pageerror", (e) => erreurs.push(e.stack || e.message));
  await contexte.route(/supabase\.co/, (route) => {
    const r = route.request(), u = new URL(r.url()), table = u.pathname.split("/").pop();
    const code = (u.searchParams.get("code") || "").replace("eq.", "");
    if (r.method() !== "GET") {
      const corps = JSON.parse(r.postData() || "{}");
      const rep = rpcLigue({ ligues, membres }, table, corps);
      if (rep !== undefined) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(rep) });
      ({ ligues, ligue_membres: membres, ligue_scores: scores }[table] || []).push(corps);
      return route.fulfill({ status: 201, body: "" });
    }
    const lu = table === "ligues" ? ligues.filter((l) => l.code === code) : table === "ligue_membres" ? membres.filter((m) => m.code === code) : [];
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(lu) });
  });
  await page.goto(`http://localhost:${port}/?debug&base`);
  await page.waitForFunction(() => !document.getElementById("overlay").hasAttribute("inert") && !document.getElementById("step1-next").disabled, null, { timeout: 20000 });
  await page.click("#step1-next");
  for (let i = 0; i < 60 && !(await page.evaluate(() => window.__pote && window.__pote.estDemarre())); i++) {
    await page.evaluate(() => { const b = document.getElementById("explication"); if (b && !b.classList.contains("hidden")) b.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); });
    await page.waitForTimeout(250);
  }
  await page.waitForTimeout(500);
  await page.keyboard.press("KeyF");
  await page.waitForFunction(() => document.getElementById("end-screen").classList.contains("active") && document.getElementById("overlay").classList.contains("visible"), null, { timeout: 15000 });
  await page.waitForTimeout(500);
  return { page, ligues, membres, scores };
}
const bouton = (page) => page.evaluate(() => document.querySelector("#end-ligue-partager .share-inner > span").textContent.replace(/\u00a0/g, " "));
const texte = (page) => page.evaluate(() => document.getElementById("end-creer-texte").textContent.replace(/\u00a0/g, " "));
async function pseudo(page, nom) { await page.fill("#end-pseudo-input", nom); await page.press("#end-pseudo-input", "Enter"); await page.waitForTimeout(600); }

{ // 1. Créer sa ligue.
  const { page, ligues, membres } = await joueurEnFin();
  ok(await bouton(page) === "Créer ma ligue", "sans ligue, le bouton dit « Créer ma ligue »", await bouton(page));
  await page.tap("#end-ligue-partager");
  ok(await page.evaluate(() => document.activeElement.id === "end-pseudo-input"), "sans pseudo, il amène au pseudo");
  await pseudo(page, "neuf");
  await page.tap("#end-ligue-partager");
  ok(await page.isVisible("#end-creer-input"), "avec un pseudo, le champ du nom s'ouvre");
  await page.fill("#end-creer-input", "ab"); await page.tap("#end-creer-ok");
  ok((await texte(page)).includes("3 lettres"), "nom trop court refusé");
  await page.fill("#end-creer-input", "Les Copains");
  await page.screenshot({ path: `${sorties}72a-ligue-fin.png` });
  await page.tap("#end-creer-ok"); await page.waitForTimeout(600);
  ok(ligues.some((l) => l.code === "LESCOPAINS" && l.createur === "neuf") && membres.some((m) => m.code === "LESCOPAINS" && m.pseudo === "neuf"), "la ligue est créée, le joueur dedans");
  ok((await texte(page)).includes("est créée") && await bouton(page) === "Inviter des potes" && await page.isVisible("#end-ligue-partager"), "le bouton redevient « Inviter des potes »", `${await texte(page)} / ${await bouton(page)}`);
  await page.screenshot({ path: `${sorties}72b-ligue-fin-creee.png` });
  await page.tap("#end-ligue-partager"); await page.waitForTimeout(200);
  const url = await page.evaluate(() => (window.__partages[0] || {}).url);
  ok((url || "").endsWith(`ligue=${secretDe("LESCOPAINS").toLowerCase()}`), "le lien partagé porte le secret de la ligue", url);
}
{ // 2. Le nom d'une ligue existante.
  const { page, ligues, membres } = await joueurEnFin();
  await pseudo(page, "max");
  await page.tap("#end-ligue-partager");
  await page.fill("#end-creer-input", "Gamers"); await page.tap("#end-creer-ok"); await page.waitForTimeout(500);
  ok((await texte(page)).includes("existe déjà") && (await page.textContent("#end-creer-ok")).trim() === "Créer", "nom déjà pris : il dit de demander le lien", await texte(page));
  await page.tap("#end-creer-ok"); await page.waitForTimeout(500);
  ok(!membres.some((m) => m.pseudo === "max") && ligues.length === 1, "insister ne fait pas entrer dans la ligue existante");
}
{ // 3. Revenir sans avoir laissé de pseudo : la ligue est quand même sur le chemin.
  const { page } = await joueurEnFin();
  await page.goto(`http://localhost:${port}/?debug&base&src=ig-dm`);
  await page.waitForFunction(() => !document.getElementById("overlay").hasAttribute("inert"), null, { timeout: 20000 });
  ok(await page.isVisible("#pseudo-input") && !(await page.evaluate(() => document.getElementById("onboarding").classList.contains("rapide"))), "au retour sans pseudo : il est demandé");
  await page.fill("#pseudo-input", "retour"); await page.click("#step1-next"); await page.waitForTimeout(300);
  ok(await page.isVisible("#play-button") && (await page.textContent("#play-button")).trim() === "Continuer", "puis le cycliste");
  await page.click("#play-button"); await page.waitForTimeout(300);
  ok(await page.evaluate(() => document.getElementById("onboarding").dataset.step === "2") && await page.isVisible("#ligue-nom"), "puis la ligue");
  await page.screenshot({ path: `${sorties}72c-retour-ligue.png` });
}
ok(erreurs.length === 0, "aucune erreur JavaScript", erreurs[0]);
await navigateur.close();
await serveur.close();
verdict(!echecs.length, echecs.length ? `ligue sur l'écran de fin : ${echecs.join(" ; ")}` : "la ligue se crée depuis l'écran de fin, le lien la porte, un nom pris ne fait entrer personne");
