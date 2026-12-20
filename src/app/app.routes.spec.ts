import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Api } from './core/api/api';
import { Session } from './core/api/session';
import { routes } from './app.routes';

describe('routes', () => {
  beforeEach(() => {
    const profil = signal(null);
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        { provide: Api, useValue: { get: async () => ({ version: 'x' }), post: async () => ({}) } },
        { provide: Session, useValue: { connecte: () => false, profil, peut: () => false } },
      ],
    });
  });

  it('« / » sans session mène à la connexion, pas à un cadre vide', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/');
    expect(TestBed.inject(Router).url).toBe('/connexion');
    expect(harness.routeNativeElement?.querySelector('app-login')).toBeTruthy();
  });

  it('une adresse inconnue mène aussi à la connexion', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/nimporte-quoi');
    expect(TestBed.inject(Router).url).toBe('/connexion');
  });

  it('un lien d’e-mail s’ouvre sans session', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/reinitialiser-mot-de-passe?jeton=abc');
    expect(harness.routeNativeElement?.querySelector('app-reset')).toBeTruthy();
  });
});
