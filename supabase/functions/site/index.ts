// Groupe Lounici — fonction « site » : point d'entrée public du site vitrine lounici.ca.
//
// Deux usages, choisis par le champ « type » du JSON reçu :
//   - "contact" : { name, email, entreprise, message } → le formulaire de contact devient un prospect dans le CRM
//     (compte à l'étape « prospect », source « Site web », personne avec son courriel, échange entrant avec le message).
//     Un compte ou une personne qui existe déjà (même nom d'entreprise, même courriel) est réutilisé.
//   - "visite" : { session, page, source, appareil, langue, fuseau } → une ligne dans site_visites (fréquentation).
//     Aucune adresse IP n'est conservée ; le pays vient des en-têtes de la plateforme quand ils existent.
//
// Déployer avec « Verify JWT » DÉSACTIVÉ : le site est public, personne n'est connecté.
// Secrets : SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont fournis automatiquement.

import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...CORS } });

const texte = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const COURRIEL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const SUJET = "Formulaire du site lounici.ca";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return reply(405, { error: "POST attendu" });

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return reply(400, { error: "JSON invalide" }); }

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  // ── formulaire de contact → prospect du CRM ──
  if (body.type === "contact") {
    const name = texte(body.name, 120), email = texte(body.email, 160).toLowerCase(), entreprise = texte(body.entreprise, 160), message = texte(body.message, 4000);
    if (!name || !COURRIEL.test(email)) return reply(400, { error: "Nom et courriel requis" });

    // compte : l'entreprise si elle est donnée, sinon le nom de la personne
    const nomCompte = entreprise || name;
    let compteId: string | null = null;
    {
      const { data } = await admin.from("crm_comptes").select("id").ilike("nom", nomCompte).limit(1);
      if (data && data.length) compteId = data[0].id;
    }
    if (!compteId) {
      const { data, error } = await admin.from("crm_comptes").insert({ nom: nomCompte, etape: "prospect", source: "Site web", cree_par: null }).select("id").single();
      if (error) return reply(500, { error: error.message });
      compteId = data.id;
    }

    // personne : réutilisée si le courriel existe déjà pour ce compte
    let contactId: string | null = null;
    {
      const { data } = await admin.from("crm_contacts").select("id").eq("compte_id", compteId).ilike("courriel", email).limit(1);
      if (data && data.length) contactId = data[0].id;
    }
    if (!contactId) {
      const { data, error } = await admin.from("crm_contacts").insert({ compte_id: compteId, nom: name, courriel: email }).select("id").single();
      if (error) return reply(500, { error: error.message });
      contactId = data.id;
    }

    // échange entrant : le message du formulaire
    const { error } = await admin.from("crm_activites").insert({ compte_id: compteId, contact_id: contactId, type: "message", sens: "entrant", sujet: SUJET, notes: message || null, cree_par: null });
    if (error) return reply(500, { error: error.message });
    return reply(200, { ok: true, compte_id: compteId });
  }

  // ── visite anonyme → fréquentation ──
  if (body.type === "visite") {
    const appareil = ["ordinateur", "telephone", "tablette"].includes(body.appareil as string) ? (body.appareil as string) : null;
    const pays = req.headers.get("cf-ipcountry") || req.headers.get("x-vercel-ip-country") || req.headers.get("x-country-code") || null;
    const row = {
      session: texte(body.session, 64) || null,
      page: texte(body.page, 200) || "/",
      source: texte(body.source, 120) || "direct",
      appareil,
      langue: texte(body.langue, 20) || null,
      fuseau: texte(body.fuseau, 60) || null,
      pays: pays && pays !== "XX" ? pays.toUpperCase().slice(0, 2) : null,
    };
    const { error } = await admin.from("site_visites").insert(row);
    if (error) return reply(500, { error: error.message });
    return reply(200, { ok: true });
  }

  return reply(400, { error: "type inconnu" });
});
