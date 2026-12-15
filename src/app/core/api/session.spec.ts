import { HttpClient, HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { lireErreur } from './api';
import { Session, intercepteurJeton } from './session';

describe('Session et intercepteur du jeton', () => {
  let http: HttpClient;
  let serveur: HttpTestingController;
  let session: Session;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([intercepteurJeton])), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpClient);
    serveur = TestBed.inject(HttpTestingController);
    session = TestBed.inject(Session);
  });

  afterEach(() => serveur.verify());

  it('ajoute le jeton en mémoire aux appels de l’API', async () => {
    session.jeton.set('jeton-1');
    const reponse = firstValueFrom(http.get('/v1/conversations'));
    const req = serveur.expectOne('/v1/conversations');
    expect(req.request.headers.get('Authorization')).toBe('Bearer jeton-1');
    req.flush([]);
    await reponse;
  });

  it('n’envoie pas de jeton à la connexion', async () => {
    session.jeton.set('jeton-1');
    const reponse = firstValueFrom(http.post('/v1/auth/connexion', {}));
    const req = serveur.expectOne('/v1/auth/connexion');
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({});
    await reponse;
  });

  it('rafraîchit le jeton une fois après un 401, puis rejoue la requête', async () => {
    session.jeton.set('ancien');
    const reponse = firstValueFrom(http.get<string[]>('/v1/conversations'));

    serveur.expectOne('/v1/conversations').flush(null, { status: 401, statusText: 'Unauthorized' });
    await Promise.resolve();
    serveur.expectOne('/v1/auth/rafraichissement').flush({ jeton_acces: 'nouveau', type: 'Bearer', expire_dans: 900 });
    await new Promise(r => setTimeout(r));

    const rejouee = serveur.expectOne('/v1/conversations');
    expect(rejouee.request.headers.get('Authorization')).toBe('Bearer nouveau');
    rejouee.flush(['c1']);
    expect(await reponse).toEqual(['c1']);
    expect(session.jeton()).toBe('nouveau');
  });

  it('ferme la session si le rafraîchissement échoue', async () => {
    session.jeton.set('ancien');
    const reponse = firstValueFrom(http.get('/v1/moi')).catch(e => e);

    serveur.expectOne('/v1/moi').flush(null, { status: 401, statusText: 'Unauthorized' });
    await Promise.resolve();
    serveur.expectOne('/v1/auth/rafraichissement').flush(null, { status: 401, statusText: 'Unauthorized' });

    expect(await reponse).toBeInstanceOf(HttpErrorResponse);
    expect(session.connecte()).toBe(false);
  });
});

describe('lireErreur', () => {
  it('reprend le message français du serveur', () => {
    const e = new HttpErrorResponse({
      status: 400, error: { erreur: { code: 'identifiants_invalides', message: 'E-mail ou mot de passe incorrect.' } },
    });
    expect(lireErreur(e)).toEqual({ code: 'identifiants_invalides', message: 'E-mail ou mot de passe incorrect.' });
  });

  it('signale un serveur injoignable', () => {
    expect(lireErreur(new HttpErrorResponse({ status: 0 })).code).toBe('reseau');
  });
});
