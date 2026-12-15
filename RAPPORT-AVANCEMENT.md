# Rapport d'avancement : interface Conversation et navigation

Branche : `feature/conversation-ui`, partie de `master` (`3f69b58`).
Ce document est mis à jour à chaque avancement : la dernière étape est en tête du journal (section 5).

## 1. En résumé

La page Conversation a été refaite sur le modèle de Claude : historique des conversations
dans la sidebar, écran d'accueil, zone de saisie avec pièces jointes, dictée et dialogue
vocal, indicateur de réflexion animé. Une page Dashboard a été ajoutée.

**Tout fonctionne encore sur des données locales.** Plusieurs choix de cette maquette
contredisent les règles du backend (section 4) : ils doivent être remplacés par les appels
à l'API avant toute mise en service.

## 2. État de chaque élément

| Élément | État | Remarque |
|---|---|---|
| Sidebar : Dashboard, Nouvelle conversation, Récents, Paramètres en bas | ✅ Fait | Paramètres replié par défaut, s'ouvre sur ses pages |
| Historique groupé par période, renommer, supprimer | ✅ Fait (local) | À brancher sur `GET/POST /conversations` |
| Écran d'accueil et fil de discussion | ✅ Fait (local) | Réponse de l'IA simulée en 1,2 s |
| Indicateur « L'équipe IA réfléchit… » (losange animé) | ✅ Fait | À relier à l'attente réelle d'une réponse |
| Pièces jointes | ⚠️ Interface seule | Rien n'est envoyé : seul le nom du fichier est gardé |
| Dictée (micro) | ⚠️ À remplacer | Utilise la reconnaissance vocale du navigateur (voir 4a) |
| Dialogue vocal (activer / désactiver) | ⚠️ À remplacer | Idem, plus la synthèse vocale du navigateur |
| Dashboard | 🟡 Page vide | Prévu : tableau de bord d'accueil (`GET /entreprise/offre`, `GET /questionnaire`) |

## 3. Fichiers concernés

| Fichier | Rôle |
|---|---|
| `src/app/core/services/conversation.service.ts` | Nouveau. Conversations, messages, groupes par période, état « réponse en cours » et dialogue vocal |
| `src/app/features/conversation/conversation-page/` | Page refaite : accueil, fil, saisie, fichiers, voix |
| `src/app/features/dashboard/dashboard-page/` | Nouvelle page |
| `src/app/layout/shell/shell.component.*` | Sidebar réorganisée, historique, menu ⋯ |
| `src/app/app.routes.ts` | Routes `conversation`, `conversation/:id`, `dashboard` |
| `src/app/app.config.ts` | `withComponentInputBinding()` pour lire `:id` en `input()` |
| `src/styles.scss` | Styles de la sidebar. Les anciens styles de la page Conversation ont été déplacés dans le composant |
| `angular.json` | Seuil d'avertissement des styles par composant porté de 4 à 6 Ko (erreur toujours à 8 Ko) |

## 4. Écarts avec le backend (rapport d'intégration du 15 décembre 2026)

### a) La voix ne doit pas quitter la plateforme

La reconnaissance vocale de Chrome et Edge envoie l'audio à Google ou à Microsoft. Le
backend l'interdit : « l'audio part à la plateforme, jamais ailleurs ». À remplacer par :

- **Dictée :** enregistrement `MediaRecorder` → `POST /conversations/{id}/vocal?langue=` →
  suivi `GET /taches/{id}` → texte dans `GET /conversations/{id}/brouillons/{brouillon_id}`.
- **Lecture à voix haute :** `POST /conversations/{id}/messages/{id}/lecture`, puis
  suppression de l'audio par `DELETE` après écoute.
- **Bouton dialogue vocal :** préférence `lecture_auto` dans `GET/PUT /moi/preferences`
  (avec `langue_voix` et `vitesse_voix`).

### b) L'historique ne doit pas rester dans le navigateur

Les conversations sont aujourd'hui dans le `localStorage`. À remplacer par
`GET/POST /conversations` et `GET/POST /conversations/{id}/messages`. Le modèle change :
`id` est une chaîne (pas un nombre), `titre` / `cree_le` / `modifie_le` remplacent
`title` / `updatedAt`, et c'est le serveur qui donne son titre à la conversation.

### c) Les pièces jointes doivent être envoyées

Un envoi par fichier, avec progression : `POST /conversations/{id}/fichiers?nom=`.
Limite 200 Mo (et non 10), fichier vide refusé. Le message transmet ensuite les
identifiants des fichiers déposés.

### d) La réponse est asynchrone

Tant qu'une réponse est attendue, l'ancienne interface relit les messages toutes les
2 secondes. Le losange de réflexion doit suivre cet état.

### e) Conflits attendus à la fusion avec `integration/api-backend`

- `shell.component.html` : fausses données (« Atelier Nova », « Camille Laurent ») encore
  présentes ici, supprimées là-bas ; lien « Discussion et publications » à placer.
- `conversation-page.ts` lit `auth.current()?.name` : le `AuthService` réécrit expose
  `displayName`. **La page ne compilera plus après fusion sans correction.**
- `app.config.ts`, `angular.json`, `app.routes.ts`, `styles.scss` : conflits simples.

## 5. Journal

### 15 décembre 2026 : création de la branche

- Branche `feature/conversation-ui` créée, travail de la journée commité.
- Vérifications : `npx ng build` OK, sans avertissement. Pas encore testé dans un
  navigateur, ni avec un vrai micro.
- La branche `integration/api-backend` (commit `a99e66d`) citée par le rapport
  d'intégration n'est ni dans ce dépôt ni sur GitHub : elle doit être poussée depuis la
  machine où elle a été faite.

## 6. Prochaines étapes

1. Récupérer `integration/api-backend` et fusionner cette branche dedans.
2. Brancher la liste des conversations et les messages sur l'API ; supprimer le
   `localStorage`.
3. Relier l'indicateur de réflexion à l'attente réelle d'une réponse.
4. Envoyer réellement les pièces jointes.
5. Remplacer la voix du navigateur par la chaîne du serveur (sections 4a).
6. Construire le Dashboard à partir de l'offre et du questionnaire.
