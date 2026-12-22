import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Session } from '../../../core/api/session';
import { charteLogo, fiche } from '../../../testing/entreprise';
import { profil } from '../../../testing/profil';
import { IdentitePageComponent } from './identite-page.component';

const attendre = () => new Promise(r => setTimeout(r));

describe('Identité de marque', () => {
  let serveur: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [IdentitePageComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    serveur = TestBed.inject(HttpTestingController);
    URL.createObjectURL = vi.fn(() => 'blob:fichier');
    URL.revokeObjectURL = vi.fn();
  });

  async function ouvrir(o: { permissions?: string[]; offre?: 'free' | 'premium'; charte?: 'presente' | 'ecran' | 'absente' } = {}) {
    TestBed.inject(Session).profil.set(profil({
      ...(o.permissions ? { permissions: o.permissions } : {}), offre_choisie: o.offre ?? 'premium',
    }));
    const fixture = TestBed.createComponent(IdentitePageComponent);
    serveur.expectOne('/v1/entreprise/fiche').flush(fiche());
    await attendre();
    const introuvable = new Blob([JSON.stringify({ erreur: { code: 'fichier_introuvable', message: 'Aucun fichier déposé' } })]);
    serveur.expectOne('/v1/entreprise/logo').flush(introuvable, { status: 404, statusText: 'Not Found' });
    const charte = serveur.expectOne('/v1/entreprise/charte');
    if (o.charte === 'ecran') {
      charte.flush(new Blob([JSON.stringify({ erreur: { code: 'charte_non_telechargeable', message: 'Free' } })]), { status: 403, statusText: 'Forbidden' });
    } else if (o.charte === 'absente') {
      charte.flush(introuvable, { status: 404, statusText: 'Not Found' });
    } else {
      charte.flush(new Blob(['%PDF'], { type: 'application/pdf' }));
    }
    serveur.expectOne('/v1/charte-logo').flush(charteLogo(null, { possible: o.charte === 'absente' }));
    await attendre();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('affiche la fiche, l’absence de logo et la charte à ouvrir', async () => {
    const fixture = await ouvrir();
    const page: HTMLElement = fixture.nativeElement;
    expect((page.querySelector('input[name="nom"]') as HTMLInputElement).value).toBe('Atelier');
    expect(page.textContent).toContain('Pas encore de logo.');
    expect(page.textContent).toContain('Charte graphique (PDF)');
    expect(page.textContent).toContain('Remplacer la charte');
    expect(page.textContent).toContain('Code demandé pour modifier');
  });

  it('lecture seule sans entreprise:modifier', async () => {
    const page: HTMLElement = (await ouvrir({ permissions: ['agents:lire', 'agents:utiliser'] })).nativeElement;
    expect(page.textContent).toContain('Seul l\'administrateur de l\'entreprise peut les modifier.');
    expect((page.querySelector('fieldset') as HTMLFieldSetElement).disabled).toBe(true);
    expect(page.textContent).not.toContain('Enregistrer les informations');
    expect(page.textContent).not.toContain('Envoyer un logo');
  });

  it('lecture seule : ne propose pas de créer la charte', async () => {
    const page: HTMLElement = (await ouvrir({ permissions: ['agents:lire'], charte: 'absente' })).nativeElement;
    expect(page.textContent).toContain('Pas encore de charte.');
    expect(page.textContent).not.toContain('Créer avec l\'équipe');
  });

  it('un 404 sans code reste « pas de fichier »', async () => {
    TestBed.inject(Session).profil.set(profil({ offre_choisie: 'premium' }));
    const fixture = TestBed.createComponent(IdentitePageComponent);
    serveur.expectOne('/v1/entreprise/fiche').flush(fiche());
    await attendre();
    serveur.expectOne('/v1/entreprise/logo').flush(new Blob(['']), { status: 404, statusText: 'Not Found' });
    serveur.expectOne('/v1/entreprise/charte').flush(new Blob(['']), { status: 404, statusText: 'Not Found' });
    serveur.expectOne('/v1/charte-logo').flush(charteLogo(null));
    await attendre();
    await fixture.whenStable();
    fixture.detectChanges();
    const page: HTMLElement = fixture.nativeElement;
    expect(page.textContent).toContain('Pas encore de logo.');
    expect(page.textContent).toContain('Pas encore de charte.');
  });

  it('n’envoie que la section modifiée', async () => {
    const fixture = await ouvrir();
    fixture.componentInstance.f.vision = 'Être l’atelier de référence.';
    void fixture.componentInstance.enregistrer();
    const req = serveur.expectOne('/v1/entreprise/fiche/identite');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ vision: 'Être l’atelier de référence.', valeurs: null, objectifs: null, mots_interdits: null });
    req.flush(fiche({ vision: 'Être l’atelier de référence.' }));
    await attendre();
    serveur.expectNone('/v1/entreprise/fiche/organisation');
    serveur.expectNone('/v1/entreprise/fiche/coordonnees');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Les informations sont enregistrées.');
  });

  it('refuse une adresse web incomplète sans appeler le serveur', async () => {
    const fixture = await ouvrir();
    fixture.componentInstance.f.site_web = 'atelier.cg';
    await fixture.componentInstance.enregistrer();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Indiquez une adresse complète, commençant par https://');
    serveur.expectNone(() => true);
  });

  it('Free : la charte créée sur la plateforme se lit à l’écran', async () => {
    const page: HTMLElement = (await ouvrir({ offre: 'free', charte: 'ecran' })).nativeElement;
    expect(page.textContent).toContain('Dans l\'offre Free, la charte se consulte sur la plateforme');
    expect(page.querySelector('a[href="/identite/charte-logo"]')?.textContent).toContain('Voir la charte');
  });

  it('sans charte : propose de la créer avec l’équipe', async () => {
    const fixture = await ouvrir({ charte: 'absente' });
    expect(fixture.nativeElement.textContent).toContain('Pas de logo ni de charte ?');
    const navigation = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const lancement = fixture.componentInstance.creer();
    serveur.expectOne(r => r.method === 'POST' && r.url === '/v1/charte-logo').flush(charteLogo(null));
    await lancement;
    expect(navigation).toHaveBeenCalledWith(['/identite/charte-logo']);
  });
});
