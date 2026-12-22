# Questions au backend pour brancher le frontend

**De :** développeur frontend (`mymarketerteam`, Angular).
**Pour :** développeur backend (`myMarketerTeam-backend`).
**Date :** 22 décembre 2026, mis à jour le même jour.
**Backend lu :** branche `retours/questionnaire-et-formulaires`, commit `630b055` (19 décembre).
Les numéros de ligne cités viennent de cette branche, sauf mention contraire. La branche `main`
(commit `268ce54`) est restée au premier dépôt : voir Q31.

## Pourquoi ce document

Deux problèmes côté frontend :

1. Un utilisateur qui n'a pas fini le questionnaire d'accueil peut ouvrir d'autres pages.
2. Plusieurs pages affichent encore des données en dur : Identité, Collaborateurs, Consommation,
   Restauration, Contact.

Avant de corriger, j'ai besoin de vos réponses : quel endpoint utiliser, quels champs, quels codes
d'erreur, et ce qui manque. Quand je propose un contrat, c'est une proposition : modifiez-la si
besoin.

Répondez sous chaque question, sur la ligne **Réponse :**. Les questions marquées ⛔ me bloquent.

---

## A. Questionnaire d'accueil et blocage de l'accès

### Q1 ⛔ Quelle est la source de vérité pour « questionnaire validé » ?

Aujourd'hui le frontend appelle `GET /v1/accueil` à chaque navigation et lit `valide`.
C'est un appel lourd : il renvoie tout l'état, le catalogue, les images, etc. `GET /v1/moi` ne
contient pas cette information (`Profil`, `m07_identite/schemas.py:136`).

Proposition : ajouter un champ à `GET /v1/moi`.

```json
{
  "...": "champs actuels",
  "accueil_valide": true,
  "accueil_etat": "questions_dynamiques"
}
```

- Est-ce que vous ajoutez ce champ ?
- Sinon, est-ce que `GET /v1/accueil` est la façon officielle de savoir si l'accès est ouvert ?

**Réponse :**

### Q2 ⛔ `valide` et `accueil_valide_le` peuvent-ils être en désaccord ?

- `GET /v1/accueil` renvoie `valide = (s.etat == "valide")` (`m02_orchestration/accueil.py:302`).
- La garde `exiger_accueil` regarde `organisations.accueil_valide_le`
  (`m02_orchestration/accueil.py:100-106`).

Questions :

- Ces deux valeurs changent-elles toujours ensemble, dans la même transaction ?
- Si elles divergent, laquelle fait foi ?

**Réponse :**

### Q3 ⛔ Quelles routes doivent être refusées avant la validation ?

Aujourd'hui, seules ces routes sont refusées :

- les écritures aux agents (`m02_orchestration/routes.py:79-80` : créer une conversation, envoyer
  un message, vocal, photos, fichiers, archive, lecture, brouillons, `GET /images/limites`,
  difficulté terrain) ;
- le démarrage du graphe (`graphe.py:405`) ;
- les missions (`taches.py:324`).

Ces routes restent ouvertes sans questionnaire validé :

| Route | Ouverte exprès ? |
|---|---|
| `POST /v1/publications`, `POST /v1/publications/{id}/decision` | ? |
| `POST /v1/publications/creneaux`, `POST /v1/publications/creneaux/{id}/decision` | ? |
| `PUT /v1/medias` | ? |
| `POST /v1/connaissances`, validation, suppression | ? |
| `/v1/veille/*` : seules les permissions sur les agents sont vérifiées (`veille_planifiee.py:478-493`) | ? |
| `/v1/documents/*` : aucun contrôle du questionnaire vu dans `documents.py` | ? |
| `/v1/comptes-ia/*`, `/v1/connecteurs/*` | La fiche dit que oui (l. 56) |
| `/v1/entreprise/*`, `/v1/moi*`, `/v1/sauvegardes`, `/v1/contact` | La fiche dit que oui (l. 56) |

Sur la branche, la création guidée de la charte (`/v1/charte-logo`) refuse déjà avec le code
`accueil_requis` (`m03_documents_medias/charte.py:255`), et l'étude de marché vérifie aussi le
questionnaire (`etude_marche/plateforme.py:198`).

Pouvez-vous confirmer la liste exacte des routes refusées ?
Le frontend bloquera exactement les mêmes pages.

**Réponse :**

### Q4 ⛔ Quel code HTTP pour le refus ?

Le refus actuel est un **409** `{"erreur":{"code":"accueil_requis", ...}}`, car `Conflit` donne 409
(`commun/erreurs.py:39`). On m'a demandé un 403.

