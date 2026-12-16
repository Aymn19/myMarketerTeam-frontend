# Rapport du 16 décembre 2026 : afficher l'étape en cours sous « L'équipe IA réfléchit… »

Pour : Aymen (frontend officiel).
Branche : `feature/conversation-ui`.
Le backend ne touche pas au code de ce dépôt. Ce rapport décrit ce qu'il faut ajouter.

## 1. Pourquoi

Pendant qu'un agent travaille, la page n'affiche que « L'équipe IA réfléchit… ». Une
réponse peut prendre de 30 secondes à plusieurs minutes (étude de marché de Tom,
veille, PDF). Sans autre signe, l'utilisateur croit le système bloqué.

**Demande de l'utilisateur** : afficher, sous l'indicateur de réflexion, l'étape à laquelle
se trouve le travail.

## 2. Ce que la plateforme fournit (nouveau, en service depuis le 16/12)

Dans `GET /v1/conversations/{id}/messages`, chaque message de l'utilisateur **en cours de
traitement** porte maintenant `traitement.progression` :

```json
"traitement": {
  "etape": "agent",
  "agent": "etude",
  "tache_id": "…",
  "progression": {
    "message": "Tom : 3 travaux sur 6 terminés ; en cours : concurrence, cibles et personas, segmentation",
    "pourcentage": 55,
    "etat": "en_cours"
  }
}
```

| Champ | Contenu |
|---|---|
| `message` | Phrase **déjà rédigée**, avec le prénom de l'agent. À afficher telle quelle, comme du texte (jamais comme du HTML). |
| `pourcentage` | De 0 à 100, s'il est connu. Facultatif. |
| `etat` | `en_attente` (la tâche attend un agent libre) ou `en_cours`. Facultatif. |

Exemples de messages, dans l'ordre :

- « Message reçu »
- « Léo choisit le spécialiste le plus adapté »
- « Emma : en attente d'un agent disponible »
- « Emma : prépare sa réponse »
- « Sam : cherche sur le web »
- « Emma : rédige la réponse »
- « Sam (pour Emma) : prépare sa contribution »

Pendant une étude de marché :

- « Tom : cadrage de l'étude : question, périmètre et hypothèses »
- « Tom : Sam fait la veille sur le web pour l'étude »
- « Tom : 2 travaux sur 6 terminés ; en cours : … »
- « Tom : synthèse : bilan des hypothèses, SWOT et conclusions »
- « Tom : rédaction du rapport de l'étude »

Le champ disparaît quand la réponse est arrivée.

## 3. Ce qu'il faut faire

Fichiers : `conversation-page.html` (ligne 76, `thinking-text`) et `conversation-page.ts`
(ligne 108).

1. Ajouter `progression?: { message: string; pourcentage?: number; etat?: string }` au type
   `traitement` de `MessageDiscussion` (`core/api/modeles.ts`).
2. Sous « L'équipe IA réfléchit… », afficher `traitement.progression.message` du dernier
   message de l'utilisateur en cours. Si `pourcentage` est présent, ajouter une barre fine
   ou « (55 %) ».
3. Continuer de relire les messages tant qu'un message est en cours. L'intervalle actuel
   convient : la plateforme met l'étape à jour à chaque changement. Corriger aussi
   `ETAPES_EN_COURS` (voir C2 du rapport « corrections à faire » du même jour).
4. Facultatif : afficher le temps écoulé depuis l'envoi (`cree_le` du message), par exemple
   « depuis 1 min 20 s ». Il rassure pendant les appels longs, où l'étape ne change pas
   pendant 30 à 40 secondes.

Plus besoin d'appeler `/v1/taches/{id}` ni la route SSE pour ce texte : il est dans la liste
des messages.

## 4. Proposition d'affichage

```
●●●  L'équipe IA réfléchit…
     Tom : 3 travaux sur 6 terminés ; en cours : concurrence, personas
     ▓▓▓▓▓▓▓▓▓▓░░░░░░░░  55 % · depuis 2 min 10 s
```

## 5. Comment tester

Envoyer un message à Emma (« Rédige une publication pour la rentrée »). Pendant
l'attente, `traitement.progression.message` passe de « Léo choisit… » à « Emma : prépare
sa réponse », puis « Emma : rédige la réponse ». L'ancienne interface (https://localhost)
affiche déjà ces étapes, pour comparer.
