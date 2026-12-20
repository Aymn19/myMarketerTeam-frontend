# Rapport du 16 décembre 2026 : corrections à faire et écrans manquants

Pour : Aymen (frontend officiel).
Branche relue : `feature/conversation-ui`, commit `f4c1c56`.
Le backend ne touche pas au code de ce dépôt. Ce rapport décrit ce qu'il faut corriger et créer.

## 1. En bref

La branche fonctionne contre la vraie plateforme. Nous l'avons lancée le 16/12, et toutes
les routes qu'elle appelle existent. Les réponses ont le format attendu : `/moi`,
`/conversations`, `/agents`, `/entreprise/offre` et `/moi/preferences` ont été vérifiées
à travers le proxy du conteneur. Il reste :

- **un défaut bloquant** : le design ne s'applique pas en production (C1) ;
- **des défauts de la page Conversation** (C2 à C6) ;
- **cinq écrans qui affichent encore des données fictives** (C7) ;
- **les écrans à créer**, listés en section 3.

## 2. Corrections à faire

### C1 : le design ne s'applique pas (bloquant)

**Constat.** Dans l'image Docker, la page s'affiche sans styles.
`ng build` met en ligne les styles critiques, puis charge la feuille complète ainsi :

```html
<link rel="stylesheet" href="styles-….css" media="print" onload="this.media='all'">
```

La CSP de `nginx/default.conf.template` (`script-src 'self'`) interdit l'attribut
`onload`. La feuille reste donc réservée à l'impression. La CSP est voulue : il ne faut
pas l'affaiblir.

**Correction.** Couper la mise en ligne des styles critiques dans `angular.json`, à
`configurations.production`, comme dans l'ancienne interface :

```json
"optimization": {
  "scripts": true,
  "styles": { "minify": true, "inlineCritical": false },
  "fonts": true
},
```

Ce réglage a été essayé chez nous. La page charge alors
`<link rel="stylesheet" href="styles-….css">` et le design s'affiche.

### C2 : l'attente de réponse s'arrête trop tôt

`ETAPES_EN_COURS` (`core/api/modeles.ts`) ne contient pas les étapes `document` et
`charte`. Le serveur les utilise pendant qu'un agent produit un PDF ou une charte. La page
croit alors la réponse arrivée et cesse de relire les messages : la réponse n'apparaît
qu'après un rechargement.

```ts
export const ETAPES_EN_COURS = ['recu', 'routage', 'agent', 'collaboration', 'mission', 'document', 'charte'];
```

Option : le suivi en direct (SSE) `GET /v1/taches/{tache_id}/suivi` donne le pourcentage
et le message de progression. `tache_id` se trouve dans `traitement.tache_id`.
L'ancienne interface l'affiche (« Sam cherche sur le web… »).

### C3 : contenus des réponses non affichés

`MessageDiscussion.contenu` peut porter d'autres champs que ceux affichés aujourd'hui.
Les types sont dans `myMarketerTeam-backend/frontend/src/app/coeur/modeles.ts`.

| Champ | Ce que c'est | À afficher |
|---|---|---|
| `sources_web` : `[{numero, titre, url}]` | Sources de l'agent Veille (Sam). Le texte porte des appels de note `[1]`, `[2]`. | Liste numérotée de liens (`target="_blank"`, `rel="noopener noreferrer nofollow"`), en n'acceptant que `http(s)`. |
| `couverture` | Ce que la veille a vraiment lu : `{requetes, sources, pages_lues, inaccessibles: [{domaine, raison}]}`, ou `{indisponible}` | Un bloc repliable « Couverture de la veille ». Afficher la raison si `indisponible`. |
| `activite` : `ActiviteAgent[]` | Ce que les agents ont fait (missions, consultations) | Bloc repliable sous la réponse |
| `texte_court` | Version courte, en mode de dialogue « synthétique » | Montrer `texte_court` à la place de `texte` quand il existe, avec « Voir la réponse complète ». |
| `carte` : `{creation_id, tour}` | Étape de la création guidée de la charte et du logo | Boutons de l'étape (voir l'écran 8) |
| `photos` | Photos jointes par l'utilisateur (route `/photos`) | Comme `pieces` |
| `traitement.limite_offre` | Demande arrêtée par une limite de l'offre | Message expliquant la limite |

Aujourd'hui, `sources` (une liste de textes) est affiché, mais pas `sources_web`.

