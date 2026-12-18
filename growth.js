// Personal Growth — dimensions, matrice de décision, valeurs, besoins et convictions (ERP Groupe Lounici). Aucune dépendance hormis le client Supabase de lens-cloud.js.
// Données : tables pg_decisions, pg_valeurs, pg_besoins et pg_convictions (supabase/growth.sql), privées à chaque compte par RLS.
// Sans configuration Supabase : mode local, données dans ce navigateur (localStorage « erp.growth »).
(function () {
  "use strict";

  const CATEGORIES = { professionnelle: "Professionnelle", relationnelle: "Relationnelle", personnelle: "Personnelle" }; // anciennes catégories des décisions, avant les dimensions
  const RESULTATS = { reussie: "Réussie", non_reussie: "Non réussie" };
  const TYPES = { forte_probabilite: "Opportunité à forte probabilité", a_construire: "Opportunité à construire", pari_audacieux: "Pari audacieux" };
  const QUESTIONS = [
    "Est-ce que je continuerais à la valoriser si personne ne m’observait ?",
    "Est-ce que sa violation provoque un sentiment profond de désalignement en moi ?",
    "Suis-je disposée à faire des sacrifices pour la préserver ?",
    "Est-ce que j’admire cette valeur chez les autres ?",
    "Est-ce qu’elle donne du sens à mes décisions ?",
  ];
  const LOCAL_KEY = "erp.growth", T = { decisions: "pg_decisions", valeurs: "pg_valeurs", convictions: "pg_convictions", besoins: "pg_besoins" }, VUES = ["dimensions", "dimension", "decisions", "strategie", "valeurs", "besoins", "convictions"];
  // convictions par dimension : une colonne par dimension (mêmes noms que la page Dimensions) ; celles inscrites par le formulaire (table pg_convictions) s'ajoutent à leur colonne
  const CONVICTIONS_DIM = [
    ["Identité", [
      "Je crois qu’être aligné avec ses valeurs et principes permet de se regarder dans le miroir malgré tout",
      "Je crois que l’amour doit être exprimé pleinement et sincèrement, sans retenue ni calcul. Cependant, lorsque cet amour n’est pas accueilli ou partagé, il faut savoir se retirer avec dignité",
      "Je crois que ma vocation est de contribuer à l’amélioration de la vie des autres.",
      "Je crois qu’il est possible de construire une vie harmonieuse sans devoir constamment souffrir.",
      "Je crois que nous avons la capacité de transformer notre existence lorsque nous comprenons comment agir",
    ]],
    ["Physique", [
      "Je crois que mon corps est un temple dont j’ai la responsabilité de prendre soin.",
    ]],
    ["Spirituelle", [
      "Je crois que les mauvais événements de la vie sont une opportunité d’apprentissage pour nous permettre de shifter de saison/chapitre",
      "Je crois que Dieu ne fait rien sans raison.",
      "Je crois avoir une vocation spirituelle particulière et une sensibilité à ce que je perçois comme des messages divins.",
    ]],
    ["Professionnelle", [
      "Je crois que la réussite repose davantage sur un travail intelligent et structuré que sur l’acharnement",
      "Je crois que la richesse est un instrument de liberté et non une fin en soi.",
      "Je crois que la richesse constitue un levier pour améliorer le monde, au-delà de mon confort personnel",
    ]],
    ["Sociale et Famille", [
      "Je crois que ma mère me porte un amour inconditionnel.",
      "Je crois que ma famille proche souhaite sincèrement mon bien.",
    ]],
    ["Intellectuelle et créative", [
      "Je crois que la connaissance est une grande source de pouvoir.",
      "Je crois que notre capacité à créer et à exprimer notre singularité est ce qui nous rend uniques.",
    ]],
  ];
  const BESOINS = ["La reconnaissance", "L’accomplissement", "L’attribution"]; // besoins de départ ; ceux inscrits par le formulaire (table pg_besoins) s’ajoutent à la suite
  // dimensions de la tarte : nom et couleur (palette catégorielle validée, six teintes dans un ordre fixe)
  const DIMENSIONS = [
    ["Identité", "#257de0"], ["Physique", "#f47230"], ["Spirituelle", "#00b894"],
    ["Professionnelle", "#f2a600"], ["Sociale et Famille", "#ee7fac"], ["Intellectuelle et créative", "#008a17"],
  ];
  // anciens noms de colonnes des convictions, ramenés aux dimensions
  const ANCIENNES_DIM = { Personnelle: "Identité", Sociale: "Sociale et Famille", Intellectuelle: "Intellectuelle et créative" };
  const dimDe = (x) => ANCIENNES_DIM[x.dimension] || x.dimension || "";
  const optionsDim = () => DIMENSIONS.map(([dim]) => '<option value="' + esc(dim) + '">' + esc(dim) + "</option>").join("");

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : "id-" + Date.now() + "-" + Math.random().toString(16).slice(2));
  const chips = (l) => (l || []).map((t) => '<span class="chip">' + esc(t) + "</span>").join("");
  const ouiNon = (b) => '<span class="' + (b ? "oui" : "non") + '">' + (b ? "Oui" : "Non") + "</span>";
  const score = (v) => [1, 2, 3, 4, 5].reduce((t, n) => t + (v["q" + n] ? 1 : -1) * (+v["q" + n + "_n"] || 0), 0);

  function toast(msg, ok) {
    const t = document.createElement("div"); t.className = "toast" + (ok === false ? " err" : ""); t.textContent = msg;
    $("#toasts").appendChild(t); setTimeout(() => t.remove(), ok === false ? 5200 : 2800);
  }
  let pending = 0;
  function sync(delta) { pending += delta; $("#sync").textContent = pending > 0 ? "Enregistrement…" : S.cloud ? "Enregistré en ligne" : "Enregistré dans ce navigateur"; }

  const S = { cloud: !!(window.LensCloud && LensCloud.enabled), me: null, decisions: [], valeurs: [], convictions: [], besoins: [], vue: "dimensions", dim: null, edit: null, strat: null, recherche: "" };

  // ───────────────────────── stockage ─────────────────────────
  const tableManquante = (e) => e && (e.code === "42P01" || e.code === "PGRST205" || /does not exist|schema cache|Could not find the table/i.test(e.message || ""));
  const Local = {
    read() { try { return Object.assign({ decisions: [], valeurs: [], convictions: [], besoins: [] }, JSON.parse(localStorage.getItem(LOCAL_KEY))); } catch (_) { return { decisions: [], valeurs: [], convictions: [], besoins: [] }; } },
    write(d) { try { localStorage.setItem(LOCAL_KEY, JSON.stringify(d)); } catch (_) { toast("Stockage du navigateur indisponible", false); } },
  };
  const Store = {
    async load() {
      if (!S.cloud) { const d = Local.read(); S.decisions = d.decisions; S.valeurs = d.valeurs; S.convictions = d.convictions; S.besoins = d.besoins; return; }
      const c = await LensCloud.client();
      const r = await Promise.all(Object.keys(T).map((k) => c.from(T[k]).select("*").order("cree_le", { ascending: false })));
      for (const x of r) if (x.error) throw x.error;
      [S.decisions, S.valeurs, S.convictions, S.besoins] = r.map((x) => x.data || []);
    },
    async insert(k, row) {
      if (!S.cloud) { const d = Local.read(), r = Object.assign({ id: uid(), cree_le: new Date().toISOString() }, row); d[k].unshift(r); Local.write(d); return r; }
      const c = await LensCloud.client(); const { data, error } = await c.from(T[k]).insert(row).select().single(); if (error) throw error; return data;
    },
    async update(k, id, patch) {
      if (!S.cloud) { const d = Local.read(), r = d[k].find((x) => x.id === id); if (!r) throw new Error("Introuvable"); Object.assign(r, patch); Local.write(d); return r; }
      const c = await LensCloud.client(); const { data, error } = await c.from(T[k]).update(patch).eq("id", id).select().single(); if (error) throw error; return data;
    },
    async remove(k, id) {
      if (!S.cloud) { const d = Local.read(); d[k] = d[k].filter((x) => x.id !== id); Local.write(d); return; }
      const c = await LensCloud.client(); const { error } = await c.from(T[k]).delete().eq("id", id); if (error) throw error;
    },
  };

  // ───────────────────────── affichage ─────────────────────────
  function route() {
    const h = decodeURIComponent(location.hash.slice(1)), d = /^dim-(\d)$/.exec(h), st = /^strategie-(.+)$/.exec(h);
    S.dim = d && DIMENSIONS[+d[1]] ? +d[1] : null;
    S.strat = st ? st[1] : null;
    S.vue = S.dim != null ? "dimension" : S.strat ? "strategie" : VUES.includes(h) ? h : "dimensions";
    VUES.forEach((v) => { $("#v-" + v).hidden = v !== S.vue; });
    $$(".side-nav a").forEach((a) => a.classList.toggle("on", a.dataset.nav === S.vue || (S.vue === "dimension" && a.dataset.nav === "dimensions")));
    if (S.vue === "dimension") renderDim();
    if (S.vue === "strategie") renderStrat();
    $("#app").classList.remove("menu");
  }
  // cercle « Fait » : bouton dans la première colonne, bleu violet quand la décision est faite (elle reste inscrite)
  const cercleFait = (d) => '<td class="fait"><button type="button" class="check' + (d.fait ? " on" : "") + '" data-fait="' + esc(d.id) + '" aria-pressed="' + (d.fait ? "true" : "false") + '" title="' + (d.fait ? "Fait" : "Marquer comme fait") + '"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"/></svg></button></td>';
  const ligneDecision = (d, dim) => '<tr data-id="' + esc(d.id) + '"' + (d.fait ? ' class="done"' : "") + '>' + cercleFait(d) + '<td class="t">' + esc(d.decision) + "</td>" + (dim ? "<td>" + esc(d.dimension || CATEGORIES[d.categorie] || d.categorie) + "</td>" : "") +
    "<td>" + esc(TYPES[d.type] || d.type) + "</td><td>" + ouiNon(d.principes) + '</td><td class="chips">' + chips(d.sources) + "</td><td>" + ouiNon(d.priere) + '</td><td class="txt">' + esc(d.reponse) +
    "</td><td>" + (d.resultat ? '<span class="' + (d.resultat === "reussie" ? "oui" : "non") + '">' + esc(RESULTATS[d.resultat] || d.resultat) + "</span>" : "") + "</td></tr>";
  const plat = (v) => String(v == null ? "" : v).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const texteDecision = (d) => plat([d.decision, d.dimension || CATEGORIES[d.categorie] || d.categorie, TYPES[d.type] || d.type, d.principes ? "oui" : "non", (d.sources || []).join(" "), d.priere ? "oui" : "non", d.reponse, RESULTATS[d.resultat] || d.resultat, d.fait ? "fait" : ""].join(" "));
  function decisionsFiltrees() {
    const mots = plat(S.recherche).split(/\s+/).filter(Boolean);
    if (!mots.length) return S.decisions;
    return S.decisions.filter((d) => { const t = texteDecision(d); return mots.every((m) => t.includes(m)); });
  }
  function render() {
    const liste = decisionsFiltrees();
    $("#rows").innerHTML = liste.length
      ? liste.map((d) => ligneDecision(d, true)).join("")
      : '<tr><td colspan="9" class="empty-state">' + (S.decisions.length ? "Aucune décision ne correspond à « " + esc(S.recherche.trim()) + " »." : "Aucune décision inscrite.") + "</td></tr>";
    const toutes = [...new Set(S.decisions.flatMap((d) => d.sources || []))].sort((a, b) => a.localeCompare(b, "fr"));
    $("#src-list").innerHTML = toutes.map((t) => '<option value="' + esc(t) + '">').join("");

    // priorité : score = somme des notes 1-5 (positives pour un Oui, négatives pour un Non) ; la plus haute en premier, puis la plus ancienne
    const classees = S.valeurs.slice().sort((a, b) => score(b) - score(a) || String(a.cree_le).localeCompare(String(b.cree_le)));
    $("#val-rows").innerHTML = classees.length
      ? classees.map((v, i) => '<tr><td class="t">' + esc(v.valeur) + "</td><td>" + esc(dimDe(v)) + '</td><td class="txt">' + esc(v.origine) + "</td>" + [1, 2, 3, 4, 5].map((n) => "<td>" + ouiNon(v["q" + n]) + (v["q" + n + "_n"] ? '<small class="deg-n">' + v["q" + n + "_n"] + "/5</small>" : "") + "</td>").join("") + '<td class="rang">' + (i + 1) + "</td></tr>").join("")
      : '<tr><td colspan="9" class="empty-state">Aucune valeur inscrite.</td></tr>';

    // besoins : ceux du code, puis ceux inscrits (les plus anciens d'abord)
    $("#bes-rows").innerHTML = BESOINS.map((b) => ({ besoin: b, description: "" })).concat(S.besoins.slice().reverse())
      .map((b) => '<tr><td class="t">' + esc(b.besoin) + "</td><td>" + esc(dimDe(b)) + '</td><td class="txt">' + esc(b.description) + "</td></tr>").join("");

    // convictions : celles du code, puis celles inscrites (les plus anciennes d'abord) dans la colonne de leur dimension
    $("#conv-dims").innerHTML = CONVICTIONS_DIM.map(([dim]) => '<div class="dim-col"><h2 class="col-t">' + esc(dim) + "</h2>" + convictionsDe(dim).map(citation).join("") + "</div>").join("");
    if (S.vue === "dimension") renderDim();
  }
  const citation = (c) => '<blockquote class="quote"><span class="qm" aria-hidden="true">“</span><p>' + esc(c) + "</p></blockquote>";
  // convictions d'une dimension : celles du code, puis celles inscrites (les plus anciennes d'abord)
  function convictionsDe(dim) {
    const base = (CONVICTIONS_DIM.find(([d]) => d === dim) || [dim, []])[1];
    return base.concat(S.convictions.slice().reverse().filter((c) => dimDe(c) === dim).map((c) => c.conviction));
  }
  // page d'une dimension : ses valeurs, besoins, convictions et décisions
  function renderDim() {
    const [nom, coul] = DIMENSIONS[S.dim], vide = (n, txt) => '<tr><td colspan="' + n + '" class="empty-state">' + txt + "</td></tr>";
    $("#dim-titre").innerHTML = '<span class="dim-point" style="background:' + coul + '"></span>' + esc(nom);
    const valeurs = S.valeurs.filter((v) => dimDe(v) === nom).sort((a, b) => score(b) - score(a) || String(a.cree_le).localeCompare(String(b.cree_le)));
    $("#dim-valeurs").innerHTML = valeurs.length
      ? valeurs.map((v, i) => '<tr><td class="t">' + esc(v.valeur) + '</td><td class="txt">' + esc(v.origine) + '</td><td class="rang">' + (i + 1) + "</td></tr>").join("")
      : vide(3, "Aucune valeur liée à cette dimension.");
    const besoins = S.besoins.slice().reverse().filter((b) => dimDe(b) === nom);
    $("#dim-besoins").innerHTML = besoins.length
      ? besoins.map((b) => '<tr><td class="t">' + esc(b.besoin) + '</td><td class="txt">' + esc(b.description) + "</td></tr>").join("")
      : vide(2, "Aucun besoin lié à cette dimension.");
    const conv = convictionsDe(nom);
    $("#dim-convictions").innerHTML = conv.length ? conv.map(citation).join("") : '<p class="empty-state">Aucune conviction liée à cette dimension.</p>';
    const decisions = S.decisions.filter((d) => dimDe(d) === nom);
    $("#dim-decisions").innerHTML = decisions.length
      ? decisions.map((d) => ligneDecision(d, false)).join("")
      : vide(7, "Aucune décision liée à cette dimension.");
  }
  function setup() {
    $("#view").innerHTML = '<div class="card setup"><h1 class="title">Une dernière étape</h1><p class="sub">La base en ligne n’a pas encore les tables de Personal Growth.</p><ol>' +
      "<li>Ouvrez Supabase → projet « Lens Diagnostic » → <b>SQL Editor</b>.</li><li>Collez le contenu du fichier <code>supabase/growth.sql</code> du dépôt <code>groupe-lounici-erp</code>, puis <b>Run</b>.</li><li>Rechargez cette page.</li></ol></div>";
  }
  function bloque(titre, texte) {
    $("#view").innerHTML = '<div class="card setup"><h1 class="title">' + esc(titre) + '</h1><p class="sub">' + esc(texte) + '</p><p style="margin-top:16px"><a class="btn black" href="index.html">Se connecter</a></p></div>';
  }

  // ───────────────────────── étiquettes « source » ─────────────────────────
  const Tags = {
    list: [],
    add(t) { t = String(t || "").trim().replace(/\s+/g, " "); if (t && !this.list.some((x) => x.toLowerCase() === t.toLowerCase())) this.list.push(t); this.draw(); },
    remove(i) { this.list.splice(i, 1); this.draw(); },
    clear() { this.list = []; this.draw(); },
    draw() {
      const box = $("#src-tags"), inp = $("#src-input");
      box.querySelectorAll(".chip").forEach((c) => c.remove());
      this.list.forEach((t, i) => { const c = document.createElement("span"); c.className = "chip"; c.innerHTML = esc(t) + '<button type="button" aria-label="Retirer" data-i="' + i + '">×</button>'; box.insertBefore(c, inp); });
    },
    init() {
      const box = $("#src-tags"), inp = $("#src-input");
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === ",") { e.preventDefault(); this.add(inp.value); inp.value = ""; }
        else if (e.key === "Backspace" && !inp.value && this.list.length) this.remove(this.list.length - 1);
      });
      inp.addEventListener("blur", () => { if (inp.value.trim()) { this.add(inp.value); inp.value = ""; } });
      box.addEventListener("click", (e) => { const b = e.target.closest("button[data-i]"); if (b) this.remove(+b.dataset.i); else inp.focus(); });
    },
  };

  // ───────────────────────── inscription ─────────────────────────
  async function enregistrer(k, row, dlg, msg) {
    sync(1);
    try { const r = await Store.insert(k, row); S[k].unshift(r); render(); dlg.close(); toast(msg); }
    catch (err) { console.error(err); toast("Inscription impossible : " + (err.message || err), false); }
    finally { sync(-1); }
  }
  async function modifier(k, id, patch, dlg, msg) {
    sync(1);
    try { const r = await Store.update(k, id, patch); const i = S[k].findIndex((x) => x.id === id); if (i >= 0) S[k][i] = r; render(); if (dlg) dlg.close(); if (msg) toast(msg); return r; }
    catch (err) { console.error(err); toast("Enregistrement impossible : " + (err.message || err), false); }
    finally { sync(-1); }
  }
  async function cocherFait(d) {
    const fait = !d.fait;
    const r = await modifier("decisions", d.id, { fait }, null, null);
    if (!r && S.cloud) toast("Colonne « fait » absente : exécutez supabase/growth.sql dans Supabase.", false);
  }
  function confirmer(titre, texte, bouton) {
    return new Promise((res) => {
      const d = $("#confirm-dlg");
      d.innerHTML = '<div class="m-in"><h3>' + esc(titre) + "</h3><p>" + esc(texte) + '</p><div class="m-foot"><button class="btn" type="button" data-c="0">Annuler</button><button class="btn black" type="button" data-c="1">' + esc(bouton) + "</button></div></div>";
      let v = false; d.onclick = (e) => { const b = e.target.closest("[data-c]"); if (b) { v = b.dataset.c === "1"; d.close(); } else if (e.target === d) d.close(); };
      d.onclose = () => res(v); d.showModal();
    });
  }
  async function supprimerDecision() {
    const d = S.decisions.find((x) => x.id === S.edit); if (!d) return;
    $("#form-dlg").close();
    const ok = await confirmer("Supprimer la décision ?", "« " + d.decision + " » et sa stratégie seront supprimées définitivement.", "Supprimer");
    if (!ok) return;
    sync(1);
    try { await Store.remove("decisions", d.id); S.decisions = S.decisions.filter((x) => x.id !== d.id); S.edit = null; render(); if (S.vue === "dimension") renderDim(); toast("Décision supprimée"); }
    catch (err) { console.error(err); toast("Suppression impossible : " + (err.message || err), false); }
    finally { sync(-1); }
  }
  function lireDecision(form) {
    const f = new FormData(form);
    return {
      decision: String(f.get("decision") || "").trim(),
      dimension: f.get("dimension"), type: f.get("type"),
      principes: f.get("principes") === "oui",
      sources: Tags.list.slice(),
      priere: f.get("priere") === "oui",
      reponse: String(f.get("reponse") || "").trim() || null,
      resultat: f.get("resultat") || null,
    };
  }
  function inscrireDecision(e) {
    e.preventDefault(); const row = lireDecision(e.target);
    if (!row.decision) return;
    if (S.edit) modifier("decisions", S.edit, row, $("#form-dlg"), "Décision modifiée");
    else enregistrer("decisions", row, $("#form-dlg"), "Décision inscrite");
  }
  // ouvrir le formulaire : vide (nouvelle décision) ou rempli avec une décision à corriger
  function ouvrirDecision(d) {
    const form = $("#dec-form"); form.reset(); Tags.clear(); S.edit = d ? d.id : null;
    $("#dec-titre").textContent = d ? "Modifier la décision" : "Nouvelle décision";
    $("#dec-submit").textContent = d ? "Enregistrer" : "Inscrire";
    $("#dec-del-btn").hidden = !d;
    if (d) {
      form.decision.value = d.decision || "";
      if (d.dimension) form.dimension.value = d.dimension;
      form.type.value = d.type || "forte_probabilite";
      $(d.principes ? "#pr-oui" : "#pr-non").checked = true;
      (d.sources || []).forEach((t) => Tags.add(t));
      $(d.priere ? "#pp-oui" : "#pp-non").checked = true;
      form.reponse.value = d.reponse || "";
      form.resultat.value = d.resultat || "";
    }
    $("#form-dlg").showModal(); $("[name=decision]").focus();
  }
  // lien « Stratégie » du formulaire : enregistre la décision, puis ouvre sa page de stratégie
  async function versStrategie(e) {
    e.preventDefault(); const form = $("#dec-form");
    if (!form.reportValidity()) return;
    const row = lireDecision(form); let r;
    if (S.edit) r = await modifier("decisions", S.edit, row, $("#form-dlg"), null);
    else { sync(1); try { r = await Store.insert("decisions", row); S.decisions.unshift(r); render(); $("#form-dlg").close(); } catch (err) { console.error(err); toast("Inscription impossible : " + (err.message || err), false); } finally { sync(-1); } }
    if (r) location.hash = "#strategie-" + r.id;
  }
  function inscrireValeur(e) {
    e.preventDefault(); const f = new FormData(e.target);
    const row = { valeur: String(f.get("valeur") || "").trim(), dimension: f.get("dimension"), origine: String(f.get("origine") || "").trim() || null };
    QUESTIONS.forEach((_, i) => { const n = i + 1; row["q" + n] = f.get("q" + n) === "oui"; row["q" + n + "_n"] = +f.get("q" + n + "_n") || null; });
    if (row.valeur) enregistrer("valeurs", row, $("#val-dlg"), "Valeur inscrite");
  }
  function inscrireBesoin(e) {
    e.preventDefault(); const f = new FormData(e.target);
    const row = { besoin: String(f.get("besoin") || "").trim(), dimension: f.get("dimension"), description: String(f.get("description") || "").trim() || null };
    if (row.besoin) enregistrer("besoins", row, $("#bes-dlg"), "Besoin inscrit");
  }
  function inscrireConviction(e) {
    e.preventDefault(); const f = new FormData(e.target);
    const row = { conviction: String(f.get("conviction") || "").trim(), dimension: f.get("dimension") };
    if (row.conviction && row.dimension) enregistrer("convictions", row, $("#conv-dlg"), "Conviction inscrite");
  }

  // ───────────────────────── stratégie d'une décision ─────────────────────────
  // page blanche : texte (titre, gras, liste), photos (bouton, collage, glisser-déposer) et schéma dessiné ; enregistrée dans pg_decisions.strategie
  let stratTimer = null;
  function renderStrat() {
    const d = S.decisions.find((x) => x.id === S.strat);
    if (!d) { location.hash = "#decisions"; return; }
    $("#strat-titre").textContent = d.decision;
    const ed = $("#strat-editor"); ed.innerHTML = String(d.strategie || "").replace(/<script[\s\S]*?<\/script>/gi, "");
    $("#strat-etat").textContent = "";
  }
  function sauverStrat() {
    clearTimeout(stratTimer); stratTimer = null; const id = S.strat; if (!id) return;
    const html = $("#strat-editor").innerHTML; $("#strat-etat").textContent = "Enregistrement…";
    Store.update("decisions", id, { strategie: html }).then((r) => {
      const i = S.decisions.findIndex((x) => x.id === id); if (i >= 0) S.decisions[i] = r; $("#strat-etat").textContent = "Enregistré";
    }).catch((err) => { console.error(err); $("#strat-etat").textContent = "Non enregistré"; toast("Enregistrement impossible : " + (err.message || err), false); });
  }
  const planifierStrat = () => { $("#strat-etat").textContent = "Modifié"; clearTimeout(stratTimer); stratTimer = setTimeout(sauverStrat, 900); };
  // image réduite (1600 px max) en JPEG, ou PNG pour les schémas, insérée au curseur
  function reduireImage(file) {
    return new Promise((res, rej) => {
      const img = new Image(); const url = URL.createObjectURL(file);
      img.onload = () => {
        const k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement("canvas");
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        res(file.type === "image/png" ? c.toDataURL("image/png") : c.toDataURL("image/jpeg", 0.85));
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error("Image illisible")); };
      img.src = url;
    });
  }
  // position du curseur dans la page, retenue pour y insérer l'image après le choix d'une photo ou le dessin d'un schéma
  let plage = null;
  function insererImage(src) {
    const ed = $("#strat-editor"), sel = window.getSelection(); ed.focus();
    const r = plage && ed.contains(plage.startContainer) ? plage : document.createRange();
    if (r !== plage) { r.selectNodeContents(ed); r.collapse(false); }
    sel.removeAllRanges(); sel.addRange(r);
    document.execCommand("insertImage", false, src); planifierStrat();
  }
  async function ajouterFichiers(files) {
    for (const f of Array.from(files || []).filter((x) => x.type.startsWith("image/"))) {
      try { insererImage(await reduireImage(f)); } catch (err) { toast(err.message, false); }
    }
  }
  function initStrat() {
    const ed = $("#strat-editor");
    document.addEventListener("selectionchange", () => { const sel = window.getSelection(); if (sel.rangeCount && ed.contains(sel.anchorNode)) plage = sel.getRangeAt(0).cloneRange(); });
    ed.addEventListener("input", planifierStrat);
    ed.addEventListener("paste", (e) => { const fs = Array.from(e.clipboardData.files || []); if (fs.length) { e.preventDefault(); ajouterFichiers(fs); } });
    ed.addEventListener("drop", (e) => { if (e.dataTransfer.files.length) { e.preventDefault(); ajouterFichiers(e.dataTransfer.files); } });
    ed.addEventListener("dragover", (e) => e.preventDefault());
    $$(".strat-bar [data-cmd]").forEach((b) => b.addEventListener("mousedown", (e) => { e.preventDefault(); ed.focus(); document.execCommand(b.dataset.cmd, false, b.dataset.val || null); planifierStrat(); }));
    $("#strat-photo-btn").onclick = () => $("#strat-photo").click();
    $("#strat-photo").onchange = (e) => { ajouterFichiers(e.target.files); e.target.value = ""; };
    window.addEventListener("beforeunload", () => { if (stratTimer) sauverStrat(); });

    // schéma : dessin au doigt ou à la souris, inséré comme image
    const cv = $("#sketch"), ctx = cv.getContext("2d"); let trace = false, vide = true;
    const effacer = () => { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, cv.width, cv.height); vide = true; };
    const pos = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
    cv.addEventListener("pointerdown", (e) => { trace = true; cv.setPointerCapture(e.pointerId); ctx.strokeStyle = $("[name=sk-c]:checked").value; ctx.lineWidth = +$("[name=sk-w]:checked").value; ctx.lineCap = ctx.lineJoin = "round"; ctx.beginPath(); ctx.moveTo(...pos(e)); });
    cv.addEventListener("pointermove", (e) => { if (!trace) return; ctx.lineTo(...pos(e)); ctx.stroke(); vide = false; });
    cv.addEventListener("pointerup", () => { trace = false; }); cv.addEventListener("pointercancel", () => { trace = false; });
    $("#strat-schema-btn").onclick = () => { effacer(); $("#sketch-dlg").showModal(); };
    $("#sketch-clear").onclick = effacer;
    $("#sketch-cancel").onclick = () => $("#sketch-dlg").close();
    $("#sketch-insert").onclick = () => { $("#sketch-dlg").close(); if (!vide) insererImage(cv.toDataURL("image/png")); };
  }

  // ───────────────────────── cercles des dimensions ─────────────────────────
  // un grand cercle « Dimensions » au centre, six cercles en arc au-dessus, chacun relié au centre par un trait terminé par un point
  function tarte() {
    const cx = 450, cy = 440, R = 330, rc = 96, rs = 66, f = (v) => v.toFixed(1);
    const angles = [165, 135, 105, 75, 45, 15].map((d) => (d * Math.PI) / 180);
    const sat = DIMENSIONS.map(([nom, coul], i) => {
      const a = angles[i], sx = cx + R * Math.cos(a), sy = cy - R * Math.sin(a);
      const ex = cx + (rc + 26) * Math.cos(a), ey = cy - (rc + 26) * Math.sin(a); // point au bout du trait, près du centre
      const lignes = nom.split(" et ").map((t, j, l) => (j < l.length - 1 ? t + " et" : t));
      const texte = lignes.map((t, j) => '<tspan x="' + f(sx) + '" dy="' + (j ? 15 : lignes.length > 1 ? -4 : 2) + '">' + esc(t) + "</tspan>").join("");
      return '<path class="lien" d="M' + f(sx) + " " + f(sy + rs) + "V" + f(sy + rs + 40) + "L" + f(ex) + " " + f(ey) + '"/>' +
        '<circle class="bout" cx="' + f(ex) + '" cy="' + f(ey) + '" r="9"/>' +
        '<a class="sat" href="#dim-' + i + '"><circle cx="' + f(sx) + '" cy="' + f(sy) + '" r="' + rs + '"/>' +
        '<text class="nom" x="' + f(sx) + '" y="' + f(sy) + '" text-anchor="middle">' + texte + "</text>" +
        '<circle class="pastille" cx="' + f(sx) + '" cy="' + f(sy + (lignes.length > 1 ? 30 : 22)) + '" r="4" fill="' + coul + '"/><title>Voir ' + esc(nom) + "</title></a>";
    }).join("");
    const pastilles = DIMENSIONS.map(([nom, coul], i) => '<circle cx="' + f(cx - 32 + i * 13) + '" cy="' + f(cy + 22) + '" r="4.5" fill="' + coul + '"><title>' + esc(nom) + "</title></circle>").join("");
    $("#tarte").innerHTML = sat +
      '<g class="centre"><circle cx="' + cx + '" cy="' + cy + '" r="' + rc + '"/>' +
      '<text class="titre" x="' + cx + '" y="' + (cy - 2) + '" text-anchor="middle">Dimensions</text>' + pastilles + "</g>";
  }

  // ───────────────────────── démarrage ─────────────────────────
  async function start() {
    $("#side-scrim").onclick = $("#side-close").onclick = () => $("#app").classList.remove("menu");
    $("#menu-btn").onclick = () => $("#app").classList.add("menu");
    window.addEventListener("hashchange", route);
    tarte();
    ["#dec-dim-select", "#val-dim-select", "#bes-dim-select", "#conv-dim-select"].forEach((id) => { $(id).innerHTML = optionsDim(); });

    // questions des valeurs : en-têtes du tableau (le texte complet apparaît au survol) et champs Oui / Non du formulaire
    $("#val-heads").outerHTML = QUESTIONS.map((q, i) => '<th title="' + esc(q) + '">' + (i + 1) + "</th>").join("");
    $("#val-form-questions").innerHTML = QUESTIONS.map((q, i) => {
      const n = i + 1;
      return '<div class="fl full">' + n + ". " + esc(q) + '<div class="rep">' +
        '<div class="seg"><input type="radio" name="q' + n + '" id="q' + n + '-oui" value="oui" required><label for="q' + n + '-oui">Oui</label><input type="radio" name="q' + n + '" id="q' + n + '-non" value="non"><label for="q' + n + '-non">Non</label></div>' +
        '<div class="seg deg">' + [1, 2, 3, 4, 5].map((d) => '<input type="radio" name="q' + n + '_n" id="q' + n + '-' + d + '" value="' + d + '" required><label for="q' + n + '-' + d + '">' + d + "</label>").join("") + "</div></div></div>";
    }).join("");

    $("#dec-form").onsubmit = inscrireDecision; Tags.init(); initStrat();
    $("#add-btn").onclick = () => ouvrirDecision(null);
    $("#strat-link").onclick = versStrategie;
    $("#cancel-btn").onclick = () => $("#form-dlg").close();
    $("#dec-del-btn").onclick = supprimerDecision;
    // recherche dans la matrice : filtre pendant la frappe, Échap vide le champ
    $("#dec-search").addEventListener("input", (e) => { S.recherche = e.target.value; render(); });
    $("#dec-search").addEventListener("keydown", (e) => { if (e.key === "Escape" && e.target.value) { e.target.value = ""; S.recherche = ""; render(); } });
    // clic sur une ligne de décision : réouvrir pour corriger
    ["#rows", "#dim-decisions"].forEach((sel) => $(sel).addEventListener("click", (e) => {
      const ck = e.target.closest("button[data-fait]");
      if (ck) { const d = S.decisions.find((x) => x.id === ck.dataset.fait); if (d) cocherFait(d); return; }
      const tr = e.target.closest("tr[data-id]"); const d = tr && S.decisions.find((x) => x.id === tr.dataset.id); if (d) ouvrirDecision(d);
    }));
    $("#val-form").onsubmit = inscrireValeur;
    $("#add-val-btn").onclick = () => { $("#val-form").reset(); $("#val-dlg").showModal(); $("[name=valeur]").focus(); };
    $("#val-cancel-btn").onclick = () => $("#val-dlg").close();
    $("#bes-form").onsubmit = inscrireBesoin;
    $("#add-bes-btn").onclick = () => { $("#bes-form").reset(); $("#bes-dlg").showModal(); $("[name=besoin]").focus(); };
    $("#bes-cancel-btn").onclick = () => $("#bes-dlg").close();
    $("#conv-form").onsubmit = inscrireConviction;
    $("#add-conv-btn").onclick = () => { $("#conv-form").reset(); $("#conv-dlg").showModal(); $("[name=conviction]").focus(); };
    $("#conv-cancel-btn").onclick = () => $("#conv-dlg").close();
    $$("dialog.modal:not(.sketch)").forEach((d) => d.addEventListener("click", (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }));

    if (S.cloud) {
      try { S.me = await LensCloud.me(); } catch (e) { console.error(e); }
      if (!S.me) { try { sessionStorage.removeItem("portail"); } catch (_) {} return bloque("Session expirée", "Reconnectez-vous pour accéder à Personal Growth."); }
      $("#who").textContent = (S.me.nom || S.me.email || "") + " · espace personnel";
    } else { $("#who").textContent = "Mode local · ce navigateur"; }

    sync(0);
    try { await Store.load(); } catch (e) { if (tableManquante(e)) return setup(); console.error(e); toast("Lecture impossible : " + (e.message || e), false); }
    route(); render();
  }
  start();
})();
