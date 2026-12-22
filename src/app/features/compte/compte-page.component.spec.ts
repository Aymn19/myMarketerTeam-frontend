import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Session } from '../../core/api/session';
import { profil } from '../../testing/profil';
import { ComptePageComponent } from './compte-page.component';

describe('Mon compte', () => {
  let serveur: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ComptePageComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    serveur = TestBed.inject(HttpTestingController);
    TestBed.inject(Session).profil.set(profil({ prenom: 'Awa', nom: 'Diallo' }));
  });

  function ouvrir() {
    const fixture = TestBed.createComponent(ComptePageComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('montre l’organisation, le rôle et l’offre', () => {
    const page: HTMLElement = ouvrir().nativeElement;
    expect(page.textContent).toContain('Entreprise');
    expect(page.textContent).toContain('Administrateur');
    expect(page.textContent).toContain('Premium');
    expect(page.textContent).toContain('Aucun');
    expect(page.textContent).not.toContain('Voir les offres');
  });

  it('enregistre le profil et met la session à jour', async () => {
    const fixture = ouvrir();
    const c = fixture.componentInstance;
    c.prenom = ' Awa ';
    c.telephone = '+242 06 000 00 00';
    c.enregistrerProfil();
    const req = serveur.expectOne('/v1/moi');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ prenom: 'Awa', nom: 'Diallo', telephone: '+242 06 000 00 00' });
    req.flush(profil({ prenom: 'Awa', nom: 'Diallo', telephone: '+242 06 000 00 00' }));
    await fixture.whenStable();
    expect(c.message()).toBe('Votre profil est enregistré.');
    expect(TestBed.inject(Session).profil()?.telephone).toBe('+242 06 000 00 00');
  });

  it('refuse un mot de passe de moins de 12 caractères sans appeler le serveur', () => {
    const c = ouvrir().componentInstance;
    c.ancien = 'ancien-mot';
    c.nouveau = 'court';
    c.changerMotDePasse();
    serveur.expectNone('/v1/moi/mot-de-passe');
    expect(c.erreursMdp().champs['nouveau_mot_de_passe']).toBe('12 caractères minimum.');
  });

  it('affiche l’erreur du serveur sous le bon champ', async () => {
    const fixture = ouvrir();
    const c = fixture.componentInstance;
    c.ancien = 'mauvais-mot-de-passe';
    c.nouveau = 'un-nouveau-mot-de-passe';
    c.changerMotDePasse();
    serveur.expectOne('/v1/moi/mot-de-passe').flush(
      { erreur: { code: 'validation', message: 'Données invalides',
        champs: [{ champ: 'ancien_mot_de_passe', message: 'Mot de passe actuel incorrect.' }] } },
      { status: 422, statusText: 'Unprocessable' });
    await fixture.whenStable();
    expect(c.erreursMdp().champs['ancien_mot_de_passe']).toBe('Mot de passe actuel incorrect.');
  });
});
