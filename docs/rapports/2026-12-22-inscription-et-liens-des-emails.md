# Inscription refusée (« Données invalides ») et pages des liens d'e-mail (22/12/2026)

Personne ne peut aujourd'hui créer un compte depuis le frontend officiel, même avec ta version du 20/12 (`28824a0`). Le backend n'a pas à changer.

## 1. Le formulaire d'inscription envoie un mot de passe

`features/auth/register/register.component.ts` envoie `mot_de_passe` à `POST /v1/inscription`. Le backend refuse tout champ non prévu :

```json
{"erreur":{"code":"donnees_invalides","message":"Données invalides",
 "champs":[{"champ":"mot_de_passe","message":"Extra inputs are not permitted"}]}}
```

C'est voulu. Le mot de passe ne se choisit qu'après le clic sur le lien reçu par e-mail. Sinon, quelqu'un pourrait inscrire l'adresse d'une autre personne avec un mot de passe à lui, et récupérer le compte une fois que la vraie propriétaire de l'adresse l'a confirmé.

À faire :

- Retirer les champs « Mot de passe » et « Confirmer le mot de passe » du formulaire, et `mot_de_passe` du corps de la requête.
- Après la réponse `202`, afficher le message renvoyé par le serveur : un lien a été envoyé par e-mail.
- En cas d'erreur `donnees_invalides`, afficher le message de chaque champ de `erreur.champs`, sous le champ concerné. Aujourd'hui, seul « Données invalides » apparaît, sans dire ce qui ne va pas.

Corps attendu par `POST /v1/inscription` :

```json
{"prenom", "nom", "email", "telephone", "nom_organisation",
 "pays": "TN", "offre": "free|standard|premium",
 "accord_accepte": true, "accord_version": "2026-11-24"}
```

## 2. Pages des liens d'e-mail : faites

Tu les as ajoutées dans `182775a` (`confirmer-email`, `confirmer-nouvel-email`, `reinitialiser-mot-de-passe`, `activer-compte`). Il ne reste que le point 1 : tant que le formulaire envoie `mot_de_passe`, le serveur refuse l'inscription et aucun e-mail de confirmation ne part.

## Pour vérifier

1. S'inscrire avec une vraie adresse et attendre la réponse 202.
2. Ouvrir le lien reçu (en local : Mailpit, http://127.0.0.1:8025), puis choisir le mot de passe.
3. Se connecter.
4. Remplir l'étape 2 (`/v1/inscription/entreprise`).

En attendant, un compte peut être créé par l'ancien frontend de test (https://localhost).
