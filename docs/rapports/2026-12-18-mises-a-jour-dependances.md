# Rapport du 18 décembre 2026 : mises à jour des dépendances

Pour : Aymen (frontend officiel).
Branche relue : `feature/conversation-ui`, dernier commit de code `f4c1c56`.
Le backend ne touche pas au code de ce dépôt. Ce rapport décrit ce qu'il faut faire.

## 1. En bref

| Point | Gravité | Action |
|---|---|---|
| M1. `package-lock.json` désynchronisé : `npm ci` échoue | Bloquant pour une installation propre (CI, Docker) | `npm install`, puis commit du lock |
| M2. 16 failles dans les outils de développement (15 modérées, 1 élevée) | Moyenne : outils de build seulement | Passer à Angular 22 (M3) |
| M3. Angular 21.2 → 22.3.4, TypeScript 5.9 → 6.0 | Recommandée | `ng update`, procédure testée ci-dessous |

Le code livré au navigateur n'a **aucune faille** : `npm audit --omit=dev` donne 0.

## 2. M1 : lock désynchronisé

```
npm error `npm ci` can only install packages when your package.json and package-lock.json
          are in sync.
npm error Missing: @emnapi/core@1.11.3 from lock file
npm error Missing: @emnapi/runtime@1.11.3 from lock file
```

Correction : lancer `npm install` une fois, puis commiter `package-lock.json`. `npm ci`
doit ensuite passer.

## 3. M2 : failles des outils de développement

Les paquets en cause sont tirés par `@angular/cli` et `@angular/build` 21 :

- `css-what` et `css-select`, via `beasties` (modérées) ;
- `minimatch` et `glob` (modérées) ;
- `semver` (modérée) ;
- `tar` (**élevée**).

`npm audit fix` ne corrige rien en version 21. `npm audit fix --force` changerait des
versions majeures au hasard : à éviter. La vraie correction est le passage à Angular 22
(M3). Après ce passage, `npm audit fix` donne **0 faille**.

## 4. M3 : passage à Angular 22, procédure testée

Nous avons testé la procédure sur une copie de votre branche (`f4c1c56`). Votre dépôt n'a
pas été modifié.

```bash
npm install                                  # règle M1
npx ng update @angular/core@22 @angular/cli@22
npm audit fix
npx ng build
npx ng test --watch=false
```

Résultat sur la copie :

- build de production : OK ;
- tests : **25 fichiers, 33 tests passés** ;
- `npm audit` : **0 faille**.

### Ce que les migrations automatiques modifient

Elles gardent le comportement de la version 21 ; il n'y a rien à réécrire à la main.

1. **Détection des changements** : 24 composants reçoivent
   `changeDetection: ChangeDetectionStrategy.Eager`. Ils gardent ainsi le comportement
   d'avant la v22. Plus tard, vous pourrez passer les composants à signaux en `OnPush`,
   un par un.
2. **HTTP** : `provideHttpClient(withXhr(), …)` dans `app.config.ts` et
   `test-providers.ts`. Le client garde XMLHttpRequest au lieu de `fetch`. Les
   intercepteurs `intercepteurTunnel` et `intercepteurJeton` ne changent pas.
3. **`tsconfig.app.json`** : deux diagnostics étendus mis sur `suppress`
   (`nullishCoalescingNotNullable`, `optionalChainNotNullable`).
4. **`package.json`** : Angular `^22.3.4`, CLI et build `^22.3.2`, TypeScript `~6.0.3`.
5. **Mise en forme** : `ng update` repasse Prettier sur les fichiers qu'il touche. Le
   diff paraît donc gros (28 fichiers), mais il s'agit surtout de virgules finales et de
   retours à la ligne.

Conseil : faites ce passage dans une branche à part, puis vérifiez à la main la page de
conversation, la scène 3D (`strategy-scene`) et la connexion avant de fusionner.

## 5. Autres dépendances

`rxjs` 7.8.2, `three` 0.187.0, `@fontsource/inter` 5.3.2 et `@fontsource/montserrat`
5.3.1 sont à jour. `jsdom` 28 et `vitest` 4 fonctionnent avec Angular 22. Leur montée de
version (jsdom 31, vitest 5) est facultative.

Pour information, le frontend de test du backend est déjà en Angular 22.3.4 avec
0 faille.
