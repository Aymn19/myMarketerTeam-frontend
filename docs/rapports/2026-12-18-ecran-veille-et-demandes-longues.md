# Écran Veille et demandes longues (18/12/2026)

À la demande explicite du responsable du projet, deux changements ont été faits directement dans ce dépôt, sur `feature/conversation-ui`. Ce rapport dit ce qui a changé, pour que tu puisses le reprendre, le restyler ou le réécrire à ta façon.

## 1. Écran Veille (`/veille`)

Nouvelle entrée **Veille** dans le menu Paramètres, en tête de liste (`layout/shell`, tableau `settings`), à la demande du responsable du projet. La page est dans `features/veille/veille-page/` et utilise seulement les jetons et classes de `styles.scss` (`card`, `tabs`, `lvl`, `modal`, `info`, `warn`, `role-badge`, `btn-*`).

Deux onglets :

- **Planning et sujets suivis**
  - Fréquence : chaque semaine, chaque jour ou chaque mois.
  - Semainier : sept jours, le jour de passage est en dégradé de marque.
  - Interrupteur « Veille automatique » et date du prochain passage.
  - Liste des sujets suivis : agent, sujet, type, pays, acteurs, période couverte, avec les boutons « Mettre en pause » et « Retirer ».
  - Modale « Suivre un sujet ».
- **Bulletins** : un bulletin par passage de Sam et par agent, avec le résumé, les faits et leur source, la mention « à confirmer » et l'état « lu par l'agent ».

Avec l'offre Gratuite, les commandes sont désactivées et un encadré explique que la veille automatique fait partie des offres Standard et Premium.

API utilisée (backend `fa6590b` et suivants) :

| Méthode | Chemin | Usage |
| --- | --- | --- |
| GET / PUT | `/v1/veille/planning` | `{frequence, jour (1 = lundi … 7), actif}` ; réponse avec `prochaine` |
| GET / POST | `/v1/veille/abonnements` | `{agent, intitule, type_sujet, entites[], pays}` |
| PATCH / DELETE | `/v1/veille/abonnements/{id}` | changement partiel (`actif`…) ; retrait |
| GET | `/v1/veille/bulletins?destinataire=&limite=` | bulletins, du plus récent au plus ancien |

Tests : `veille-page.component.spec.ts` (3 tests).

## 2. Demandes longues (page Conversation)

Au-delà de 3 minutes d'attente, l'indicateur « l'équipe réfléchit » affiche un encadré sous la barre d'avancement :

> Ce travail peut prendre encore plusieurs minutes. Vous recevrez un e-mail dès qu'il sera terminé : vous pouvez quitter la page.

- Le texte vient du serveur (`traitement.progression.avis`, nouveau champ facultatif dans `modeles.ts`).
- Sinon, la page le calcule à partir de `cree_le`.
- À la fin du travail, le backend envoie l'e-mail.

Fichiers modifiés : `conversation-page.ts`, `.html`, `.scss` et le test `step()` du `.spec.ts`. La règle de style a été compactée : le fichier `.scss` dépassait le budget de 12 ko de 34 octets.

## Vérifications

- `ng build` passe.
- `ng test` : 49 tests sur 49.
