# Rapport d'avancement : interface Conversation et intégration avec le backend

Branche : `feature/conversation-ui`, partie de `master` (`3f69b58`).
Ce document est mis à jour à chaque avancement : la dernière étape est en tête du journal (section 6).

## 1. En résumé

Le frontend est maintenant branché sur l'API de la plateforme (`myMarketerTeam-backend`)
pour la connexion, l'inscription, le mot de passe oublié, la sidebar, la page Conversation
et le Dashboard. **Le code du backend n'a pas été modifié.**

Les écarts relevés le 15 décembre sont corrigés :

- la voix ne passe plus par Google ou Microsoft, mais par la plateforme ;
- l'historique ne reste plus dans le navigateur : il vient de l'API ;
- les pièces jointes sont réellement envoyées ;
- l'attente de réponse suit l'état réel des messages.

**Rien n'a encore été testé contre un serveur qui tourne** : la plateforme n'était pas
démarrée sur ce poste. Les appels ont été écrits d'après le code du backend et de
l'ancienne interface (section 5).

## 2. État de chaque élément

| Élément | État | API |
|---|---|---|
| Session (jeton en mémoire, cookie de rafraîchissement, reprise au démarrage) | ✅ Branché | `POST /auth/rafraichissement`, `GET /moi` |
| Connexion | ✅ Branché | `POST /auth/connexion` |
| Déconnexion (carte du compte, sidebar) | ✅ Nouveau | `POST /auth/deconnexion` |
| Inscription : prénom, nom, téléphone, pays TN/CG, 3 offres, accord obligatoire | ✅ Branché | `GET /inscription/accord`, `POST /inscription` |
| Mot de passe oublié | ✅ Branché | `POST /auth/mot-de-passe-oublie` |
| Sidebar : vraie entreprise, vrai nom, vraie offre | ✅ Branché | `GET /moi` |
| Historique des conversations, groupé par période | ✅ Branché | `GET /conversations` |
| Fil de discussion : agents (prénom, titre, couleur), fichiers, photos, refus, sources | ✅ Branché | `GET /conversations/{id}/messages`, `GET /agents` |
| Envoi d'un message, réponse aux questions à choix | ✅ Branché | `POST /conversations`, `POST …/messages` (`repond_a`) |
| Indicateur « L'équipe IA réfléchit… » | ✅ Branché | Étapes `recu`, `routage`, `agent`, `collaboration`, `mission` ; relecture toutes les 2 s |
| Pièces jointes, avec progression (10 par message, 200 Mo chacune) | ✅ Branché | `POST …/fichiers?nom=` |
| Dictée (micro) : transcription placée dans la zone de saisie | ✅ Branché | `POST …/vocal`, `GET /taches/{id}`, `GET …/brouillons/{id}` |
| Bouton « Écouter » sous chaque réponse | ✅ Nouveau | `POST …/messages/{id}/lecture`, `DELETE` après écoute |
| Dialogue vocal (activer / désactiver) | ✅ Branché | Préférence `lecture_auto` (`GET/PUT /moi/preferences`) |
| Dashboard : jetons d'IA du mois, agents, publications, réseaux | ✅ Branché | `GET /entreprise/offre` |
| Renommer / supprimer une conversation | ❌ Retiré | Le serveur ne le permet pas |
| Identité de marque : fiche, logo, charte | ✅ Branché (lot 6) | `GET /entreprise/fiche`, `PUT /entreprise/fiche/*`, `GET/PUT /entreprise/logo`, `/entreprise/charte` |
| Logo et charte créés avec l'équipe | ✅ Nouveau (lot 6) | `GET/POST /charte-logo`, `POST /charte-logo/actions`, `PUT /charte-logo/logo` |
| Agents | ✅ Nouveau (lot 6) | `GET /equipe`, `GET /agents` |
| Collaborateurs | ✅ Branché (lot 6) | `/entreprise/collaborateurs`, `…/titres`, `…/{id}`, `…/{id}/invitation` |
| Consommation | ✅ Branché (lot 7) | `GET /entreprise/offre`, `GET /images/limites`, quota de `GET /documents`, `GET /publications` (semaine) |
| Restauration | ✅ Branché (lot 7) | `GET /sauvegardes`, `POST /sauvegardes/restaurations` |
| Contact plateforme | ✅ Branché (lot 7) | `POST /contact` |
| Plans terrain (Premium) | ✅ Nouveau (lot 8) | `GET /terrain/plans`, `POST /terrain/plans/{id}/decision`, `POST /terrain/actions/{id}/retour`, `POST /terrain/actions/{id}/difficulte` |
| Base de connaissances | ✅ Nouveau (lot 8) | `GET /connaissances/base`, `PUT /connaissances/elements/{cle}`, `POST /connaissances/propositions/{id}/decision`, `GET/POST /connaissances`, `POST /connaissances/{id}/validation`, `DELETE /connaissances/{id}` |
| Comptes IA | ❌ Retiré (23/12) | Page retirée à la demande, remplacée par Réseaux sociaux ; les routes `/comptes-ia` restent au serveur |
| Réseaux sociaux (Facebook, TikTok ; Instagram annoncé) | ✅ Page à part (23/12) | `GET /connecteurs/facebook`, `GET /connecteurs/tiktok`, `GET /connecteurs/tiktok/createur`, `POST /connecteurs/{reseau}/connexion`, `PUT /connecteurs/facebook/page`, `DELETE /connecteurs/{reseau}` ; Instagram : aucune route (lot 2 du backend) |
| Mes ventes (tableau de bord) | ⏳ Interface prête, en préparation | Aucune route : module BI (M04) « en attente » au backend ; forme proposée `ResumeVentes` à valider |

## 3. Choix techniques

### Couche d'accès au serveur (`src/app/core/api/`)

| Fichier | Rôle |
|---|---|
| `api.ts` | Classe `Api` (`get`, `post`, `put`, `patch`, `supprimer`, `posterFichier`), toujours sous `/v1`. `lireErreur(e)` renvoie `{code, message}` : le message du serveur, en français, s'affiche tel quel. |
| `session.ts` | `Session` : jeton **en mémoire** (jamais dans le `localStorage`), profil, permissions (`peut()`), rafraîchissement unique en cas de `401`. Intercepteurs `intercepteurJeton` et `intercepteurTunnel` (ngrok). Gardes `connexionRequise` et `deconnexionRequise`. |
| `modeles.ts` | Types des réponses de l'API, repris de l'ancienne interface. |
| `interface-complete.ts` | Lien vers l'ancienne interface, pour les écrans pas encore repris. |

`AuthService` et `PlanService` gardent leur nom pour ne pas casser les écrans existants,
mais lisent la session : `displayName`, `firstName`, `organisation`, `roleLabel`, `can()`.

### Voix

- **Enregistrement :** `MediaRecorder` dans le navigateur (`voice-recorder.ts`). L'audio
  ne part que vers la plateforme. Durée maximale : 2 minutes.
- **Fin de parole en dialogue vocal :** détectée localement avec Web Audio. Le message
  part après 1,5 s de silence ; sans parole pendant 20 s, le dialogue se met en pause et
  propose « Parler ».
- **Lecture :** la plateforme produit l'audio (Piper) quand `lecture_auto` est activé.
  Après l'écoute, le frontend demande sa suppression.
- **Supprimé :** la reconnaissance vocale (Web Speech) et la synthèse vocale du navigateur.

### Une seule route pour la conversation

`/conversation` et `/conversation/:id` passent par la même route (`conversationMatcher`).
Quand une conversation est créée par un premier fichier ou un premier message vocal, la
page n'est pas recréée, et l'envoi en cours n'est pas perdu.