### C4 : préférences incomplètes

`GET /v1/moi/preferences` renvoie aussi `mode_dialogue` (`standard` ou `synthetique`). Le type `Preferences` ne le contient pas. L'envoi le conserve, grâce au
`...before`, mais aucun écran ne permet de le changer (voir l'écran 12).

### C5 : supprimer une conversation est possible

Le rapport d'avancement dit que le serveur ne le permet pas. Le renommage n'existe pas,
c'est vrai, mais **`POST /v1/conversations/{id}/archive`** existe : la conversation
disparaît de la liste. Le menu ⋯ peut revenir avec « Archiver ».

### C6 : entreprise pas encore créée

Après la connexion, un compte sans entreprise (`profil.organisation_id === null`) est
envoyé sur `https://<hôte>/entreprise`, l'ancienne interface. Celle-ci n'a pas la même
origine que ce frontend (`http://localhost:4200`), donc la session ne suit pas et il faut
se reconnecter. Il faut créer l'écran (voir l'écran 3).

### C7 : écrans encore en maquette, avec des personnes fictives

`members.service.ts` affiche « Léa Martin », « Hugo Bernard » et « Inès Robert », avec des
adresses `@atelier-nova.example`. `brand.service.ts` et `resto-page` contiennent aussi des
données fictives. **Un vrai client les prendrait pour les siennes.** Tant que ces écrans
ne sont pas branchés, il faut au moins les masquer du menu, ou afficher « bientôt
disponible ».

Règles du serveur à suivre en les branchant (elles priment sur la maquette) :

- **Collaborateurs :**
  - 4 titres aux droits fixes (`GET /entreprise/collaborateurs/titres`) ;
  - pas de droits réglables domaine par domaine ;
  - pas de suppression, seulement la désactivation (`PATCH`) ;
  - pas de limite de 5 personnes ;
  - le nom et l'e-mail ne changent plus après l'invitation.
- **Consommation :** le serveur compte les jetons d'IA, les publications par semaine, et
  les créations et retouches d'images (`GET /images/limites`). Il ne compte ni les e-mails,
  ni les campagnes, ni le stockage.
- **Restauration :** pas de formulaire d'incident.
  - Le parcours : choisir un point, accepter la perte des données récentes, valider.
  - Premium : lancement direct, avec un code de confirmation. Standard : demande transmise
    à l'équipe. Free : non prévue.
- **Marque :** la charte est un fichier (`PUT /entreprise/charte`, 20 Mo), ou le résultat
  de la création guidée. Pas de pastilles de couleurs A/B.

### C8 : code de confirmation par e-mail

Les actions sensibles répondent `403` avec `{"erreur": {"code": "code_requis"}}`, par
exemple :

- modifier un collaborateur ;
- changer le nom de l'entreprise ;
- lancer une restauration premium ;
- changer l'e-mail ou le mot de passe.

Il faut un intercepteur qui :

1. demande le code par `POST /v1/moi/codes`, avec le nom de l'action reçu dans
   l'erreur. Le serveur l'envoie par e-mail ;
2. ouvre une boîte de saisie de 6 chiffres ;
3. rejoue la requête avec l'en-tête `X-Code-Confirmation: <code>`.

Le code vaut 2 minutes, pour une seule action. Après 5 essais, il est détruit. Un nouvel
envoi n'est possible qu'après 30 secondes.

Les écrans n'ont alors rien d'autre à prévoir. Modèle : `myMarketerTeam-backend/frontend/src/app/coeur/`.

### C9 : questionnaire d'accueil non validé

Tant que le questionnaire n'est pas validé, plusieurs routes répondent
`{"erreur": {"code": "accueil_requis"}}` (images, agents…). L'ancienne interface y mène
d'office après la connexion. Ici, il faut au moins un bandeau avec un lien vers le
questionnaire, puis l'écran lui-même (voir l'écran 1).

### C10 : liens reçus par e-mail

