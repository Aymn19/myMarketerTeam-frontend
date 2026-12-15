import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';

import { routes } from './app.routes';
import { Session, intercepteurJeton, intercepteurTunnel } from './core/api/session';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideHttpClient(withInterceptors([intercepteurTunnel, intercepteurJeton])),
    // Paramètres de route (:id) passés aux composants comme input().
    provideRouter(routes, withComponentInputBinding()),
    // Reprend la session (cookie de rafraîchissement) avant la première page.
    provideAppInitializer(() => inject(Session).reprendre()),
  ]
};