### Service et déploiement

- **Nginx** (`nginx/default.conf.template`) : transmet `/v1/` à la plateforme
  (`MMT_API`, par défaut `https://host.docker.internal`, c'est-à-dire l'ancienne interface
  sur le port 443). Il reprend ses règles :
  - en-têtes de sécurité, CSP sans origine tierce, micro autorisé pour le site seul ;
  - 200 Mo pour les fichiers de la conversation, sans mise en tampon ;
  - `/sante` pour le contrôle de santé.
- **compose.yaml :** l'image s'appelle désormais `mmt-frontend-officiel:local`.
  Elle s'appelait `mmt-frontend:local`, **comme l'image de l'ancienne interface, qu'elle
  écrasait à chaque build**.
- **Polices :** auto-hébergées (`@fontsource/inter`, `@fontsource/montserrat`).
  Google Fonts aurait été bloqué par la CSP.
- **Développement :** `npx ng serve` utilise `proxy.conf.json`, qui transmet `/v1` à
  `https://localhost`.

## 4. Lancer le projet

1. Démarrer la plateforme dans le backend : `./scripts/demarrer.sh`. Elle doit répondre
   sur `https://localhost`.
2. Puis, au choix :
   - conteneur : `docker compose up -d --build`, puis ouvrir http://localhost:4200 ;
   - développement : `npx ng serve`, puis ouvrir http://localhost:4200.

Les liens envoyés par e-mail (confirmation, réinitialisation) mènent toujours à l'ancienne
interface (`url_publique` du serveur) : c'est elle qui termine ces parcours.

## 5. Vérifications faites

- `npx ng build` : OK, sans avertissement.
- `npx ng test --watch=false` : **33/33**.
  - Les 6 specs qui échouaient déjà sur `master` sont corrigées : routeur manquant, test
    « Hello » du gabarit Angular, spec qui contenait le code du composant.
  - Fournisseurs communs dans `src/test-providers.ts`.
  - 10 nouveaux tests : jeton ajouté, pas de jeton à la connexion, rafraîchissement
    après `401` puis requête rejouée, session fermée si le rafraîchissement échoue,
    lecture des erreurs, classement de l'historique, préférence vocale enregistrée et
    annulée en cas de refus, `localStorage` vidé.
- Image Docker : construite ; `nginx -t` OK une fois les variables remplacées.
  - Dans un conteneur jetable, une route profonde de l'application répond 200, `/sante`
    répond `ok`, la CSP et le `Permissions-Policy` sont présents.
  - `/v1/moi` répond 502, comme attendu sans plateforme démarrée.
- **Non vérifié :** tous les échanges réels avec l'API (connexion, messages, fichiers,
  voix), et le micro dans un navigateur.

## 6. Journal

### 15 décembre 2026 : intégration avec le backend

- Couche `core/api/` : appels, erreurs, session et intercepteurs.
- Connexion, déconnexion, inscription et mot de passe oublié branchés.
- Conversation réécrite sur l'API :
  - historique, messages, agents ;
  - questions à choix ;
  - pièces jointes avec progression ;
  - voix servie par la plateforme ;
  - attente de réponse réelle.
- Le menu ⋯ (renommer, supprimer) est retiré : ces routes n'existent pas sur le serveur.
- Sidebar : vraie identité, et bouton « Se déconnecter ».
- Dashboard branché sur l'offre de l'entreprise.
- Nginx, compose, polices et proxy de développement corrigés (section 3).
- Tests réparés et complétés (section 5).

### 15 décembre 2026 : création de la branche

- Branche `feature/conversation-ui` créée, travail de la journée commité.
- La branche `integration/api-backend` (commit `a99e66d`) citée par le rapport
  d'intégration n'est ni dans ce dépôt ni sur GitHub.

### 15 décembre 2026 : inscription bloquée par l'accord d'utilisation

- Symptôme : « L'accord d'utilisation n'a pas pu être chargé », case cochée.
- Cause : la plateforme n'était pas encore démarrée. `GET /v1/inscription/accord` a
  échoué (502), et la version de l'accord n'était demandée qu'à l'ouverture de la page.
- Correctif : à l'envoi du formulaire, la version est redemandée si elle manque.
  Plus besoin de recharger la page.
- Vérifié : une fois la plateforme prête, l'accord répond (`2026-11-24`) via le port 4200.
  Le build passe.

### 15 décembre 2026 : pages des liens reçus par e-mail

- Nouvelles pages, aux chemins écrits par le serveur dans ses e-mails :

  | Chemin | Page | API |
  |---|---|---|
  | `/confirmer-email` | `features/auth/lien` | `POST /inscription/confirmation` |
  | `/confirmer-nouvel-email` | `features/auth/lien` | `POST /moi/email/confirmation` |
  | `/reinitialiser-mot-de-passe` | `features/auth/reset` | `POST /auth/reinitialisation` |
  | `/activer-compte` | `features/auth/activation` | `POST /inscription/activation` |

- Ces routes n'ont pas de garde : un lien s'ouvre connecté ou non.
- Tests : 3 nouveaux pour la confirmation, 36 au total, tous verts. Build et image Docker
  reconstruits.
- Configuration de la plateforme (`.env` du backend, sans toucher à son code) :
  - e-mails envoyés par Gmail ; envoi de test accepté par Gmail ;
  - `MMT_URL_PUBLIQUE=http://127.0.0.1:4200` (conteneur de ce frontend), à la place du tunnel
    ngrok, gardé en commentaire. Les liens des e-mails ouvrent donc ces pages.
  - TikTok a besoin de l'adresse publique : réactiver la ligne ngrok pour le tester.
- Liens de confirmation renvoyés (`POST /inscription/renvoi`) aux deux comptes en attente.

### 15 décembre 2026 : étape 2 de l'inscription (organisation)

- Avant, la première connexion renvoyait vers le formulaire `/entreprise` de l'ancienne
  interface. Il ne reprenait que le nom et le pays, et demandait de se reconnecter.
- Nouvelle page `/organisation` (`features/organisation`), branchée sur
  `POST /inscription/entreprise`. Elle demande tous les champs du schéma `CreationEntreprise` :
  - Organisation : fuseau horaire et devise déduits du pays, modifiables ;
  - Coordonnées ;
  - Réseaux sociaux : Facebook, LinkedIn, Instagram, jusqu'à 10 autres ;
  - Identité de marque : vision, valeurs, objectifs, mots interdits.
- Pré-remplie avec l'inscription : nom de l'organisation (aussi en raison sociale), pays,
  téléphone, e-mail.
- Navigation :
  - la connexion mène à `/organisation` tant que l'organisation n'existe pas ;
  - la garde `organisationRequise` y renvoie depuis l'espace de travail ;
  - la garde `organisationAbsente` en sort une fois l'organisation créée.
- Premium : la page attend que l'environnement dédié soit prêt (`environnement_en_preparation`).
- Vérifié :
  - 4 nouveaux tests, 40 au total, tous verts ;
  - une requête type est acceptée par le schéma du serveur ;
  - build et image Docker refaits.
- Reste dans l'ancienne interface : le questionnaire d'accueil, qui suit cette étape et
  conditionne le travail des agents.

### 15 décembre 2026 : ancienne interface mise à jour depuis GitHub

