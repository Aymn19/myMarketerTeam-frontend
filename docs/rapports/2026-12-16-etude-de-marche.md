# Rapport du 16 décembre 2026 : afficher l'étude de marché de Tom

Pour : Aymen (frontend officiel).
Branche : `feature/conversation-ui`.
Le backend ne touche pas au code de ce dépôt. Ce rapport décrit ce qu'il faut ajouter.
Il complète le rapport « corrections à faire et écrans manquants » du même jour (C2 et C3).

## 1. Ce qui change côté plateforme

Tom (agent `etude`, IA-04) dirige maintenant une équipe de 8 sous-agents. Quand
l'utilisateur lui demande explicitement une étude (« fais une étude de marché pour… »),
la plateforme déroule l'étude complète :

1. **SA1** cadre l'étude : question, périmètre, hypothèses H1, H2…, sujets de veille ;
2. **Sam** (veille) cherche sur le web ;
3. **SA2 à SA7** travaillent en parallèle : environnement (PESTEL), taille du marché
   (TAM, SAM, SOM), concurrence, cibles et personas, segmentation, enquête ;
4. **SA8** fait la synthèse et propose un niveau de confiance.

Conditions : offre standard ou premium, résumé d'accueil validé, entreprise en Tunisie ou au
Congo-Brazzaville. Sinon, Tom répond seul, comme avant.

Une étude prend plusieurs minutes (une dizaine d'appels au modèle). La réponse arrive dans
la conversation comme les autres, par l'agent `etude`.

## 2. Ce qu'il faut afficher

### E1 : l'attente pendant l'étude

Pendant l'étude, la plateforme publie l'étape en cours, par exemple « Tom : cadrage de
l'étude », « Tom : Sam fait la veille sur le web pour l'étude », « Tom : 3 travaux sur 6
terminés ; en cours : … », « Tom : synthèse… ».

À faire : ne pas arrêter l'attente avant la réponse (voir C2), et afficher l'étape en cours.
Elle est fournie dans la liste des messages, dans `traitement.progression.message` (voir le
rapport « afficher l'étape en cours » du même jour).

### E2 : la réponse de Tom

`contenu.texte` est un texte en Markdown, prêt à afficher, qui contient :

- le résumé ;
- le bilan des hypothèses ;
- les conclusions ;
- la taille du marché ;
- l'état de chaque travail ;
- les limites et les questions pour le client ;
- le niveau de confiance.

`contenu.sources_web` (`[{numero, titre, url}]`) liste les sources lues par Sam, au même
format que pour la veille (voir C3).

### E3 : le détail de l'étude (nouveau champ `contenu.etude_marche`)

L'état complet de l'étude est joint au message. Nous proposons un bloc repliable
« Détail de l'étude » sous la réponse, avec un onglet par sous-agent.

| Champ | Contenu | Affichage proposé |
|---|---|---|
| `niveau` | `pret`, `a_diffuser_avec_reserves` ou `a_revoir` (ou `null` si l'étude s'est arrêtée) | Badge : « Prête », « À diffuser avec réserves », « À revoir » |
| `arret` | Raison d'un arrêt avant la synthèse, par exemple des questions bloquantes au client | Bandeau d'information en tête |
| `marche`, `monnaie`, `offre` | `tunisie` / `TND`, ou `congo_brazzaville` / `XAF` ; `standard` ou `premium` | En-tête du bloc |
| `sorties` | Un objet par sous-agent (`SA1` à `SA8`) : `{statut, resultat, lacunes, questions_client, message_pour_tom}` | Un onglet par sous-agent. Le statut vaut `termine`, `termine_avec_lacunes`, `bloque` ou `hors_perimetre` (pastille). Lacunes en liste. |
| `sorties.SA3.resultat.calcul.resultats` | TAM, SAM et SOM des 3 scénarios (`pessimiste`, `realiste`, `optimiste`), calculés par la plateforme | Tableau de 3 lignes sur 3 colonnes, montants dans la monnaie du marché |
| `sorties.SA4.resultat.carte_positionnement` | Deux axes notés de 1 à 5 et la position de chaque acteur (`C1`, `C2`… ou `entreprise`) | Nuage de points (facultatif ; sinon un tableau) |
| `sorties.SA5.resultat.personas` | De 2 à 4 personas | Cartes |
| `sorties.SA7.resultat` | Guide d'entretien (5 sections), questionnaire, bloc de prix Van Westendorp | Liste de questions, à copier |
| `sorties.SA8.resultat.swot` | Forces, faiblesses, opportunités, menaces | Grille de 2 sur 2 |
| `questions_client` | Questions de l'équipe pour le client (`question`, `raison`, `bloquante`) | Liste ; mettre en avant celles qui sont bloquantes |
| `difficultes` | Sous-agents dont la réponse a été refusée 3 fois | Avertissement |
| `echanges` | Journal : sous-agent, tentative, statut (`accepte`, `refuse`, `sans_reponse`, `bloque_sans_appel`), corrections, heure | Liste chronologique, repliée par défaut |
| `veille` | Fiches de Sam : `id` (`V1`…), `titre`, `url`, `date_source`, `date_collecte`, `faits` | Comme `sources_web`, avec les faits |

SA6 (segmentation) reste `bloque` tant que le module BI n'est pas livré. C'est un état
normal : à afficher comme une limite, pas comme une erreur.

Les noms des sous-agents à afficher :

| Code | Libellé |
|---|---|
| SA1 | Cadrage |
| SA2 | Environnement (PESTEL) |
| SA3 | Taille du marché |
| SA4 | Concurrence |
| SA5 | Cibles et personas |
| SA6 | Segmentation des clients |
| SA7 | Guide d'entretien et questionnaire |
| SA8 | Synthèse |

## 3. Règles

- Tous les textes de `etude_marche` sont des **données** : à afficher comme du texte, jamais
  comme du HTML.
- Les liens : `http(s)` seulement, avec `target="_blank"` et
  `rel="noopener noreferrer nofollow"`.
- Le champ `etude_marche` peut manquer : c'est le cas des réponses ordinaires de Tom.

## 4. Comment tester

Avec une entreprise en offre standard ou premium, dont le résumé d'accueil est validé et le
pays est TN ou CG, écrire à Tom : « Fais une étude de marché pour lancer la livraison de
gâteaux à domicile ». Chaque étude coûte environ 1 $ en appels au modèle. Pour la mise en
page, préférez un message enregistré (copie du JSON de `contenu`).