Les liens de confirmation, d'activation et de réinitialisation pointent vers l'adresse
publique du serveur, c'est-à-dire l'ancienne interface. Le jour de la bascule, il suffira
de changer `url_publique` côté serveur. Les routes doivent alors exister ici, **avec les
mêmes chemins** (voir l'écran 4).

### C11 : déploiement

Le backend lance désormais cette image lui-même. `scripts/demarrer.sh` lance le service
`frontend-officiel` sur `http://localhost:4200`, avec `MMT_API=https://frontend`, l'ancien
Nginx sur le réseau Docker. Votre `compose.yaml` utilise le même port : **ne lancez pas les
deux à la fois.** Le vôtre reste utile quand vous travaillez sans le compose du backend.

## 3. Écrans à créer

Toutes les routes sont sous `/v1`. Chaque écran existe déjà dans l'ancienne interface
(`myMarketerTeam-backend/frontend/src/app/pages/`) : partez de son code pour la logique,
avec le design de ce dépôt.

| # | Priorité | Écran | Ancienne page | Routes |
|---|---|---|---|---|
| 1 | 1 | **Questionnaire d'accueil** : bloque les agents tant qu'il n'est pas validé | `accueil.ts`, `questionnaire.ts` | `GET /accueil`, `POST /accueil/reponses/{cle}`, `POST /accueil/corrections`, `POST /accueil/validation`, `POST /accueil/certification`, `POST /accueil/reprise`, `PUT /accueil/connu/{cle}`, `PUT /accueil/images/{exigence}`, `DELETE /accueil/images/{id}`, `POST /accueil/images/{id}/confirmation`, `POST /accueil/types/confirmation`, lecture audio : `POST /accueil/questions/{cle}/lecture`, `GET/DELETE /accueil/lectures/{tache_id}` |
| 2 | 1 | **Brancher Identité, Collaborateurs, Consommation, Restauration, Contact** (C7) | `entreprise.ts`, `collaborateurs.ts`, `sauvegardes.ts`, `contact.ts` | `GET /entreprise/fiche`, `PUT /entreprise/fiche/{organisation,coordonnees,identite}`, `GET/PUT /entreprise/logo`, `GET/PUT /entreprise/charte`, `GET/POST /entreprise/collaborateurs`, `GET …/titres`, `PATCH …/{id}`, `POST …/{id}/invitation`, `GET /entreprise/offre`, `GET /images/limites`, `GET /sauvegardes`, `POST /sauvegardes/restaurations`, `POST /contact` |
| 3 | 1 | **Création de l'entreprise** (étape 2 de l'inscription, C6) : elle attend que l'espace soit prêt (`environnement_en_preparation`) | `inscription.ts` | `POST /inscription/entreprise` |
| 4 | 1 | **Liens reçus par e-mail** (C10) : `/confirmer-email?jeton=`, `/activer-compte?jeton=`, `/reinitialiser-mot-de-passe?jeton=`, `/confirmer-nouvel-email?jeton=` | `lien.ts`, `activation.ts` | `POST /inscription/confirmation`, `POST /inscription/renvoi`, `POST /inscription/activation`, `POST /auth/reinitialisation`, `POST /moi/email/confirmation` |
| 5 | 1 | **Publications** : grille, validation, créneaux proposés, validations urgentes, médias | `publications.ts` | `GET/POST /publications`, `GET/PATCH/DELETE /publications/{id}`, `POST /publications/{id}/decision`, `GET /publications/{id}/tentatives`, `GET/POST /publications/creneaux`, `POST /publications/creneaux/{id}/decision`, `GET /publications/validations-urgentes`, `POST …/{id}/decision`, `PUT /medias?nom=` (200 Mo au plus) |
| 6 | 2 | **Réseaux sociaux** : connexion TikTok et Facebook, choix de la Page | `reseaux.ts` | `GET/DELETE /connecteurs/{tiktok,facebook}`, `POST /connecteurs/{tiktok,facebook}/connexion`, `PUT /connecteurs/facebook/page`, `GET /connecteurs/tiktok/createur` |
| 7 | 2 | **Documents** : PDF des agents, révisions, validation, refus, téléchargement | `documents.ts` | `GET /documents`, `GET /documents/{id}`, `GET …/telechargement`, `POST …/revisions`, `POST …/validation`, `POST …/refus` |
| 8 | 2 | **Création guidée de la charte et du logo** : cartes dans la conversation (C3, `carte`) | `charte-logo.ts` | `GET/POST /charte-logo`, `POST /charte-logo/actions`, `PUT /charte-logo/logo` |
| 9 | 2 | **Connaissances** : documents de référence et base de connaissance | `connaissances.ts`, `base-connaissance.ts` | `GET/POST /connaissances`, `GET /connaissances/base`, `PUT /connaissances/elements/{cle}`, `POST /connaissances/{id}/validation`, `DELETE /connaissances/{id}`, `POST /connaissances/propositions/{id}/decision` |
| 10 | 3 | **Profil** : nom, téléphone, e-mail, mot de passe | `profil.ts` | `PATCH /moi`, `POST /moi/email`, `POST /moi/mot-de-passe` |
| 11 | 3 | **Mon équipe** : les agents, leur rôle, leur disponibilité | `equipe.ts` | `GET /equipe` |
| 12 | 3 | **Paramètres** : mode de dialogue (C4), vitesse et langue de la voix | `parametres.ts` | `GET/PUT /moi/preferences` |
| 13 | 3 | **Suivi terrain** (premium) | `terrain.ts` | `GET /terrain/plans`, `POST /terrain/plans/{id}/decision`, `POST /terrain/actions/{id}/retour`, `POST /terrain/actions/{id}/difficulte` |
| 14 | 3 | **Comptes IA** : connexion de l'entreprise à ses propres comptes d'IA, par un écran distant | `comptes-ia.ts` | `GET /comptes-ia`, `POST /comptes-ia/{site}/connexion`, `GET …/connexions/{id}/ecran`, `POST …/actions`, `POST …/fin`, `DELETE /comptes-ia/{site}` |
| 15 | 4 | **Administration de la plateforme** : connexion à double facteur, sauvegardes, plafonds (équipe plateforme seulement) | `admin.ts`, `admin-sauvegardes.ts` | `/admin/*` |