- Source : branche `origin/retours/questionnaire-et-formulaires` du dépôt backend (9 commits
  d'avance sur `main`).
- Seul `myMarketerTeam-backend/frontend/` a été repris : 21 fichiers modifiés et 13 ajoutés,
  sans commit. Le backend lui-même est resté sur `main`.
- Apports : questionnaire d'accueil en 15 questions, listes et aides de saisie, écrans
  Documents, Charte et logo, Paramètres, Résumé de l'entreprise.
- Image `mmt-frontend:local` reconstruite ; l'interface répond sur `https://localhost`.
- Pas encore utilisable faute de routes dans le backend actuel : Documents, Charte et logo,
  lecture à voix haute du questionnaire. Il faudra le backend de la branche.
- Cette branche cherche la pile d'IA dans `../myMarketerTeam`. Sous Windows, la casse ne compte
  pas : ce chemin désigne ce dépôt-ci. Les modifications locales du backend (`../service-ia`)
  évitent ce conflit.

### 16 décembre 2026 : tout démarrer en une commande

- `npm run dev` (`scripts/dev.mjs`), dans l'ordre :
  1. démarre Docker Desktop s'il le faut ;
  2. démarre la plateforme (`docker compose up -d --wait` dans `../myMarketerTeam-backend`) ;
  3. lance `ng serve`.
- Vérifié sur le port 4300 : les trois étapes passent et l'API répond par le proxy.
- `MMT_URL_PUBLIQUE=http://localhost:4200` dans le `.env` du backend : les liens des e-mails
  ouvrent `ng serve`.

### 16 décembre 2026 : correction de la page blanche sur « / »

- Cause : les routes des liens e-mail étaient regroupées sous un parent à chemin vide.
  Angular le choisissait aussi pour `/` et pour les adresses inconnues : il affichait le cadre
  de connexion sans page dedans.
- Correction : un parent par chemin (`confirmer-email`, `confirmer-nouvel-email`,
  `reinitialiser-mot-de-passe`, `activer-compte`).
- Vérifié :
  - `app.routes.spec.ts` (3 tests) ; 43 tests au total, tous verts ;
  - rendu réel dans Edge sans fenêtre : `/` et `/connexion` affichent la connexion,
    `/inscription` affiche la création de compte.

### 16 décembre 2026 : questionnaire d'accueil

- Nouvelle page `/questionnaire` (`features/questionnaire`), reprise de l'ancienne interface
  (`pages/questionnaire.ts`, branche `main`), branchée sur `/v1/accueil` :
  - certification ;
  - « ce que nous savons déjà », modifiable ;
  - questions de l'agent, avec relances et « Je ne sais pas » ;
  - types d'activité, liste des articles ou services ;
  - photos contrôlées ;
  - résumé à valider ou à corriger dans une conversation.
- Lien « Questionnaire d'accueil » dans Paramètres. Après la création de l'organisation, la page
  s'ouvre directement.
- Garde `questionnaireRequis` sur la Conversation, comme dans l'ancienne interface (discussion).
- Vérifié : 5 nouveaux tests, 48 au total, tous verts ; build.
- Limite : le serveur fait juger chaque réponse par un modèle (Claude, ou `mmt-routeur` d'Ollama
  en secours). Les clés Claude, OpenAI et Gemini du backend sont vides : sans modèle, le
  questionnaire s'arrête à « … lit votre réponse » après la première réponse.
- Pile d'IA : dépôt `AnoNymos-24/myMarketerTeam` cloné dans `../service-ia`, mais pas démarré.
  On utilise à la place l'Ollama Windows déjà installé :
  - `mmt-routeur` créé à partir de `mistral` (mêmes réglages que le Modelfile), plus
    `mmt-embeddings` (`nomic-embed-text`) ;
  - `compose.override.yaml` du backend : `MMT_OLLAMA_URL=http://host.docker.internal:11434`
    pour les workers ;
  - vérifié : les deux workers obtiennent une réponse de `mmt-routeur`.
- Ce qui bloque encore : dans `ia.affectations`, presque tous les agents ont Claude pour modèle
  principal, dont `accueil`, `superviseur` et `marketing`. Une clé absente donne
  `fournisseur_non_configure`, qui ne déclenche pas le modèle de secours. Il faut donc une clé
  Claude, ou réaffecter ces agents à `mmt-routeur`.

### 20 décembre 2026 : logo sur les pages de connexion

- Logo myMarketerTeam (`public/logo-mymarketerteam.png`, marges blanches rognées, 960 × 161)
  à la place du texte « myMarketerTeam ». Il apparaît sur :
  - la connexion, la création de compte (formulaire et « Vérifiez vos e-mails »), le mot de
    passe oublié ;
  - les pages des liens e-mail (confirmation, nouveau mot de passe, activation).
- Classe `.auth-logo` dans `styles.scss` : 240 px de large.
- Panneau sombre de gauche (`auth-layout`) : logo pour fond sombre, avec le slogan « Une
  équipe marketing à votre service » (`public/logo-mymarketerteam-sombre.png`, fond
  transparent, 1000 × 223, classe `.hero-logo`, 360 px de large).
- Vérifié : captures réelles dans Edge sans fenêtre ; 64 tests verts.

### 20 décembre 2026 : animation du titre du panneau de connexion

- `auth-layout` : le titre et le sous-titre sont découpés en mots, sans changer le texte, et
  animés en CSS pur (environ 4,5 s) :
  - titre mot par mot, en fondu avec une petite montée et un flou qui se dissipe (0,2 à 1,4 s) ;
  - lueur bleu-cyan sur « stratégie marketing, » et « mouvement. », qui finit en halo discret
    (1,5 à 2,7 s), et halo radial très doux derrière le titre ;
  - sous-titre mot par mot (2,0 à 4,2 s).
- `prefers-reduced-motion` : texte affiché d'emblée, sans animation.
- Vérifié :
  - 2 tests (texte exact au caractère près, mots mis en lumière) ; 65 au total, tous verts ;
  - captures en temps réel à 0,6 s, 1,8 s, 3 s et 5,5 s (Edge piloté par le protocole CDP).
    Le mode `--virtual-time-budget` ne fait pas avancer les animations CSS.

### 22 décembre 2026 : page Organisation recentrée

- Défaut : la page était collée à gauche, sans fond sur toute la largeur. Elle est un enfant
  direct de `app-root` (`display:flex`) et ne prenait que la largeur de son contenu. Correction
  dans son `:host` : `flex: 1; min-width: 0`.
- Logo à la place du texte « myMarketerTeam » ; fond blanc du logo clair rendu transparent.
- Vérifié : capture réelle avec une session simulée (réponses `/v1` interceptées par CDP).

### 22 décembre 2026 : questions au développeur backend

- Analyse du blocage par le questionnaire d'accueil et des écrans encore en maquette.
  Aucun code modifié.
- `docs/questions-backend.md` : 29 questions pour le développeur backend, dont 11 bloquantes.
  Elles portent sur :
  - la source de vérité « questionnaire validé » ;
  - les routes à refuser et le code 409 ou 403 ;
  - les corrections ;
  - les champs d'Identité, Collaborateurs, Consommation, Restauration et Contact ;
  - les routes `/veille` absentes de `main`.
- Des contrats sont proposés pour ce qui manque : `accueil_valide` dans `/moi`, suppression de
  collaborateur, places, consommation, propositions de charte.
- La correction (garde centralisé, menu, vraies données) attend ces réponses.

### 22 décembre 2026 : backend local passé sur la branche à jour, nouveau parcours d'inscription

- **Backend local :**
  - passé de `main` (`268ce54`, inchangée depuis le 6 décembre) à
    `retours/questionnaire-et-formulaires` (`630b055`, 12 commits du 16 au 19 décembre) ;
  - modifications locales sauvegardées dans `git stash` et dans
    `../sauvegarde-backend-2026-12-22/` ;
  - chemin `../service-ia` remis dans `compose.yaml`, `scripts/demarrer.sh` et
    `scripts/verifier.sh` ; `compose.override.yaml` gardé (Ollama de Windows) ;
  - 10 migrations appliquées ; 19 services en marche, dont les nouveaux `veille`, `recherche`
    (SearXNG) et `restauration`. Les routes `/v1/veille/*` et `/v1/charte-logo` répondent.
- **Limite :** l'image de l'interface de test (`frontend/` du backend) ne compile plus sur
  cette branche (`Cannot find native binding`, paquet rolldown musl sauté par `npm ci`).
  L'ancienne image reste en service comme proxy HTTPS de `ng serve`. Question posée au backend
  (Q31).
- **Inscription :** la branche ne prend plus le mot de passe à l'inscription ; il est choisi
  en ouvrant le lien de confirmation.
  - `register` : champs mot de passe retirés, `mot_de_passe` retiré de `POST /inscription` ;
  - `/confirmer-email` ouvre `ActivationComponent` en mode `inscription`, qui envoie
    `POST /inscription/confirmation { jeton, mot_de_passe }`, sans accord à cocher. Avec un
    lien expiré (`lien_invalide`), la page propose de recommencer l'inscription ;
  - `/activer-compte` : mode `invitation`, inchangé ;
  - `LienComponent` ne sert plus qu'au changement d'adresse.
- `docs/questions-backend.md` mis à jour avec les réponses déjà visibles sur la branche (veille,
  charte et logo, limite du contact) ; ajout de Q30 (inscription), Q31 (branche de référence)
  et Q32 (nouveaux écrans).
- Vérifié : 68 tests verts (4 nouveaux pour l'activation) ; build de production réussi.
- À noter : les nouveaux agents `veille` (`claude`) et `taches_legeres` (`claude-leger`) n'ont
  pas de clé Claude ; ils échoueront tant qu'ils ne sont pas réaffectés à un modèle local.


### 22 décembre 2026 : refonte, lot 1 (base commune)

Source : dossier `refonte-frontend` (consignes, maquettes validées, 4 documents du backend).
Routes vérifiées dans le schéma OpenAPI de l'API en service (139 routes). Ordre des lots :
base, questionnaire, conversation, compte et documents, publications, marque et agents,
consommation et restauration, plans et connaissances.

- **Couleurs et thème** : `styles.scss` reprend les jetons de `tokens.css`, en clair et en sombre
  gris neutre (`<html data-theme="sombre">`). Les anciens noms (`--brand`, `--muted`…) et ceux
  de la conversation (`--c-*`) deviennent des alias : les pages pas encore refaites suivent le
  thème. Bouton principal en aplat violet, en pilule ; plus de dégradé sur les boutons.
  `ThemeService` garde le choix sur l'appareil, sinon suit le système.
- **Polices** : Montserrat 500 ajouté (les autres graisses étaient déjà chargées par
  `@fontsource`).
- **Icônes** : `public/icones/interface.svg`, le sprite Lucide de la charte et les icônes des
  maquettes (`ui-*`), via `<app-icone nom="…">`.
- **Logos** : les 6 logos dans `public/logos/` ; connexion et inscription en
  `logo-couleur-slogan` (version claire en sombre) ; favicon `icone-m`.
- **Menu** (`layout/shell`) : bleu nuit dans les deux thèmes, ordre décidé (Tableau de bord,
  Nouvelle conversation, Récents sur 7 jours, Publications, Plans terrain, Paramètres).
  « Nouvelle conversation » masquée sans `agents:utiliser` ; Collaborateurs pour
  l'administrateur ; Comptes IA avec `entreprise:modifier` ; Restauration avec
  `sauvegardes:restaurer` ; Plans terrain en Premium, avec un badge par plan `propose`.
  Rôle : « Administrateur », ou le titre du collaborateur. Questionnaire retiré du menu.
  Mobile : bandeau et bouton de menu. Les entrées des pages pas encore livrées restent
  masquées (`PAGES_LIVREES`).
- **Règles écrites une fois** : `core/droits.ts` (permissions, offre, rôle, adresse des
  offres vide donc boutons « Voir les offres » masqués) et `core/libelles.ts` (mots des états,
  format des dates).
- **Composants communs** : code de confirmation (`CodeConfirmation` : sur `403 code_requis`,
  envoi du code par `POST /moi/codes`, fenêtre avec compte à rebours, rejeu avec
  `X-Code-Confirmation`), confirmation de suppression, états d'une liste, verrou d'offre,
  badge d'état, en-tête de page avec le bouton du thème, losange animé.
- Fichiers de gabarit vides (« works! ») supprimés.
- Vérifié : 83 tests verts (15 nouveaux) ; build réussi ; captures en 1440 et 390 px, clair
  et sombre, administrateur Premium et lecteur Free, avec des réponses `/v1` simulées dans
  le navigateur.

### 22 décembre 2026 : refonte, lot 2 (questionnaire d'accueil)

Source : maquette `Questionnaire`, document backend 2, routes `/v1/accueil/*` du schéma OpenAPI
et code du serveur (lecture seule).

- **Plein écran, sans menu** : la route `/questionnaire` sort du cadre à menu ; tétière bleu
  nuit avec le logo et le bouton du thème.
- **Imposé tant que le résumé n'est pas validé** : garde `accueilRequis` sur toutes les pages
  du cadre (remplace `questionnaireRequis`, qui ne gardait que la conversation). Pendant des
  corrections, seule la conversation reste ouverte. Une fois validé, le serveur n'est plus
  interrogé (`Session.accueilValide`, remis à zéro à la déconnexion). En cas d'erreur réseau, la
  garde laisse passer : le serveur refuse de toute façon les missions (`accueil_requis`).
- **Tous les écrans du document 2** : certification (texte modifié : relire et recocher),
  « Léo prépare vos questions », questions (texte, choix, types avec le principal, Oui/Non,
  catalogue ligne par ligne avec l'erreur sur sa ligne), relances en dialogue (« Essai N sur
  3 », choix et « Autre »), « Léo lit votre réponse », doute sur le type d'activité, photos
  (dépôt ou choix, contrôle JPG/PNG et 10 Mo avant l'envoi, messages du serveur sous la zone,
  « Oui, elle concerne mon activité » / « Retirer »), rédaction, résumé (synthèse, fiche,
  « à confirmer », « Non renseigné », catalogue, photos, raisons de blocage), choix des points
  à corriger, pause après 3 essais, fin, et écran d'attente du collaborateur.
- **Progression** : « Question N sur 15 au plus » (`maximum_questions`) avec la jauge.
- **« Ce que nous savons déjà »** : modifiable ligne par ligne ; valeur vide refusée avant
  l'envoi.
- **« Écouter »** : voix préparée par la plateforme (`POST /accueil/questions/{cle}/lecture`,
  suivi de `GET /accueil/lectures/{id}`), jouée, puis effacée (`DELETE`). En cas d'échec :
  « Lecture indisponible ». Aucune synthèse vocale du navigateur.
- **Corriger** : on reste sur le questionnaire, qui repose les points rouverts ; un lien
  ouvre la conversation.
- Le champ technique `resume.modele` n'est jamais affiché.
- Vérifié : 98 tests verts (15 nouveaux, dont la garde) ; build réussi ; captures de chaque
  écran en 1440 et 390 px, clair et sombre, administrateur et collaborateur, avec des réponses
  `/v1` simulées dans le navigateur.

### 22 décembre 2026 : refonte, lot 3 (conversation et accueil)

Source : maquette `Main`, captures `0-conversation-accueil` et `5-offres-et-roles`
(conversation du lecteur et de l'analyste), document backend 1 (sections 2 à 4).

- **Le travail de Dieuviel sur la conversation est conservé tel quel** : lecture à voix haute
  par icônes, lecture automatique, réponses mises en forme, validation urgente, création de
  la charte, avis des demandes longues, dictée et dialogue vocal. Leurs composants ne sont pas
  modifiés ; seule la page qui les accueille change d'habillage. Leurs tests passent.
- **Mise en page de la maquette** : la conversation occupe tout le cadre ; bandeau avec
  l'e-mail, l'offre et le bouton du thème ; titre et « Lecture automatique » ; réponses des
  agents en cartes avec l'icône de l'équipe, le nom et le titre ; bulles de la personne avec
  l'heure dessous ; saisie en carte, bouton d'envoi lavande (le seul bouton violet reste celui
  des validations).
- **Losange** : fixe à l'accueil (« Bonjour …, que préparons-nous aujourd'hui ? »), animé quand
  l'équipe travaille (« L'équipe réfléchit… », avec l'étape rédigée par la plateforme si elle
  existe).
- **Lecteur** (sans `agents:utiliser`) : la saisie est remplacée par « Votre accès permet de
  lire les échanges. » ; choix des questions désactivés, pas de retouche d'image, pas de
  suggestions. Les validations urgentes restaient déjà réservées à `publications:valider`.
- **Images** : « Images aujourd'hui » (et non « ce mois-ci ») : la route `/images/limites`
  compte par jour.
- **Pages proposées par Léo** (`page_id`) : les 17 du document 1 sont traduites, dans
  `core/pages.ts`, partagé avec le menu (`PAGES_LIVREES` y est déplacé). Selon le cas :
  bouton « Ouvrir … », « non inclus dans votre offre », « Votre accès ne permet pas d'ouvrir
  la page », ou « pas encore disponible dans cette interface » tant que la page n'est pas
  livrée.
- Non repris de la maquette : la mention « Administration » du bandeau (elle désigne la
  console d'administration, en suspens) et la carte de publication dans le fil (le serveur
  n'envoie pas de publication dans les messages ; elles passent par les validations urgentes
  et la page Publications, lot 5).
- Feuille de style de la page : 11,94 ko pour une limite d'erreur de 12 ko. La prochaine
  retouche devra en retirer autant qu'elle ajoute, ou relever la limite dans `angular.json`.
- Vérifié : 101 tests verts (3 nouveaux) ; build réussi ; captures en 1440 et 390 px, clair
  et sombre, administrateur Premium et lecteur Free, réflexion et accueil.

### 22 décembre 2026 : refonte, lot 4 (Mon compte, Préférences, Documents)

Source : maquettes `Compte`, `Preferences`, `Documents`, `Document`, captures `2-priorite-1`
et `5-offres-et-roles`, document backend 1 (documents et quotas), OpenAPI.

- **Mon compte** (`/compte`) : profil (`PATCH /moi`), mot de passe (12 caractères minimum)
  et adresse e-mail, ces deux derniers avec le code reçu par e-mail (`CodeConfirmation`).
  Les erreurs du serveur s'affichent sous le champ concerné (`erreur.champs`). Encadré
  « Votre organisation » : e-mail, organisation, rôle, titre, offre.
- **Préférences** (`/preferences`) : mode de dialogue standard ou synthétique, lecture
  automatique, langue et vitesse de la voix (`PUT /moi/preferences`). Chaque changement est
  enregistré aussitôt, et l'ancienne valeur revient si le serveur refuse. La lecture
  automatique passe par le service de la conversation (travail de Dieuviel) : la
  conversation et la page restent d'accord.
- **Documents** (`/documents`) : tableau (cartes sur mobile), filtres par état, motif du refus
  ou raison de l'échec sous le titre, états chargement, vide et erreur. Le bandeau du quota
  suit la réponse du serveur :
  - Free : « livrés en texte (Markdown) », sans « 0 sur 0 » ;
  - Standard : « X PDF utilisés sur 10 », avec le message quand le quota est atteint ;
  - Premium : pas de compteur.

  « Demander un document » ouvre une conversation ; il est réservé à `agents:utiliser`.
  L'agent auteur est affiché avec son nom du catalogue `/agents` (le serveur envoie un code).
- **Lire et décider** (`/documents/:id`) :
  - le contenu est rendu section par section : texte, tableau et schéma (étapes et liens) ;
    les graphiques, calculés par le serveur pour le PDF seulement, sont signalés par une
    ligne ;
  - Valider et Refuser (motif obligatoire, fenêtre) n'apparaissent que sur un document
    « À valider », comme le serveur l'exige ;
  - Demander une révision est caché s'il ne reste plus de révision ou si une version est en
    préparation ; la demande part dans la conversation d'origine, avec un lien pour y aller ;
  - Télécharger n'apparaît que si le serveur l'autorise ;
  - sans `documents:valider` : lecture seule, « En attente de validation par un responsable ».
- Les liens « Comparer les offres » et « Passer à l'offre Premium » restent cachés tant que
  `ADRESSE_OFFRES` est vide.
- Corrigé au passage : le bouton « Réessayer » des listes en erreur (composant commun
  `etat-liste`) avait son texte collé en haut.
- Ajouté à `libelles.ts` : `dateJour` (« 21 décembre 2026 », sans le jour de la semaine).
- Vérifié :
  - 121 tests verts, dont 20 nouveaux sur les quatre pages ;
  - le test des pages proposées par Léo est mis à jour (Documents est maintenant livrée) ;
  - build réussi ;
  - captures en 1440 et 390 px, clair et sombre, Standard (quota atteint), Premium, lecteur
    Free, liste vide, erreur du serveur, fenêtre de refus.

### 22 décembre 2026 : refonte, lot 5 (Publications, Créneaux, Réseaux)

Source : maquettes `Publications`, `Publication`, `PublicationForm`, `Creneaux`, `Reseaux`,
captures `2-priorite-1` et `5-offres-et-roles`, document backend 3, OpenAPI.

- **Cadre** (`/publications`) : titre et trois onglets, Calendrier, Créneaux et Réseaux connectés.
  « Créer une publication » n'apparaît que sur le calendrier, et seulement avec
  `agents:utiliser`.
- **Calendrier** :
  - vue mois (`GET /publications?du&au`) ou liste ; la liste est toujours affichée sur mobile ;
  - filtres par réseau et par état ;
  - bandeau des validations urgentes, réservé à `publications:valider` ;
  - en Free, compteur de la semaine (« 1 publication sur 1 ») ;
  - motif du refus ou erreur du réseau sous le texte ;
  - états chargement, vide et erreur.
- **Fiche d'une publication** (`/publications/:id`) :
  - média, contrôle de marque et tentatives de publication ;
  - décision : consentement obligatoire pour valider ; refus avec motif, seulement sur une
    publication « À valider » ;
  - confidentialité TikTok demandée si elle manque ;
  - fenêtre urgente : la décision passe par `/validations-urgentes/{id}/decision` ;
  - sans `publications:valider` : « En attente de validation par un responsable » ;
  - « Modifier » et « Annuler la publication » selon l'état.
- **Créer / modifier** (`/publications/nouvelle`, `/publications/:id/modifier`) :
  - réseau (un réseau hors offre est grisé ; un réseau non connecté renvoie vers Réseaux) ;
  - texte (2 200 caractères au plus) ;
  - média déposé par `PUT /medias` ;
  - réglages TikTok tirés du compte créateur : confidentialité sans valeur par défaut,
    options imposées par le compte, contenu de marque incompatible avec « Moi uniquement »,
    image de couverture ;
  - date et heure proposées sur le prochain créneau, au moins deux minutes plus tard.
- **Créneaux** :
  - créneaux en vigueur par réseau, avec le prochain ;
  - saisie (jours et heure, dix créneaux au plus), réservée à `publications:valider` ;
  - propositions de l'équipe à accepter ou refuser.
- **Réseaux connectés** :
  - Facebook (choix de la Page) et TikTok (profil du créateur) ;
  - connexion, reconnexion et déconnexion, réservées à l'administrateur ;
  - états : connecté, connexion expirée, non disponible, non inclus dans l'offre ;
  - message au retour de Facebook ou TikTok, puis l'adresse est nettoyée.
- Routes ajoutées :
  - `/reseaux` renvoie vers `/publications/reseaux`, sans perdre les paramètres : le retour
    de connexion du backend et les e-mails d'alerte visent `/reseaux` ;
  - `/publications` est déjà l'adresse utilisée par les e-mails.
- Ajouts communs :
  - `OffreService`, qui garde en mémoire `GET /entreprise/offre` ;
  - `Api.deposerFichier` (corps brut, pour `PUT /medias`) ;
  - libellés : origines, confidentialités, jours, durées, créneaux ;
  - `initiale()`, pour l'avatar de secours.
- Corrigé au passage dans l'en-tête commun : sur mobile, le titre vient d'abord, les boutons
  à côté ou dessous, comme dans les maquettes. Avant, les boutons passaient au-dessus du
  titre.
- Choix et constats à valider :
  - **jours des créneaux : 0 = lundi … 6 = dimanche**, comme l'OpenAPI (le document 3
    annonce 1 à 7) ;
  - `GET /publications/creneaux` ne renvoie que les propositions en attente : pas
    d'historique « Remplacée » comme dans la maquette ; les décisions prises restent
    affichées jusqu'au rechargement ;
  - le « Supprimer » de la maquette est une annulation côté serveur (`DELETE` passe la
    publication à « Annulée ») : le bouton s'appelle donc « Annuler la publication » ;
  - une publication refusée redevient « Brouillon », avec son motif (question 1 de
    `PAGES_ET_CHAMPS`) ;
  - le motif du refus est obligatoire dans l'interface, alors que le serveur l'accepte vide.
