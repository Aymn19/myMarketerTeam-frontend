# Rapport du 16 décembre 2026 : dictée et dialogue interactif

Pour : Aymen (frontend officiel).
Branche relue : `feature/conversation-ui`.
Le backend ne touche pas au code de ce dépôt. Ce rapport décrit ce qu'il faut ajuster.

## 1. Ce que demande l'utilisateur

Deux modes de voix, distincts :

1. **Dictée** : la personne parle, le texte transcrit arrive dans la zone de saisie. Elle le
   **relit et le corrige**, puis l'envoie elle-même.
2. **Dialogue interactif** (remplace l'ancien « message vocal envoyé aussitôt ») :
   - le système **détecte la fin de la parole** (silence après la voix) ;
   - il envoie aussitôt la transcription ;
   - la réponse est **lue automatiquement** ;
   - l'écoute reprend après la lecture, jusqu'à ce que la personne arrête le dialogue.

## 2. Ce qui existe déjà dans votre branche

Votre page a déjà les deux modes : `record('dictee')` et `record('dialogue')`, avec les
mains libres et l'arrêt sur silence. C'est conforme à la demande. Il reste trois points.

## 3. Points à ajuster

### D1 : ne plus modifier la préférence pour lire les réponses

Aujourd'hui, `voiceMode` est `preferences().lecture_auto` : activer le dialogue enregistre
la lecture automatique dans les préférences de la personne. Cette préférence reste
ensuite active en dehors du dialogue.

La plateforme accepte maintenant un champ dans `POST /v1/conversations/{id}/messages` :

```json
{ "texte": "…", "brouillon_id": "…", "dialogue_vocal": "fr" }
```

- **`dialogue_vocal`** : `fr`, `ar`, `en` ou `es`. La réponse à ce message est lue à voix
  haute dans cette langue, **même si `lecture_auto` est désactivée**. Une autre valeur est
  refusée (422).
- **Repérer la réponse** : la réponse de l'agent porte `repond_a` égal à l'`id` du message
  envoyé. C'est cette réponse qu'il faut lire, puis réécouter.

À faire : en dialogue, envoyer `dialogue_vocal` et ne plus modifier `lecture_auto`. La case
« Lecture automatique » reste un réglage séparé.

### D2 : réponse sans voix

Si la réponse arrive sans `contenu.lecture` (synthèse vocale en panne, message du système,
échec), le dialogue ne doit pas attendre sans fin. L'ancienne interface reprend l'écoute
30 s après la fin du traitement.

### D3 : affichage de l'état du dialogue

Afficher sous les boutons l'état en cours :

1. « À l'écoute : parlez quand vous voulez » ;
2. « Vous parlez… l'envoi se fera quand vous aurez fini » ;
3. « Transcription… » ;
4. « L'équipe prépare sa réponse ; elle vous sera lue » ;
5. « Lecture de la réponse ; l'écoute reprendra ensuite ».

Pendant l'attente, afficher aussi l'étape en cours (`traitement.progression.message`,
rapport « étape en cours » du même jour).

## 4. Réglages retenus dans l'ancienne interface (pour comparer)

| Réglage | Valeur |
|---|---|
| Mesure du bruit de fond | 0,5 s au début de chaque écoute |
| Seuil de voix | 3 fois le bruit de fond, au moins 0,015 (niveau RMS) |
| Voix retenue | Au moins 0,3 s, pour ne pas confondre un bruit bref avec une parole |
| Fin de parole | 1,5 s de silence après la voix |
| Sans parole | Pause du dialogue après 45 s |
| Durée maximale | 120 s par prise |
| Micro | `echoCancellation`, `noiseSuppression` et `autoGainControl` activés ; écoute coupée pendant la lecture |

## 5. Comment tester

1. Ouvrir une conversation et lancer le dialogue.
2. Parler, puis se taire. Le message part seul, la réponse est lue, puis l'écoute reprend.
3. Vérifier dans les préférences que `lecture_auto` n'a pas changé.
4. En dictée, vérifier que rien n'est envoyé avant le clic sur « Envoyer ».
