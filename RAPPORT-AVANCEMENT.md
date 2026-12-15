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