- Test de Dieuviel « propose les pages de l'équipe, et signale celles qui manquent » : sa
  donnée d'exemple `publications` est remplacée par une page inconnue, puisque Publications
  est désormais livrée. Ce que vérifie le test ne change pas, et son code n'est pas touché.
- Vérifié :
  - 150 tests verts, dont 29 nouveaux ;
  - build réussi ;
  - captures en 1440 et 390 px, clair et sombre : Standard, Premium, Free, Analyste,
    lecteur, liste vide, erreur, retour de connexion.

### 22 décembre 2026 : refonte, lot 6 (Identité de marque, Logo et charte, Agents, Collaborateurs)

Source : maquettes `Marque`, `CharteLogo`, `Agents`, `Collaborateurs`, captures `3-priorite-2`
et `5-offres-et-roles`, documents backend 1 à 3, OpenAPI.

- **Identité de marque** (`/identite`) :
  - quatre cartes (Entreprise, Adresse, Contact, Marque) remplies par `GET /entreprise/fiche` ;
  - à l'enregistrement, seules les sections modifiées partent, dans l'ordre organisation,
    coordonnées, identité ; le nom, la raison sociale et le matricule demandent le code reçu
    par e-mail (cadenas « Code demandé pour modifier ») ;
  - contrôles avant envoi : champs obligatoires, téléphone, e-mail, adresses web, autres
    réseaux (dix au plus) ; le changement de pays propose le fuseau et la devise ;
  - fichiers : logo et charte lus comme fichiers, avec envoi ou remplacement ; un 404 veut
    dire « pas encore de fichier » ;
  - en Free, la charte créée sur la plateforme se lit à l'écran (« Voir la charte ») ;
  - carte « Pas de logo ni de charte ? » : lance la création avec l'équipe, ou montre
    l'avancement ;
  - sans `entreprise:modifier` : bandeau de lecture seule, champs désactivés, aucun envoi ni
    création proposés.
