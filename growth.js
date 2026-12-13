// Personal Growth — dimensions, matrice de décision, valeurs, besoins et convictions (ERP Groupe Lounici). Aucune dépendance hormis le client Supabase de lens-cloud.js.
// Données : tables pg_decisions, pg_valeurs, pg_besoins et pg_convictions (supabase/growth.sql), privées à chaque compte par RLS.
// Sans configuration Supabase : mode local, données dans ce navigateur (localStorage « erp.growth »).
(function () {
  "use strict";

  const CATEGORIES = { professionnelle: "Professionnelle", relationnelle: "Relationnelle", personnelle: "Personnelle" }; // anciennes catégories des décisions, avant les dimensions
  const TYPES = { forte_probabilite: "Opportunité à forte probabilité", a_construire: "Opportunité à construire", pari_audacieux: "Pari audacieux" };
  const QUESTIONS = [
    "Est-ce que je continuerais à la valoriser si personne ne m’observait ?",
    "Est-ce que sa violation provoque un sentiment profond de désalignement en moi ?",
    "Suis-je disposée à faire des sacrifices pour la préserver ?",
    "Est-ce que j’admire cette valeur chez les autres ?",
    "Est-ce qu’elle donne du sens à mes décisions ?",
  ];
  const LOCAL_KEY = "erp.growth", T = { decisions: "pg_decisions", valeurs: "pg_valeurs", convictions: "pg_convictions", besoins: "pg_besoins" }, VUES = ["dimensions", "dimension", "decisions", "valeurs", "besoins", "convictions"];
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

  const S = { cloud: !!(window.LensCloud && LensCloud.enabled), me: null, decisions: [], valeurs: [], convictions: [], besoins: [], vue: "dimensions", dim: null };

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
  };

  // ───────────────────────── affichage ─────────────────────────
  function route() {
    const h = decodeURIComponent(location.hash.slice(1)), d = /^dim-(\d)$/.exec(h);
    S.dim = d && DIMENSIONS[+d[1]] ? +d[1] : null;
    S.vue = S.dim != null ? "dimension" : VUES.includes(h) ? h : "dimensions";
    VUES.forEach((v) => { $("#v-" + v).hidden = v !== S.vue; });
    $$(".side-nav a").forEach((a) => a.classList.toggle("on", a.dataset.nav === S.vue || (S.vue === "dimension" && a.dataset.nav === "dimensions")));
    if (S.vue === "dimension") renderDim();
    $("#app").classList.remove("menu");
  }
  function render() {
    $("#rows").innerHTML = S.decisions.length
      ? S.decisions.map((d) => "<tr><td class=\"t\">" + esc(d.decision) + "</td><td>" + esc(d.dimension || CATEGORIES[d.categorie] || d.categorie) + "</td><td>" + esc(TYPES[d.type] || d.type) + "</td><td>" + ouiNon(d.principes) + '</td><td class="chips">' + chips(d.sources) + "</td><td>" + ouiNon(d.priere) + '</td><td class="txt">' + esc(d.reponse) + "</td></tr>").join("")
      : '<tr><td colspan="7" class="empty-state">Aucune décision inscrite.</td></tr>';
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
      ? decisions.map((d) => '<tr><td class="t">' + esc(d.decision) + "</td><td>" + esc(TYPES[d.type] || d.type) + "</td><td>" + ouiNon(d.principes) + '</td><td class="chips">' + chips(d.sources) + "</td><td>" + ouiNon(d.priere) + '</td><td class="txt">' + esc(d.reponse) + "</td></tr>").join("")
      : vide(6, "Aucune décision liée à cette dimension.");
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
  function inscrireDecision(e) {
    e.preventDefault(); const f = new FormData(e.target);
    const row = {
      decision: String(f.get("decision") || "").trim(),
      dimension: f.get("dimension"), type: f.get("type"),
      principes: f.get("principes") === "oui",
      sources: Tags.list.slice(),
      priere: f.get("priere") === "oui",
      reponse: String(f.get("reponse") || "").trim() || null,
    };
    if (row.decision) enregistrer("decisions", row, $("#form-dlg"), "Décision inscrite");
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

    $("#dec-form").onsubmit = inscrireDecision; Tags.init();
    $("#add-btn").onclick = () => { $("#dec-form").reset(); Tags.clear(); $("#form-dlg").showModal(); $("[name=decision]").focus(); };
    $("#cancel-btn").onclick = () => $("#form-dlg").close();
    $("#val-form").onsubmit = inscrireValeur;
    $("#add-val-btn").onclick = () => { $("#val-form").reset(); $("#val-dlg").showModal(); $("[name=valeur]").focus(); };
    $("#val-cancel-btn").onclick = () => $("#val-dlg").close();
    $("#bes-form").onsubmit = inscrireBesoin;
    $("#add-bes-btn").onclick = () => { $("#bes-form").reset(); $("#bes-dlg").showModal(); $("[name=besoin]").focus(); };
    $("#bes-cancel-btn").onclick = () => $("#bes-dlg").close();
    $("#conv-form").onsubmit = inscrireConviction;
    $("#add-conv-btn").onclick = () => { $("#conv-form").reset(); $("#conv-dlg").showModal(); $("[name=conviction]").focus(); };
    $("#conv-cancel-btn").onclick = () => $("#conv-dlg").close();
    $$("dialog.modal").forEach((d) => d.addEventListener("click", (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }));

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
