import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Collaborateur } from '../../../core/api/modeles';
import { Session } from '../../../core/api/session';
import { collaborateur, TITRES } from '../../../testing/entreprise';
import { profil } from '../../../testing/profil';
import { CollabPageComponent, gestes } from './collab-page.component';

const ADMIN = collaborateur({ id: 'adm', prenom: 'Camille', nom: 'Exemple', role_systeme: 'administrateur_entreprise', titre: null });

describe('Collaborateurs', () => {
  let serveur: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CollabPageComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    serveur = TestBed.inject(HttpTestingController);
  });

  async function ouvrir(liste: Collaborateur[]) {
    TestBed.inject(Session).profil.set(profil());
    const fixture = TestBed.createComponent(CollabPageComponent);
    serveur.expectOne('/v1/entreprise/collaborateurs').flush(liste);
    serveur.expectOne('/v1/entreprise/collaborateurs/titres').flush(TITRES);
    await new Promise(r => setTimeout(r));
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('gestes selon le statut : pas de désactivation d’une invitation', () => {
    expect(gestes(ADMIN)).toEqual({ titre: false, renvoyer: false, desactiver: false, reactiver: false });
    expect(gestes(collaborateur({ statut: 'invitation' }))).toEqual({ titre: true, renvoyer: true, desactiver: false, reactiver: false });
    expect(gestes(collaborateur({ statut: 'actif' }))).toEqual({ titre: true, renvoyer: false, desactiver: true, reactiver: false });
    expect(gestes(collaborateur({ statut: 'desactive' }))).toEqual({ titre: true, renvoyer: false, desactiver: false, reactiver: true });
  });

  it('liste : rôle, titre, statut en mots', async () => {
    const page: HTMLElement = (await ouvrir([ADMIN, collaborateur(), collaborateur({ id: 'k2', statut: 'invitation', titre: 'lecteur' })])).nativeElement;
    expect(page.textContent).toContain('Sans titre');
    expect(page.textContent).toContain('Analyste');
    expect(page.textContent).toContain('Invitation envoyée');
    expect(page.textContent).toContain('Renvoyer l\'invitation');
    expect(page.textContent).not.toContain('invitation envoyée'.toUpperCase());
  });

  it('inviter : contrôle des champs, puis envoi avec le titre choisi', async () => {
    const fixture = await ouvrir([ADMIN]);
    const c = fixture.componentInstance;
    c.ouvrirInvitation();
    await c.inviter();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Choisissez un titre.');
    serveur.expectNone('/v1/entreprise/collaborateurs');
    c.prenom = 'Yann'; c.nom = 'Exemple'; c.email = 'yann@exemple.com'; c.titreChoisi.set('analyste');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Écrire aux agents');
    const envoi = c.inviter();
    const req = serveur.expectOne(r => r.method === 'POST' && r.url === '/v1/entreprise/collaborateurs');
    expect(req.request.body).toEqual({ prenom: 'Yann', nom: 'Exemple', email: 'yann@exemple.com', titre: 'analyste' });
    req.flush(collaborateur({ id: 'k3', prenom: 'Yann', email: 'yann@exemple.com', statut: 'invitation' }));
    await envoi;
    expect(c.liste().length).toBe(2);
    expect(c.fenetre()).toBeNull();
  });

  it('désactiver : PATCH actif=false', async () => {
    const fixture = await ouvrir([ADMIN, collaborateur()]);
    const c = fixture.componentInstance;
    c.ouvrirDesactivation(c.liste()[1]);
    const envoi = c.desactiver();
    const req = serveur.expectOne('/v1/entreprise/collaborateurs/k1');
    expect(req.request.body).toEqual({ actif: false });
    req.flush(collaborateur({ statut: 'desactive' }));
    await envoi;
    expect(c.liste()[1].statut).toBe('desactive');
  });

  it('collaborateur sans le rôle d’administrateur : rien n’est chargé', async () => {
    TestBed.inject(Session).profil.set(profil({ role_systeme: 'collaborateur', titre: 'analyste' }));
    const fixture = TestBed.createComponent(CollabPageComponent);
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Seul l\'administrateur de l\'entreprise gère les collaborateurs.');
    serveur.expectNone('/v1/entreprise/collaborateurs');
  });
});