- **Logo et charte** (`/identite/charte-logo`, nouvelle page) :
  - barre en quatre étapes : Questions, Charte, Logo, Charte finale ;
  - vues : questions de l'agent, première charte (couleurs, polices, ton), trois pistes de
    logo avec leur contrôle (« Contrôle en cours », « Nom mal écrit »), charte finale à
    valider, charte validée ;
  - les gestes viennent de `actions` du serveur : continuer, corriger (avec les corrections
    restantes), choisir ou garder un logo, déposer son logo, valider, arrêter, reprendre ;
  - « Léo prépare la suite… » relit l'état toutes les 5 s ; service indisponible ou étape
    échouée : message et gestes de secours ;
  - charte validée : PDF à télécharger ou à produire ; en Free, lecture à l'écran ;
  - en lecture seule : aucun geste, même si le serveur en propose.
- **Agents** (`/agents`, nouvelle page) :
  - groupes Actifs, Non inclus dans votre offre, Bientôt disponibles, d'après `GET /equipe` ;
  - nom, image et phrase fixés dans l'interface : les libellés du serveur citent des
    modèles (« Stratège (MOM 14B) ») ; le prénom vient de `GET /agents` (« Léo,
    superviseur ») ;
  - « Disponible avec l'offre Standard / Premium » pour les agents hors offre ;
  - « Écrire à … » ouvre une nouvelle conversation, seulement avec `agents:utiliser`.
