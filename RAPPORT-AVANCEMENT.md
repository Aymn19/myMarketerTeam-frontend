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
| Identité, Collaborateurs, Consommation, Restauration, Contact | ⚠️ Encore la maquette | Voir section 7 |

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

## 7. Prochaines étapes

1. **Démarrer la plateforme et tester de bout en bout :**
   - connexion ;
   - envoi d'un message et réponse ;
   - fichier joint ;
   - dictée ;
   - dialogue vocal ;
   - déconnexion.
2. **Brancher les écrans encore en maquette.** Ils affichent toujours des données fictives
   (services `brand`, `members`…) :

   | Écran | API |
   |---|---|
   | Identité de marque | `/entreprise/fiche/*`, logo, charte |
   | Collaborateurs | `/entreprise/collaborateurs` ; 4 titres fixes, désactivation seulement |
   | Consommation | `/entreprise/offre`, `/images/limites` |
   | Restauration | `/sauvegardes` |
   | Contact | `POST /contact` |

3. **Code de confirmation par e-mail** (`403 code_requis`, en-tête `X-Code-Confirmation`) :
   pas encore géré. Il le faudra pour les actions sensibles de ces écrans.
4. **Questionnaire d'accueil :** tant qu'il n'est pas validé, les agents ne travaillent pas.
   L'ancienne interface y mène d'office ; ici, il faudra au moins un lien vers elle.
5. **Si `integration/api-backend` refait surface :** comparer avec ce travail, qui couvre
   la même couche `core/api/`.
