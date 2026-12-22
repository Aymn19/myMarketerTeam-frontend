import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Session } from '../../../core/api/session';
import { profil } from '../../../testing/profil';
import { ComptesIaPageComponent, nomSite, pointSite } from './comptes-ia-page.component';

const attendre = (ms = 0) => new Promise(r => setTimeout(r, ms));

describe('Comptes IA', () => {
  let serveur: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ComptesIaPageComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    serveur = TestBed.inject(HttpTestingController);
  });

  async function ouvrir() {
    TestBed.inject(Session).profil.set(profil());
    const fixture = TestBed.createComponent(ComptesIaPageComponent);
    serveur.expectOne('/v1/comptes-ia').flush({ sites: ['chatgpt', 'gemini'], comptes: [{ site: 'chatgpt', statut: 'connecte' }] });
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('textes : nom du site, point cliqué ramené à l\'écran du site', () => {
    expect(nomSite('chatgpt')).toBe('ChatGPT');
    expect(nomSite('autre')).toBe('autre');
    expect(pointSite(320, 200, { l: 640, h: 400 }, { l: 1280, h: 800 })).toEqual({ x: 640, y: 400 });
    expect(pointSite(700, -5, { l: 640, h: 400 }, { l: 1280, h: 800 })).toEqual({ x: 1280, y: 0 });
  });

  it('liste les sites et leur état', async () => {
    const fixture = await ouvrir();
    const page: HTMLElement = fixture.nativeElement;
    expect(page.textContent).toContain('ChatGPT');
    expect(page.textContent).toContain('Connecté');
    expect(page.textContent).toContain('Oublier ce compte');
    expect(page.textContent).toContain('Gemini');
    expect(page.textContent).toContain('Non connecté');
    expect(page.textContent).toContain('Connecter');
  });

  it('connexion : écran, saisie, Terminer', async () => {
    const fixture = await ouvrir();
    const c = fixture.componentInstance;
    const ouverture = c.connecter('gemini');
    serveur.expectOne(r => r.method === 'POST' && r.url === '/v1/comptes-ia/gemini/connexion')
      .flush({ session_id: 's1', largeur: 1280, hauteur: 800 }, { status: 201, statusText: 'Created' });
    await ouverture;
    serveur.expectOne('/v1/comptes-ia/connexions/s1/ecran').flush(new Blob(['jpg'], { type: 'image/jpeg' }));
    await attendre();
    fixture.detectChanges();
    const page: HTMLElement = fixture.nativeElement;
    expect(page.textContent).toContain('Connexion à Gemini');
    expect(page.querySelector('.cadre img')).not.toBeNull();

    c.saisie = 'moi@exemple.com';
    const saisie = c.saisir();
    await attendre();
    const geste = serveur.expectOne('/v1/comptes-ia/connexions/s1/actions');
    expect(geste.request.body).toEqual({ type: 'texte', texte: 'moi@exemple.com' });
    geste.flush(null, { status: 204, statusText: 'No Content' });
    await saisie;
    expect(c.saisie).toBe('');

    const fin = c.terminer();
    await attendre();
    serveur.expectOne('/v1/comptes-ia/connexions/s1/fin').flush({ site: 'gemini', statut: 'connecte' });
    await fin;
    fixture.detectChanges();
    expect(c.session()).toBeNull();
    expect(page.textContent).toContain('Le compte Gemini est connecté.');
    expect(c.sites().find(s => s.site === 'gemini')?.statut).toBe('connecte');
    fixture.destroy();
  });

  it('touches spéciales et lettres regroupées', async () => {
    const fixture = await ouvrir();
    const c = fixture.componentInstance;
    const ouverture = c.connecter('gemini');
    serveur.expectOne('/v1/comptes-ia/gemini/connexion').flush({ session_id: 's1', largeur: 1280, hauteur: 800 });
    await ouverture;
    serveur.expectOne('/v1/comptes-ia/connexions/s1/ecran').flush(new Blob(['jpg']));
    for (const key of ['a', 'b']) c.clavier(new KeyboardEvent('keydown', { key }));
    c.clavier(new KeyboardEvent('keydown', { key: 'Enter' }));
    await attendre();
    const texte = serveur.expectOne('/v1/comptes-ia/connexions/s1/actions');
    expect(texte.request.body).toEqual({ type: 'texte', texte: 'ab' });
    texte.flush(null, { status: 204, statusText: 'No Content' });
    await attendre();
    const touche = serveur.expectOne('/v1/comptes-ia/connexions/s1/actions');
    expect(touche.request.body).toEqual({ type: 'touche', touche: 'Enter' });
    touche.flush(null, { status: 204, statusText: 'No Content' });
    c.annuler();
    fixture.destroy();
  });

  it('connexion incomplète : retour à la liste avec le message du serveur', async () => {
    const fixture = await ouvrir();
    const c = fixture.componentInstance;
    const ouverture = c.connecter('gemini');
    serveur.expectOne('/v1/comptes-ia/gemini/connexion').flush({ session_id: 's1', largeur: 1280, hauteur: 800 });
    await ouverture;
    serveur.expectOne('/v1/comptes-ia/connexions/s1/ecran').flush(new Blob(['jpg']));
    const fin = c.terminer();
    await attendre();
    serveur.expectOne('/v1/comptes-ia/connexions/s1/fin').flush(
      { erreur: { code: 'connexion_incomplete', message: 'La connexion n\'a pas abouti : recommencez.' } }, { status: 400, statusText: 'Bad Request' });
    await fin;
    fixture.detectChanges();
    expect(c.session()).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('La connexion n\'a pas abouti');
  });

  it('oublier un compte, avec le code', async () => {
    const fixture = await ouvrir();
    const c = fixture.componentInstance;
    c.demanderOubli('chatgpt');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Oublier ChatGPT ?');
    const oubli = c.oublier();
    serveur.expectOne(r => r.method === 'DELETE' && r.url === '/v1/comptes-ia/chatgpt').flush(null, { status: 204, statusText: 'No Content' });
    await oubli;
    fixture.detectChanges();
    expect(c.sites().find(s => s.site === 'chatgpt')?.statut).toBe('non_connecte');
    expect(fixture.nativeElement.textContent).toContain('Le compte ChatGPT est oublié.');
  });

  it('sans entreprise:modifier : message, aucun appel', () => {
    TestBed.inject(Session).profil.set(profil({ role_systeme: 'collaborateur', permissions: ['agents:lire'] }));
    const fixture = TestBed.createComponent(ComptesIaPageComponent);
    fixture.detectChanges();
    serveur.expectNone('/v1/comptes-ia');
    expect(fixture.nativeElement.textContent).toContain('Votre accès ne permet pas de gérer les comptes IA');
  });
});