- **Collaborateurs** (`/collaborateurs`, réécrite) :
  - tableau sur ordinateur, cartes sur mobile ;
  - inviter (prénom, nom, e-mail, titre avec la liste de ce qu'il permet) ;
  - changer le titre, désactiver (avec confirmation), réactiver : code par e-mail ;
  - renvoyer l'invitation ;
  - réservé à l'administrateur ; les autres voient un message.
- Supprimés (données fictives) : onglets de l'ancienne page Identité, `brand.service`,
  `members.service`, ancien modèle et anciens composants Collaborateurs.
- Ajouts communs :
  - `Api.fichier()` (lecture d'un fichier, avec le code d'erreur relu dans la réponse) ;
  - `core/erreurs.ts` (contrôles partagés avec Mon compte) ;
  - libellés : versions de charte, contrôle des logos, agents.
- En-tête commun sur mobile : le bouton du thème reste à côté du titre quand il y a la
  place, comme dans les maquettes.
- Choix et constats à valider :
  - **on ne peut pas écrire à un agent précis** : `NouveauMessage` n'a pas de champ agent ;
    « Écrire à cet agent » ouvre une conversation et le superviseur répartit ;
  - **une invitation ne peut pas être désactivée** : le serveur ignore `actif` tant que le
    compte n'est pas activé ; le bouton « Désactiver » de la maquette est donc masqué sur
    les invitations ;
  - l'offre qui débloque chaque agent vient de la liste fixe du document 1 (aucun champ du
    serveur, question 14 de `PAGES_ET_CHAMPS`) ;
  - la liste des formes juridiques est proposée par l'interface ; le serveur accepte un
    texte libre ;
  - en attente d'un service, pas de « Réessayer » : le serveur ne le propose qu'après un
    échec ;
  - « Comparer les offres » reste masqué tant que `ADRESSE_OFFRES` est vide.