Le schéma complet (champs, types, erreurs) se génère depuis le conteneur. `/v1/openapi.json`
est fermé en production.

```bash
cd myMarketerTeam-backend
docker compose exec -T api python -c "import json; from mmt.entrees.api import app; print(json.dumps(app.openapi()))" > openapi.json
```

## 4. Règles de l'API à respecter

- **Erreurs :** `{"erreur": {"code", "message", "champs"?}}`. Le message est en français et
  s'affiche tel quel (`lireErreur`). Le `code` sert aux cas particuliers : `code_requis`,
  `accueil_requis`, `environnement_en_preparation`, `identifiants_invalides`…
- **Session :** déjà bien faite. Le jeton reste en mémoire et le cookie de
  rafraîchissement est HttpOnly. Ne jamais utiliser `localStorage` pour le jeton.
- **Permissions :** `auth.can('…')` pour l'affichage. Le serveur refuse de toute façon.
  - Permissions utilisées par les écrans : `entreprise:modifier`, `collaborateurs:gerer`,
    `sauvegardes:restaurer`, `publications:valider`, `documents:valider`,
    `connaissances:modifier`.
  - Les autres : `entreprise:lire`, `agents:lire`, `agents:utiliser`.
- **Formats :**
  - pays en code ISO (`TN`, `CG`) ;
  - téléphone : `^\+?[0-9][0-9 ().-]{5,24}$` ;
  - mot de passe : 12 caractères au moins ;
  - adresses web complètes (`https://…`) ;
  - fichiers : logo 5 Mo, charte 20 Mo, pièce jointe du contact 10 Mo, conversation et
    médias 200 Mo.
- **CSP :** aucune ressource externe (CDN, polices, scripts). Pas de script en ligne ni
  d'attribut `on…=` dans le HTML produit : voir C1.

## 5. Comment tester

1. Dans `myMarketerTeam-backend` : `./scripts/demarrer.sh`. Le script lance aussi ce
   frontend.
2. Ouvrir http://localhost:4200. L'ancienne interface est sur https://localhost.
3. **Ne créez pas de comptes de test par l'inscription** : les e-mails partent par un vrai
   compte Gmail. Demandez un compte à l'équipe backend.
4. Après une modification : `docker compose --profile frontend-officiel up -d --build frontend-officiel`
   dans le backend, ou votre `compose.yaml`, mais pas les deux à la fois (C11).

## 6. Ce que nous avons vérifié

- **Routes appelées par la branche :** elles existent toutes, sans exception.
- **Réponses à travers le proxy du conteneur, en lecture seule, avec un vrai compte :**
  `/moi`, `/conversations`, `/agents`, `/entreprise/offre` et `/moi/preferences` répondent
  200, avec les champs attendus par `modeles.ts`. Le seul écart est `mode_dialogue` (C4).
- **Design :** absent dans l'image actuelle, présent avec la correction C1.
- **Non vérifié :** l'envoi de messages, de fichiers et de la voix dans un navigateur.