Questions :

- Gardez-vous le 409 ou passez-vous à 403 ?
- Le code `accueil_requis` est-il stable, et sera-t-il le même sur toutes les routes refusées ?

Le frontend s'appuiera sur ce code pour renvoyer au questionnaire.

**Réponse :**

### Q5 ⛔ Où l'utilisateur répond-il pendant les corrections ?

Après `POST /v1/accueil/corrections`, on a `etat = synthese`, `corrections` non vide et
`valide = false`.

L'ancienne interface envoie alors vers la discussion (`frontend/src/app/pages/discussion.ts:354`,
mode `enCorrection`). Mais `POST /v1/conversations/{id}/messages` refuse avec 409 tant que
`accueil_valide_le` est vide.

Questions :

- Les points rouverts se répondent-ils dans le questionnaire, avec
  `POST /v1/accueil/reponses/{cle}` ?
- Ou bien la discussion doit-elle accepter les messages pendant les corrections ?

**Réponse :**

### Q6 Que voit un collaborateur sans `entreprise:modifier` ?

Il ne peut pas répondre au questionnaire, car les routes d'écriture de `/accueil` utilisent
`Ecriture`. Il reste donc bloqué.

Questions :

- Faut-il lui montrer « en attente de l'administrateur » ?
- Pouvez-vous indiquer qui peut remplir le questionnaire, par exemple avec un champ
  `remplissable_par` ou le nom de l'administrateur ?

**Réponse :**

### Q7 L'ancien questionnaire `/v1/questionnaire` est-il abandonné ?

Ces éléments existent encore :

- `questionnaire_termine_le` ;
- `exiger_questionnaire`, qui n'est appelée nulle part (`m02_orchestration/questionnaire.py:87`) ;
- les routes `/v1/questionnaire*` (`questionnaire.py:169-221`).

De plus, `docs/endpoints-par-page.md:50` présente encore `/v1/questionnaire` comme obligatoire.

Questions :

- Le frontend doit-il ignorer ces routes ?
- Seront-elles retirées ?

**Réponse :**

### Q8 L'étape des photos se bloque sans clé Claude

L'agent `accueil_images` n'est affecté qu'à Claude. Sans clé, l'image reste en
`en_attente_controle` et le questionnaire ne peut pas se terminer. L'erreur
`fournisseur_non_configure` ne déclenche pas le modèle de secours.

C'est toujours le cas sur la branche : dans `ia.affectations`, `accueil_images` est sur `claude`
sans secours. Deux nouveaux agents sont dans la même situation : `veille` (`claude`, sans secours)
et `taches_legeres` (`claude-leger`, avec `claude` en secours).

Questions :

- Prévoyez-vous un modèle de secours, par exemple un modèle vision local ?
- Sinon, peut-on passer l'étape des photos ?
- Que se passe-t-il pour l'utilisateur quand les tâches légères ou la veille n'ont pas de clé ?

**Réponse :**

---

## B. Identité de marque (`/identite`)

L'écran contient 5 onglets : Organisation, Coordonnées, Identité de marque, Questionnaire,
Propositions IA. Tout est en dur aujourd'hui.

### Q9 ⛔ Où ranger les couleurs et les règles graphiques ?

Champs de l'écran Identité de marque :

