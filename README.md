# Mymarketerteam

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 21.2.33.

## Tout démarrer (plateforme + frontend)

```bash
npm run dev
```

Démarre Docker Desktop s'il ne tourne pas, puis la plateforme (`../myMarketerTeam-backend`, ou le
dossier de la variable `MMT_BACKEND`), puis `ng serve` sur http://localhost:4200. Options de
`ng serve` après `--`, par exemple `npm run dev -- --port 4300`. Ctrl+C n'arrête que
`ng serve` ; la plateforme s'arrête avec `docker compose stop` dans son dossier.

## Development server

To start a local development server, run:

```bash
ng serve
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Vitest](https://vitest.dev/) test runner, use the following command:

```bash
ng test
```

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
