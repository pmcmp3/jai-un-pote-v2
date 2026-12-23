// base-ligues.mjs — Les fonctions « ligues fermées » de la base, simulées pour
// les tests de navigateur (le vrai SQL, lui, est testé par sql-concours.mjs).
// `base` = { ligues: [...], membres: [...] }, modifiés comme le ferait Supabase.
export const secretDe = (code) => `K7${code}ZZZZZZ`.slice(0, 8);
export function rpcLigue(base, fonction, p) {
  const entrer = (l) => {
    const pris = base.membres.some((m) => m.code === l.code && m.pseudo === p.p_pseudo);
    if (!pris) base.membres.push({ code: l.code, pseudo: p.p_pseudo, skin: p.p_skin || null, created_at: new Date().toISOString() });
    // Comme en base : le téléphone qui entre est retenu.
    (base.telephones = base.telephones || []).push(`${l.code}/${p.p_appareil}`);
    return pris;
  };
  const rendre = (l, pris) => ({ code: l.code, nom: l.nom, ouverte: false, secret: secretDe(l.code), pris });
  if (fonction === "ligue_creer") {
    if (base.ligues.some((l) => l.code === p.p_code)) return { erreur: "pris" };
    const l = { code: p.p_code, nom: p.p_nom, createur: p.p_pseudo };
    base.ligues.push(l);
    entrer(l);
    return rendre(l, false);
  }
  if (fonction === "ligue_rejoindre") {
    const parNom = base.ligues.find((l) => l.code === p.p_cle), l = base.ligues.find((l) => secretDe(l.code) === p.p_cle) || parNom;
    if (!l) return { erreur: "inexistante" };
    // Par le nom : seulement si CE téléphone (base.telephones) est déjà membre.
    if (l === parNom && !(base.telephones || []).includes(`${l.code}/${p.p_appareil}`)) return { erreur: "fermee", nom: l.nom };
    if (!p.p_pseudo) return rendre(l, false);
    return rendre(l, entrer(l));
  }
  if (fonction === "ligue_presences") return base.presences || [];
  return undefined;
}
