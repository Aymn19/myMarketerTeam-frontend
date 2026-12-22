import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { Session } from '../../../core/api/session';
import { profil } from '../../../testing/profil';
import { OFFRE_FREE, OFFRE_PREMIUM } from '../../../testing/publication';
import { ReseauxComponent } from './reseaux.component';

const FACEBOOK = { reseau: 'facebook', application_configuree: true, connecte: true, statut: 'connecte', nom_affiche: 'Atelier',
  connecte_le: '2026-12-04T10:00:00Z', page_id: 'a', pages: [{ id: 'a', nom: 'Atelier', peut_publier: true }, { id: 'b', nom: 'Autre', peut_publier: true }] };
const TIKTOK = { reseau: 'tiktok', application_configuree: false, connecte: false, statut: null, nom_affiche: null, connecte_le: null };

describe('Réseaux connectés', () => {
  let serveur: HttpTestingController;

  function configurer(query: Record<string, string> = {}) {
    TestBed.configureTestingModule({
      imports: [ReseauxComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(query) } } }],
    });
    serveur = TestBed.inject(HttpTestingController);
  }

  async function ouvrir(o: { offre?: object; permissions?: string[]; tiktok?: object } = {}) {
    TestBed.inject(Session).profil.set(profil(o.permissions ? { permissions: o.permissions } : {}));
    const fixture = TestBed.createComponent(ReseauxComponent);
    serveur.expectOne('/v1/entreprise/offre').flush(o.offre ?? OFFRE_PREMIUM);
    serveur.expectOne('/v1/connecteurs/facebook').flush(FACEBOOK);
    serveur.expectOne('/v1/connecteurs/tiktok').flush(o.tiktok ?? TIKTOK);
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('retour de Facebook : message, puis l’adresse est nettoyée', async () => {
    configurer({ facebook: 'connecte' });
    const navigation = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const page: HTMLElement = (await ouvrir()).nativeElement;
    expect(page.textContent).toContain('La Page Facebook est connectée.');
    expect(navigation).toHaveBeenCalled();
  });

  it('retour en échec : motif lisible', async () => {
    configurer({ tiktok: 'refuse' });
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const page: HTMLElement = (await ouvrir()).nativeElement;
    expect(page.textContent).toContain('Le compte n’a pas été connecté. La connexion a été annulée sur TikTok');
  });

  it('choisit la Page Facebook ; TikTok non configuré', async () => {
    configurer();
    const fixture = await ouvrir();
    const page: HTMLElement = fixture.nativeElement;
    expect(page.textContent).toContain('Ce réseau n\'est pas encore configuré sur la plateforme.');
    fixture.componentInstance.choisirPage('b');
    const req = serveur.expectOne('/v1/connecteurs/facebook/page');
    expect(req.request.body).toEqual({ page_id: 'b' });
  });

  it('sans entreprise:modifier : état visible, aucun bouton', async () => {
    configurer();
    const page: HTMLElement = (await ouvrir({ permissions: ['agents:lire'] })).nativeElement;
    expect(page.textContent).toContain('Seul l\'administrateur de l\'entreprise peut connecter ou déconnecter un compte.');
    expect(page.querySelectorAll('.cartes button').length).toBe(0);
    expect([...page.querySelectorAll<HTMLInputElement>('input[type=radio]')].every(r => r.disabled)).toBe(true);
  });

  it('Free : TikTok non inclus dans votre offre', async () => {
    configurer();
    const page: HTMLElement = (await ouvrir({ offre: OFFRE_FREE, tiktok: { ...TIKTOK, application_configuree: true } })).nativeElement;
    expect(page.textContent).toContain('Non inclus dans votre offre');
    expect(page.textContent).toContain('Disponible avec l\'offre Standard.');
    expect(page.textContent).not.toContain('Connecter TikTok');
  });
});

@Component({ template: '' })
class Vide {}

describe('Adresse de retour /reseaux', () => {
  it('mène à l’onglet Réseaux en gardant le résultat', async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([
        { path: 'publications', children: [{ path: 'reseaux', component: Vide }] },
        { path: 'reseaux', redirectTo: 'publications/reseaux' },
      ])],
    });
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/reseaux?facebook=connecte');
    expect(router.url).toBe('/publications/reseaux?facebook=connecte');
  });
});