- Vérifié :
  - 163 tests verts, dont 23 sur les écrans du lot (les anciens tests des pages fictives
    sont partis avec elles) ;
  - build réussi (seul l'avertissement connu sur la taille du style de la conversation) ;
  - captures en 1440 et 390 px, clair et sombre : Premium, Standard, Free, Analyste, toutes
    les étapes de la création, liste vide, erreur.

### 22 décembre 2026 : refonte, lot 7 (Consommation, Restauration, Contact)

Source : maquettes `Consommation`, `Restauration`, `Contact`, captures `3-priorite-2` et
`5-offres-et-roles`, OpenAPI, code des routes du backend (lecture seule).

- **Consommation** (`/consommation`, réécrite) :
  - jetons d'IA du mois : jauge en Free (« 92 % de votre limite du mois »), « Sans limite »
    ailleurs ; bandeau à partir de 90 %, puis à 100 % ;
  - votre offre, avec « Voir les agents inclus » ;
  - créations et retouches d'images restantes pour la personne, aujourd'hui ;
  - documents : « En texte » (Free), « X sur 10 » PDF du mois (Standard), « Sans limite » ;
  - publications de la semaine, en Free seulement, comptées par l'écran comme le serveur
    (programmées, en cours, publiées) ;
  - réseaux permis, et ceux que l'offre n'inclut pas ;
  - l'offre est indispensable (sinon état d'erreur) ; une autre carte illisible est masquée.
- **Restauration** (`/restauration`, réécrite), réservée à `sauvegardes:restaurer` :
  - mode, fréquence des sauvegardes et offre ; « Avant de restaurer » ;
  - points de restauration (date, lignes, fichiers, taille), tableau ou cartes sur mobile ;
  - Premium : « Restaurer » après confirmation, avec le code reçu par e-mail ; Standard :
    « Demander la restauration », la plateforme l'applique ou la refuse ; Free : « Non
    incluse dans votre offre » ;
  - suivi des demandes : bilan (lignes et fichiers restaurés), erreur, motif du refus ;
    bandeau « Restauration en cours » et relecture toutes les 10 s tant qu'une demande
    attend ou tourne ; une seule restauration à la fois ;
  - états chargement, vide et erreur.
- **Contact plateforme** (`/contact`, réécrite), ouvert à tous :
  - objet (200 caractères), message (10 000), une pièce jointe de 10 Mo au plus, sans
    archive, contrôlée avant l'envoi puis envoyée en base64 ;
  - accusé : numéro de demande, message du serveur, objet, date, « Écrire un autre
    message » ;
  - refus du serveur affichés tels quels (cinq messages par heure au plus) ;
  - « Écrire à l'équipe » seulement avec `agents:utiliser`.
- Dates : le premier du mois s'écrit « 1er déc. ».
- Supprimé : les données fictives des trois anciennes pages.
- Choix et constats à valider :
  - « Comparer les offres » et « Voir les offres » restent masqués (`ADRESSE_OFFRES`
    vide) ;
  - le serveur n'expose pas la date de la prochaine sauvegarde : seule la fréquence est
    affichée ;
  - la confirmation dit ce qui sera remplacé (conversations, documents, publications),
    comme le choix de la maquette (question 5 de `PAGES_ET_CHAMPS`) ;
  - le contact ne garde pas l'historique des demandes : seul l'accusé du dernier envoi est
    affiché.
