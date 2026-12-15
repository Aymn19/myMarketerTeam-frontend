import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';

/** Fournisseurs communs à tous les tests : routeur vide et HTTP simulé (aucun appel réel). */
export default [provideRouter([]), provideHttpClient(), provideHttpClientTesting()];
