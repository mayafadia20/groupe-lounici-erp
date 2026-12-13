// Personal Growth — matrice de décision (ERP Groupe Lounici). Aucune dépendance hormis le client Supabase de lens-cloud.js.
// Données : table pg_decisions (supabase/growth.sql), privée à chaque compte par RLS.
// Sans configuration Supabase : mode local, données dans ce navigateur (localStorage « erp.growth »).
(function () {
  "use strict";

  const CATEGORIES = { professionnelle: "Professionnelle", relationnelle: "Relationnelle", personnelle: "Personnelle" };
  const TYPES = { forte_probabilite: "Opportunité à forte probabilité", a_construire: "Opportunité à construire", pari_audacieux: "Pari audacieux" };
  const LOCAL_KEY = "erp.growth", TABLE = "pg_decisions";

  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : "id-" + Date.now() + "-" + Math.random().toString(16).slice(2));
  const chips = (l) => (l || []).map((t) => '<span class="chip">' + esc(t) + "</span>").join("");
  const ouiNon = (b) => '<span class="' + (b ? "oui" : "non") + '">' + (b ? "Oui" : "Non") + "</span>";

  function toast(msg, ok) {
    const t = document.createElement("div"); t.className = "toast" + (ok === false ? " err" : ""); t.textContent = msg;
    $("#toasts").appendChild(t); setTimeout(() => t.remove(), ok === false ? 5200 : 2800);
  }
  let pending = 0;
  function sync(delta) { pending += delta; $("#sync").textContent = pending > 0 ? "Enregistrement…" : S.cloud ? "Enregistré en ligne" : "Enregistré dans ce navigateur"; }

  const S = { cloud: !!(window.LensCloud && LensCloud.enabled), me: null, decisions: [] };

  // ───────────────────────── stockage ─────────────────────────
  const tableManquante = (e) => e && (e.code === "42P01" || e.code === "PGRST205" || /does not exist|schema cache|Could not find the table/i.test(e.message || ""));
  const Local = {
    read() { try { return Object.assign({ decisions: [] }, JSON.parse(localStorage.getItem(LOCAL_KEY))); } catch (_) { return { decisions: [] }; } },
    write(d) { try { localStorage.setItem(LOCAL_KEY, JSON.stringify(d)); } catch (_) { toast("Stockage du navigateur indisponible", false); } },
  };
  const Store = {
    async load() {
      if (!S.cloud) { S.decisions = Local.read().decisions; return; }
      const c = await LensCloud.client(); const { data, error } = await c.from(TABLE).select("*").order("cree_le", { ascending: false });
      if (error) throw error; S.decisions = data || [];
    },
    async insert(row) {
      if (!S.cloud) { const d = Local.read(), r = Object.assign({ id: uid(), cree_le: new Date().toISOString() }, row); d.decisions.unshift(r); Local.write(d); return r; }
      const c = await LensCloud.client(); const { data, error } = await c.from(TABLE).insert(row).select().single(); if (error) throw error; return data;
    },
  };

  // ───────────────────────── affichage ─────────────────────────
  function render() {
    $("#rows").innerHTML = S.decisions.length
      ? S.decisions.map((d) => "<tr><td class=\"t\">" + esc(d.decision) + "</td><td>" + esc(CATEGORIES[d.categorie] || d.categorie) + "</td><td>" + esc(TYPES[d.type] || d.type) + "</td><td>" + ouiNon(d.principes) + '</td><td class="chips">' + chips(d.sources) + "</td><td>" + ouiNon(d.priere) + '</td><td class="txt">' + esc(d.reponse) + "</td></tr>").join("")
      : '<tr><td colspan="7" class="empty-state">Aucune décision inscrite.</td></tr>';
    const toutes = [...new Set(S.decisions.flatMap((d) => d.sources || []))].sort((a, b) => a.localeCompare(b, "fr"));
    $("#src-list").innerHTML = toutes.map((t) => '<option value="' + esc(t) + '">').join("");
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
  function setup() {
    $("#view").innerHTML = '<div class="card setup"><h1 class="title">Une dernière étape</h1><p class="sub">La base en ligne n’a pas encore la table de Personal Growth.</p><ol>' +
      "<li>Ouvrez Supabase → projet « Lens Diagnostic » → <b>SQL Editor</b>.</li><li>Collez le contenu du fichier <code>supabase/growth.sql</code> du dépôt <code>groupe-lounici-erp</code>, puis <b>Run</b>.</li><li>Rechargez cette page.</li></ol></div>";
  }
  function bloque(titre, texte) {
    $("#view").innerHTML = '<div class="card setup"><h1 class="title">' + esc(titre) + '</h1><p class="sub">' + esc(texte) + '</p><p style="margin-top:16px"><a class="btn black" href="index.html">Se connecter</a></p></div>';
  }

  // ───────────────────────── inscription ─────────────────────────
  async function inscrire(e) {
    e.preventDefault();
    const f = new FormData(e.target);
    const row = {
      decision: String(f.get("decision") || "").trim(),
      categorie: f.get("categorie"), type: f.get("type"),
      principes: f.get("principes") === "oui",
      sources: Tags.list.slice(),
      priere: f.get("priere") === "oui",
      reponse: String(f.get("reponse") || "").trim() || null,
    };
    if (!row.decision) return;
    sync(1);
    try { const r = await Store.insert(row); S.decisions.unshift(r); render(); $("#form-dlg").close(); toast("Décision inscrite"); }
    catch (err) { console.error(err); toast("Inscription impossible : " + (err.message || err), false); }
    finally { sync(-1); }
  }

  // ───────────────────────── démarrage ─────────────────────────
  async function start() {
    $("#side-scrim").onclick = $("#side-close").onclick = () => $("#app").classList.remove("menu");
    $("#menu-btn").onclick = () => $("#app").classList.add("menu");
    $("#dec-form").onsubmit = inscrire; Tags.init();
    $("#add-btn").onclick = () => { $("#dec-form").reset(); Tags.clear(); $("#form-dlg").showModal(); $("[name=decision]").focus(); };
    $("#cancel-btn").onclick = () => $("#form-dlg").close();
    $("#form-dlg").addEventListener("click", (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });

    if (S.cloud) {
      try { S.me = await LensCloud.me(); } catch (e) { console.error(e); }
      if (!S.me) { try { sessionStorage.removeItem("portail"); } catch (_) {} return bloque("Session expirée", "Reconnectez-vous pour accéder à Personal Growth."); }
      $("#who").textContent = (S.me.nom || S.me.email || "") + " · espace personnel";
    } else { $("#who").textContent = "Mode local · ce navigateur"; }

    sync(0);
    try { await Store.load(); } catch (e) { if (tableManquante(e)) return setup(); console.error(e); toast("Lecture impossible : " + (e.message || e), false); }
    render();
  }
  start();
})();