- Vérifié :
  - 173 tests verts, dont 13 sur les écrans du lot ;
  - build réussi (seul l'avertissement connu sur la taille du style de la conversation) ;
  - captures en 1440 et 390 px, clair et sombre : Premium, Standard, Free, Analyste,
    confirmation, restauration en cours, liste vide, erreurs, message envoyé.

### 22 décembre 2026 : refonte, lot 8 (Plans terrain, Base de connaissances, Comptes IA)

Source : maquettes `Plans`, `Connaissances`, `ComptesIA`, captures `4-priorite-3` et
`5-offres-et-roles/PlansNonInclus`, OpenAPI, code des routes du backend (lecture seule).

- **Plans terrain** (`/plans-terrain`, nouvelle), Premium seulement :
  - hors Premium (ou refus `reserve_premium` du serveur) : « Non inclus dans votre
    offre », sans appel au serveur ;
  - rangée des plans (Proposé, Actif, Terminé, Abandonné), le plan actif ouvert d'abord ;
  - plan choisi : objectif, créé le, lancé le, actions faites « X sur N » ; « Lancer le
    plan » et « Abandonner » (avec confirmation) pour un plan proposé ;
  - actions dans l'ordre : rang, titre, En retard, état, description, canal, responsable,
    échéance, relances, avancement ; retours dépliables, du plus récent au plus ancien
    (« Vous » ou « Coordinateur de l'équipe ») ;
  - « Donner un retour » sur un plan actif : statut, avancement, commentaire (100 % vaut
    « Faite ») ; si l'action est bloquée, « Demander de l'aide » envoie la difficulté au
    coordinateur et ouvre la conversation créée par le serveur ;
  - lancer, abandonner et donner un retour demandent `agents:utiliser` ; sinon lecture ;
  - le badge du menu (plans à décider) se met à jour dès une décision : compteur partagé
    `CompteurPlans`.
- **Base de connaissances** (`/connaissances`, nouvelle), onglets au clavier (flèches) :
  - phrase de fiabilité du serveur ;
  - Résumé : version choisie, Validé ou Non validé, synthèse, fiche (« À confirmer »,
    « Non renseigné »), informations à confirmer ; texte simple pour une version sans
    structure ;
  - Éléments connus : domaine, source, date ; filtre par domaine quand il y en a plusieurs ;
    « Modifier » ou « Renseigner » (la valeur garde la forme de l'actuelle : liste, texte,
    nombre) ; `ecartee` et `remplacee` jamais affichés ;
  - Performances, en lecture ;
  - Propositions : preuve (extrait du message d'origine), « Accepter » ou « Refuser » ;
  - Ajoutées : « Ajouter » (titre 200 caractères, texte 50 000), « Valider », « Supprimer »
    avec le code reçu par e-mail ;
  - écriture réservée à `connaissances:modifier` ; sinon lecture seule ;
  - jamais affichés : `cle`, `modele`, `renvois`, `morceaux`, `document_id`.
- **Comptes IA** (`/comptes-ia`, nouvelle), réservée à `entreprise:modifier` :
  - sites proposés par le serveur (ChatGPT, Gemini) : Connecté, Connexion expirée, Non
    connecté ; « Connecter », « Reconnecter », « Oublier ce compte » (avec code) ;
  - connexion : l'écran du site arrive en image, relu chaque seconde ; clic, lettres,
    touches (Entrée, Tab, Retour arrière, Échap), coller et molette sont envoyés au site ;
    sur mobile, « Texte à saisir dans le site » ; « Terminer » enregistre le compte ;
  - rien n'est gardé dans le navigateur (ni l'écran, ni ce qui est tapé).
- Menu : les trois entrées existaient ; elles s'affichent maintenant (`PAGES_LIVREES`).
- Tests corrigés : la conversation propose désormais d'ouvrir Comptes IA ; le test de
  Contact attend la lecture de la pièce jointe au lieu d'un délai fixe (il échouait quand
  toute la suite tournait en parallèle).
- Choix et constats à valider :
  - le résumé : `sections` ne contient que les performances côté serveur ; l'écran affiche
    donc la synthèse et la fiche de `structure` (déjà utilisées par le questionnaire), ou
    `texte` pour une ancienne version, plutôt que les titres Activité, Clients, Marché de
    la maquette ;
  - « Valider » une connaissance ajoutée n'est pas dans la maquette, mais sans lui elle
    resterait « Proposée » et l'équipe ne s'en servirait jamais
    (`POST /connaissances/{id}/validation`) ;
  - pas de route pour abandonner une connexion de compte IA : « Annuler » ferme l'écran ;
    la session se ferme d'elle-même au bout de 15 minutes, ou à la connexion suivante ;
  - retour sur une action : le serveur ignore un avancement remis à 0 % (il garde
    l'ancienne valeur).
- Vérifié :
  - 194 tests verts, dont 21 sur les écrans du lot ;
  - build réussi (seul l'avertissement connu sur la taille du style de la conversation) ;
  - captures en 1440 et 390 px, clair et sombre : Premium, Standard, Lecteur, plan
    proposé, retours, retour et action bloquée, abandon, listes vides, erreurs, onglets de
    la base, versions du résumé, connexion à un site avec son écran, oubli d'un compte.

### 23 décembre 2026 : message quand le backend est arrêté

- Constat : backend arrêté (Docker Desktop éteint), la connexion affichait « Une erreur est
  survenue (500). ». Le proxy de `ng serve` répond 500 quand il ne joint pas le backend.
- `lireErreur` (`core/api/api.ts`) : une réponse 500 à 504 **sans** le bloc `erreur` du
  backend devient « Le serveur ne répond pas pour le moment. Réessayez dans un instant. »
  (code `serveur_injoignable`). Les erreurs envoyées par le backend gardent leur message.
- Vérifié : 197 tests verts (3 nouveaux), build réussi.

### 23 décembre 2026 : questionnaire d'accueil dans le cadre de l'application

- Demande : le questionnaire s'affiche dans le cadre de l'application, avec le menu, comme
  avant la refonte (et non plus en plein écran sans menu, comme le prévoyait la maquette).
- Route `questionnaire` déplacée sous le cadre (`ShellComponent`) ; la garde `accueilRequis`
  laisse toujours passer le questionnaire lui-même, et renvoie toujours les autres pages
  vers lui tant que l'accueil n'est pas validé.
- Page : plus de barre propre ; en-tête commun « Questionnaire d'accueil » avec sa phrase,
  comme les autres pages ; titres des étapes en `h2`. Le contenu et le branchement au
  backend ne changent pas.
- Vérifié : 198 tests verts (1 nouveau sur la garde), build réussi ; captures 1440 et 390 px,
  clair et sombre.

### 23 décembre 2026 : encadré « Ce que nous savons déjà » plus compact

- Demande : l'encadré à droite du questionnaire était trop haut (une ligne pour le nom et le
  bouton « Modifier », une autre pour la valeur), peu élégant.
- Nouveau design : en-tête avec icône et nombre d'informations ; lignes serrées dans un bloc
  bordé (libellé en petit au-dessus de la valeur, crayon « Modifier » à droite, nom lisible
  par les lecteurs d'écran) ; au-delà de cinq informations, « Voir N de plus » / « Réduire »
  (`aria-expanded`) ; sur grand écran, l'encadré reste visible au défilement.
- Types d'activité : affichés par leur libellé (« Service en ligne »), plus par leur code
  technique (`service_en_ligne`) ; les valeurs prennent une majuscule initiale (sauf e-mail et
  adresse web).
- Vérifié : 199 tests verts (1 nouveau), build réussi ; captures 1440 et 390 px, clair et sombre.

### 23 décembre 2026 : section Réseaux sociaux à la place de Comptes IA

- Demande : retirer la page Comptes IA et la remplacer par une section de connexion aux
  réseaux sociaux (Facebook, Instagram, TikTok), qui explique la démarche.
- Comptes IA retiré : page, route, entrée du menu, types `CompteIA`, `ComptesIA`,
  `SessionConnexion`, `Geste`, et 7 tests. Proposée par l'équipe dans la conversation, la page
  `comptes_ia` est désormais « absente ». Le serveur garde ses routes `/comptes-ia`.
- Nouvelle page `/reseaux` (« Réseaux sociaux », dans Paramètres, visible de tous, gestion
  réservée à `entreprise:modifier`). C'est aussi l'adresse de retour de Facebook et TikTok.
  L'ancien onglet `/publications/reseaux` y renvoie en gardant le résultat (`?facebook=…`) ;
  l'onglet a quitté Publications.
  - « Comment connecter un réseau » en 3 étapes, et le nombre de réseaux connectés.
  - Une carte par réseau, avec son logo et un liseré à ses couleurs : ce que l'équipe pourra
    faire, ce qu'il faut avoir avant de connecter, bouton « Connecter » ; une fois connecté,
    Page Facebook à choisir, profil TikTok, date, « Déconnecter » (avec confirmation).
  - Instagram : « Bientôt disponible », sans bouton. Le backend n'a aucune route de connexion
    Instagram (prévue au lot 2 d'après sa documentation) : rien n'est inventé.
  - « Vos accès sont protégés » : connexion sur le site du réseau (aucun mot de passe ici),
    accès chiffrés jamais affichés, publication seulement après validation, déconnexion à
    tout moment. Chaque phrase correspond à ce que fait le serveur.
- Vérifié : 194 tests verts (2 nouveaux), build réussi ; captures 1440 et 390 px, clair et
  sombre, comptes connectés et non connectés.

### 23 décembre 2026 : section « Mes ventes » dans le tableau de bord

- Demande : une interface d'analyse des ventes (à la place de Power BI) dans le tableau de bord.
- Section `app-ventes` (`features/dashboard/ventes/`) : chiffre d'affaires du mois et son
  évolution écrite (« +12 % par rapport au mois dernier ») ; cinq produits les plus vendus
  (barres horizontales, valeur au bout) ; meilleurs jours (colonnes du lundi au dimanche, le
  meilleur plus foncé et écrit en toutes lettres) ; effet des publications (ventes avant →
  après, écart écrit). Une série par graphique : une couleur, pas de légende ; états
  chargement, vide, erreur.
- Aucune route ne donne encore les ventes : le module BI (M04) du backend est « en attente »
  au cahier des charges (1.3). La section s'affiche donc « En préparation » : formes grises,
  aucun chiffre, et l'annonce de l'import du fichier de ventes (Excel ou CSV). Rien n'est
  inventé ; le type `ResumeVentes` est une proposition à valider avec le backend.
- Le jour où la route existe : la charger dans `DashboardPageComponent` (`ventesEtat`,
  `ventes`) ; la section n'a pas à changer si la forme est retenue.
- Au passage : test du calendrier qui échouait après 23 h (expiration « dans une heure »
  passée à demain) ; l'expiration reste désormais dans la journée.
- Vérifié : 198 tests verts (4 nouveaux), build réussi ; captures 1440 et 390 px, clair et
  sombre, en préparation et avec des ventes d'exemple (affichées le temps de la capture,
  jamais commitées).

## 7. Prochaines étapes

1. **Démarrer la plateforme et tester de bout en bout :**
   - connexion ;
   - envoi d'un message et réponse ;
   - fichier joint ;
   - dictée ;
   - dialogue vocal ;
   - déconnexion.
2. **Refonte terminée (lots 1 à 8) :** reste la console d'administration, en suspens.
   Revoir avec le développeur backend les constats du lot 8 (résumé, validation des
   connaissances ajoutées, abandon d'une connexion de compte IA, avancement à 0 %).

3. **Code de confirmation par e-mail** : géré depuis le lot 1 (`CodeConfirmation`), à
   brancher sur les actions sensibles au fil des lots.
4. **Questionnaire d'accueil :** imposé depuis le lot 2. Reste à le parcourir de bout en bout
   avec un vrai compte (modèle d'IA local, voix, contrôle des photos).
5. **Si `integration/api-backend` refait surface :** comparer avec ce travail, qui couvre
   la même couche `core/api/`.
