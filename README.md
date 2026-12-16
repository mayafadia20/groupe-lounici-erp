# Groupe Lounici — ERP

Outils clients de Groupe Lounici, publiés sur **https://erp.lounici.ca** (GitHub Pages, branche `main`, racine).

- `index.html` : connexion (comptes Supabase du projet « Lens Diagnostic »)
- `portail.html` : outils (Lens, Laureat)
- `lens.html`, `lens.js`, `lens-cloud.js`, `lens-config.js` : Lens
- `supabase/` : schéma et fonctions Edge (voir `supabase/README.md`)

Le site vitrine reste dans le dépôt `groupe-lounici` (https://lounici.ca).

## Projets (gestion de projet)

`projets.html`, `projets.js`, `projets.css` : projets et tâches par entreprise (tableau à glisser-déposer, liste triable,
échéancier, vue d'ensemble, « Mes tâches »). Tables `pm_projets` et `pm_taches` : exécuter `supabase/projets.sql`
une fois dans le SQL Editor de Supabase. Groupe Lounici (rôle `lounici`) choisit l'entreprise dans la barre latérale ;
« Groupe Lounici (interne) » regroupe les projets internes.

## CRM (suivi des clients et prospects)

`crm.html`, `crm.js`, `crm.css` (+ `projets.css`) : clients, contacts, journal des échanges (appel, courriel, rencontre,
LinkedIn, message, note), relances, pipeline par étape, export CSV. Réservé au rôle `lounici` (RLS, et carte retirée
du portail pour les comptes clients). Tables `crm_comptes`, `crm_contacts`, `crm_activites` : exécuter `supabase/crm.sql`
une fois dans le SQL Editor de Supabase. Raccourci : touche N = logger un contact.

## Personal Growth

`growth.html`, `growth.js`, `growth.css` (+ `projets.css`) : page principale Dimensions (six cercles ; un clic sur une dimension montre ses valeurs, besoins, convictions et décisions), matrice de décision (cercle « Fait » à cocher en première colonne, bleu violet quand c'est fait, la décision reste inscrite ; décision, dimension, type, principes et valeurs, sources en étiquettes, prière, réponse reçue, résultat ; clic sur une ligne pour corriger ; lien Stratégie vers une page blanche avec texte, photos et schéma dessiné), valeurs (une valeur, sa dimension, sa conviction, cinq questions Oui / Non avec une échelle 1-5, classées par priorité : somme des notes, positives pour Oui et négatives pour Non), besoins (besoin, dimension, description) et convictions (citations en cartes par dimension). Tables `pg_decisions`, `pg_valeurs`, `pg_convictions` et `pg_besoins`, privées à chaque compte : exécuter `supabase/growth.sql` dans le SQL Editor de Supabase. Carte « Personal Growth » dans le portail.

## Fréquentation du site et prospects venant de lounici.ca

Vue « Fréquentation du site » du CRM : visites anonymes de lounici.ca (par jour, provenance, région, pages, appareil et langue) et
formulaires reçus. Le formulaire de contact du site vitrine devient automatiquement un prospect : compte à l'étape « Prospect »,
source « Site web », personne avec son courriel, échange entrant avec le message. Table `site_visites` : exécuter `supabase/site.sql`
une fois dans le SQL Editor de Supabase, puis déployer la fonction Edge `site` (voir `supabase/README.md`), que le site vitrine appelle.
Aucune adresse IP n'est conservée.