- palette de couleurs (liste d'hexadécimaux) ;
- logo ;
- règles graphiques (texte) ;
- vision.

Champs de `FicheEntreprise` (`m08_organisations/schemas.py`) : `vision`, `valeurs`,
`objectifs`, `mots_interdits`. Il n'y a ni couleurs ni règles graphiques. La branche ajoute
`forme_juridique`, que j'ajouterai à l'onglet Organisation.

Questions :

- Les couleurs et les règles viennent-elles de la charte (`PUT /v1/entreprise/charte`) ?
- Faut-il des champs en plus ?

Proposition : ajouter à `PUT /v1/entreprise/fiche/identite` :

```json
{ "couleurs": ["#0B0F3B", "#7A3BFF"], "regles_graphiques": "texte libre" }
```

**Réponse :**

### Q10 Comment gérer le 409 quand l'environnement premium est en préparation ?

`GET /v1/entreprise/fiche` renvoie 409 tant que l'environnement est en préparation.

Questions :

- Quel est le `code` d'erreur ?
- Combien de temps faut-il attendre avant de réessayer ?

**Réponse :**

### Q11 Comment marche le code de confirmation sur la fiche ?

Un code 🔑 est demandé si le nom, la raison sociale ou le matricule change. Pouvez-vous confirmer
le déroulé ?

1. Le `PUT` répond `403 code_requis`.
2. Le frontend appelle `POST /v1/moi/codes` avec `{ "action": "?" }`. Quel est le nom de l'action ?
3. Le frontend renvoie le `PUT` avec l'en-tête `X-Code-Confirmation`.

**Réponse :**

### Q12 Quel endpoint pour l'onglet « Propositions IA » ?

L'écran montre des pistes de charte (A et B) avec « accepter », « refuser » et « non retenue ».

**Mis à jour :** la branche ajoute la création guidée de la charte et du logo
(`m02_orchestration/creation_charte.py`) : `GET` et `POST /v1/charte-logo`,
`POST /v1/charte-logo/actions`, `PUT /v1/charte-logo/logo`. Les logos ont des directions A, B, C
ou `depose`, et des statuts `propose`, `retenu` ou `archive` (`LogoVue`). Les versions de charte
ont les statuts `brouillon`, `en_revue` ou `validee` (`VersionVue`).

Questions :

- Est-ce que `/v1/charte-logo` remplace l'onglet « Propositions IA » ?
- Quelles valeurs `POST /v1/charte-logo/actions` accepte-t-il ? Quel corps faut-il envoyer ?
- Qui peut agir : seulement l'administrateur, d'après le message de `charte.py` ?

Si rien de tout cela ne convient, voici ma proposition d'origine :

```
GET  /v1/entreprise/charte/propositions
  → [{ id, titre, description, style, couleurs[], statut: a_examiner|acceptee|refusee|non_retenue, cree_le }]
POST /v1/entreprise/charte/propositions/{id}/decision
  { "decision": "accepter" | "refuser" }
```

**Réponse :**

### Q13 Que doit afficher l'onglet « Questionnaire » une fois validé ?

L'onglet contient des questions fictives qui font doublon avec le questionnaire d'accueil.
Je propose d'y afficher plutôt le résumé validé et les éléments connus.

Questions :

- Est-ce `GET /v1/connaissances/base` (`m05_connaissances/routes.py:202`) ?
- Peut-on encore modifier un élément après validation, avec `PUT /v1/connaissances/elements/{cle}` ?

**Réponse :**

---

## C. Collaborateurs (`/collaborateurs`)

### Q14 ⛔ Permissions par titre ou par module ?

**À l'écran :** chaque membre a un niveau (Consultation, etc.) par module : Demandes marketing,
Contenus, Campagnes, Stratégies, Performances, Rapports.

**Dans le backend :** 4 titres fixes (`responsable_marketing`, `analyste`, `commercial`,
`lecteur`), chacun avec des permissions fixes (`TitreCollaborateur`, `m07_identite/schemas.py:124`).

Questions :

- Des permissions par membre et par module sont-elles prévues ?
- Sinon, je simplifie l'écran à un choix de titre. Êtes-vous d'accord ?

**Réponse :**

### Q15 ⛔ La suppression définitive d'un collaborateur est-elle prévue ?

L'écran propose « Désactiver » et « Supprimer définitivement ». Le backend n'a que
`PATCH {actif:false}`, il n'y a pas de route DELETE.

Proposition :

```
DELETE /v1/entreprise/collaborateurs/{compte_id}
  → 204 ; 403 code_requis (action "suppression_collaborateur" ?) ; 409 si c'est le dernier administrateur
```

Sinon, je retire le bouton.

**Réponse :**

### Q16 Où trouver le nombre de places de collaborateurs ?

L'écran affiche des places utilisées et un maximum, et précise qu'un compte désactivé garde sa
place. `LimitesOffre` (`GET /v1/entreprise/offre`) ne contient pas cette information.

Proposition : ajouter à `GET /v1/entreprise/offre` :

```json
{ "collaborateurs_max": 5, "collaborateurs_utilises": 3 }
```

`null` signifierait « sans limite ».

**Réponse :**

### Q17 Quels sont les statuts et les infos d'invitation ?

Questions :

- Quelles valeurs peut prendre `Collaborateur.statut` (par exemple `invite`, `actif`,
  `desactive`) ?
- Une invitation expire-t-elle ? Au bout de combien de temps ?
- Peut-on avoir la date du dernier envoi, pour afficher « invitation envoyée le … » ?

**Réponse :**

### Q18 Les collaborateurs sont-ils interdits en offre free ?

Le frontend affiche un écran verrouillé selon l'offre.

Questions :

- Quelles offres ont accès aux collaborateurs ?
- Quel code d'erreur renvoie le backend sinon ?

**Réponse :**

---

## D. Consommation (`/consommation`)

### Q19 ⛔ Quels indicateurs de consommation existent ?

L'écran affiche 6 jauges inventées : crédits IA, contenus générés, campagnes actives,
e-mails envoyés, rapports générés, stockage.

Le backend fournit seulement :

- `jetons_utilises` et `jetons_par_mois` ;
- `publications_par_semaine` (une limite, sans compteur d'utilisation) ;
- `GET /v1/images/limites`.

Proposition : un endpoint dédié.

```
GET /v1/entreprise/consommation
→ {
    "periode": { "debut": "2026-12-01", "fin": "2026-12-31" },
    "indicateurs": [
      { "code": "jetons_ia", "libelle": "Jetons d'IA", "utilise": 6400, "maximum": 10000, "unite": "jetons" },
      { "code": "publications", "libelle": "Publications", "utilise": 3, "maximum": 5, "unite": "par semaine" },
      { "code": "images", "libelle": "Images", "utilise": 2, "maximum": 10, "unite": "par jour" },
      { "code": "stockage", "libelle": "Stockage", "utilise": 2.4, "maximum": 10, "unite": "Go" }
    ]
  }
```

`maximum: null` signifierait « sans limite ».

Questions :

- Quels indicateurs pouvez-vous fournir réellement ?
- Je retirerai les autres de l'écran.

**Réponse :**

### Q20 Comment sont comptés les jetons ?

Questions :

- Mois calendaire ou mois glissant ?
- Quelle est la date de remise à zéro ?
- `jetons_utilises` compte-t-il tous les agents de l'entreprise ?
- Faut-il parler de « jetons » ou de « crédits » à l'utilisateur ?

**Réponse :**

### Q21 Le blocage de `GET /v1/images/limites` est-il voulu ?

Cette route utilise `Contexte`, donc `exiger_accueil` s'applique (`m02_orchestration/routes.py:389`).
La page Consommation ne pourra donc pas l'afficher avant la validation du questionnaire.

Questions :

- Est-ce voulu ?
- Sinon, peut-elle passer en `ContexteLecture` ?

**Réponse :**

---

## E. Restauration (`/restauration`)

### Q22 ⛔ Peut-on décrire l'incident dans la demande ?

L'écran demande trois informations : type de problème, date de l'incident et description.
`DemandeRestauration` n'accepte que `lot_id` (`m08_organisations/routes_sauvegardes.py:74`).

Proposition :

```json
{ "lot_id": "uuid", "type_incident": "suppression", "date_incident": "2026-11-21T08:30:00Z", "description": "..." }
```

Sinon, je retire ces champs de l'écran.

**Réponse :**

### Q23 Qui voit la page, et quelles valeurs attendre ?

La page est réservée à l'administrateur de l'entreprise (`AdminEntreprise`).

Questions :

- Que renvoie la route aux autres membres (code exact) ? Je masquerai l'entrée du menu.
- Quelles valeurs peut prendre `SuiviRestauration.statut` (`demandee`, `en_cours`, `terminee`,
  `refusee`…) ?

**Réponse :**

### Q24 Le backend indique-t-il un point de restauration recommandé ?

L'écran affiche « Point recommandé · avant l'incident ».

Questions :

- `PointRestauration` contient-il un champ pour cela, ou un type (automatique ou manuel) ?
- Quels champs contient-il exactement ?

**Réponse :**

---

## F. Contact (`/contact`)

### Q25 Quel format pour `POST /v1/contact` ?

Le formulaire de l'écran a un champ e-mail. `MessageContact` n'a que `objet`, `message` et
`piece` (en base64, 10 Mo au plus).

Questions :

- La réponse part-elle bien à l'adresse du compte connecté ? Dans ce cas je retire le champ e-mail.
- Quels types de pièce jointe sont acceptés ?
- **En partie répondu :** la branche limite à 5 messages par heure et par personne
  (`contact.py`, `MESSAGES_PAR_HEURE`). Quel est le statut HTTP et le `code` d'erreur renvoyés ?

**Réponse :**

---

## G. Veille (`/veille`)

### Q26 Les routes `/v1/veille/*` (en partie répondu)

Le frontend appelle ces routes :

- `GET` et `PUT /v1/veille/planning` ;
- `GET` et `POST /v1/veille/abonnements` ;
- `PATCH` et `DELETE /v1/veille/abonnements/{id}` ;
- `GET /v1/veille/bulletins?limite=30`.

**Mis à jour :** elles existent sur la branche `retours/questionnaire-et-formulaires`
(`m02_orchestration/veille_planifiee.py:526-563`), mais pas sur `main`.

Questions :

- Seront-elles soumises au questionnaire d'accueil (voir Q3) ?
- L'agent `veille` n'a pas de modèle de secours (voir Q8). Que voit l'utilisateur sans clé Claude ?

**Réponse :**

---

## H. Questions transverses

### Q27 Quelles actions demandent un code de confirmation ?

Pouvez-vous donner la liste complète, avec pour chacune :

- la route ;
- le nom de l'`action` à envoyer à `POST /v1/moi/codes` ;
- la durée de validité du code.

Exemples : désactiver un collaborateur, modifier la fiche, supprimer une connaissance, restaurer.

**Réponse :**

### Q28 Quels codes d'erreur le frontend doit-il gérer ?

Pouvez-vous donner la liste des `erreur.code` stables, avec leur statut HTTP ?

Exemples : `accueil_requis`, `code_requis`, `permission_manquante`, `reserve_premium`,
`restauration_non_prevue`, `environnement_en_preparation`…

**Réponse :**

### Q29 Faut-il un résumé pour le tableau de bord ?

Le tableau de bord lit seulement `GET /v1/entreprise/offre` et la liste des conversations.

Questions :

- Prévoyez-vous un résumé, par exemple publications à valider, dernières missions, prochaine
  publication ?
- Sinon, je reste sur les données actuelles.

**Réponse :**

### Q30 ⛔ Le nouveau parcours d'inscription est-il définitif ?

Sur la branche, le mot de passe n'est plus demandé à l'inscription :

- `POST /v1/inscription` refuse le champ `mot_de_passe` (`DemandeInscription`, `extra="forbid"`) ;
- `POST /v1/inscription/confirmation` attend `{ jeton, mot_de_passe }`
  (`ConfirmationInscription`) : la personne choisit son mot de passe en ouvrant le lien.

J'ai adapté le frontend en conséquence : formulaire d'inscription sans mot de passe, et page
`/confirmer-email` qui fait choisir le mot de passe.

Questions :

- Ce parcours est-il définitif ?
- Combien de temps le lien reste-t-il valable ?
- Avec un lien expiré, renvoyez-vous toujours le code `lien_invalide` ?
- Que fait `POST /v1/inscription/renvoi` si le compte est déjà confirmé ?

**Réponse :**

### Q31 ⛔ Sur quelle branche le frontend doit-il se brancher ?

`main` est restée au premier dépôt (`268ce54`, 6 décembre). Tout le travail récent est sur
`retours/questionnaire-et-formulaires` (12 commits du 16 au 19 décembre, 10 migrations).

Questions :

- Cette branche sera-t-elle fusionnée dans `main` ? Quand ?
- D'ici là, est-ce la référence pour le frontend ?

Constat en local : la compilation Docker de l'interface de test (`frontend/`) échoue sur cette
branche. `npx ng build` s'arrête sur « Chunk optimization failed : Cannot find native binding » :
le paquet `@rolldown/binding-linux-x64-musl` imbriqué sous `@angular/build` n'est pas installé par
`npm ci` dans l'image `node:24-alpine` (bug npm 4828). Les autres images se construisent.

**Réponse :**

### Q32 Les nouveaux écrans sont-ils à faire côté frontend ?

La branche ajoute des routes sans écran dans le frontend officiel :

- `/v1/documents` : liste, détail, révisions, validation, refus, téléchargement des documents
  écrits par les agents ;
- `/v1/accueil/questions/{cle}/lecture` et `/v1/accueil/lectures/{tache_id}` : lecture à voix
  haute des questions du questionnaire.

Questions :

- Faut-il les intégrer ? Dans quel ordre de priorité ?
- Où doivent-elles apparaître dans l'interface ?

**Réponse :**

---

## Récapitulatif des endpoints ou champs manquants

| # | Besoin | Proposition |
|---|---|---|
| Q1 | État du questionnaire dans le profil | `accueil_valide` dans `GET /v1/moi` |
| Q9 | Couleurs et règles graphiques | Champs dans `PUT /fiche/identite` |
| Q12 | Propositions de charte | `GET /entreprise/charte/propositions` + décision |
| Q15 | Supprimer un collaborateur | `DELETE /entreprise/collaborateurs/{id}` |
| Q16 | Places de collaborateurs | `collaborateurs_max` et `collaborateurs_utilises` dans `/entreprise/offre` |
| Q19 | Consommation détaillée | `GET /entreprise/consommation` |
| Q22 | Description de l'incident | Champs en plus dans `POST /sauvegardes/restaurations` |
| Q26, Q31 | Veille et travail récent | Fusion de `retours/questionnaire-et-formulaires` dans `main` |
