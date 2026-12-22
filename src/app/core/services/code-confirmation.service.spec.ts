import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Api } from '../api/api';
import { CodeConfirmation } from './code-confirmation.service';

const attendre = () => new Promise(r => setTimeout(r, 0));

describe('CodeConfirmation', () => {
  let svc: CodeConfirmation;
  let api: Api;
  let http: HttpTestingController;

  beforeEach(() => {
    svc = TestBed.inject(CodeConfirmation);
    api = TestBed.inject(Api);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function codeRequis(req: ReturnType<HttpTestingController['expectOne']>) {
    req.flush({ erreur: { code: 'code_requis', message: 'Code requis', action: 'mot_de_passe' } }, { status: 403, statusText: 'Forbidden' });
  }

  it('sans code demandé : l’appel passe directement', async () => {
    const r = svc.executer(e => api.patch('/moi', { prenom: 'A' }, e));
    http.expectOne('/v1/moi').flush({ ok: true });
    expect(await r).toEqual({ ok: true });
    expect(svc.demande()).toBeNull();
  });

  it('code_requis : envoie le code, ouvre la fenêtre, rejoue avec l’en-tête', async () => {
    const r = svc.executer(e => api.post('/moi/mot-de-passe', { a: 1 }, e));
    codeRequis(http.expectOne('/v1/moi/mot-de-passe'));
    await attendre();
    const envoi = http.expectOne('/v1/moi/codes');
    expect(envoi.request.body).toEqual({ action: 'mot_de_passe' });
    envoi.flush({ destinataire: 'a…b@x.fr', expire_dans: 120 });
    await attendre();
    expect(svc.demande()?.destinataire).toBe('a…b@x.fr');

    svc.valider(' 482016 ');
    await attendre();
    const rejeu = http.expectOne('/v1/moi/mot-de-passe');
    expect(rejeu.request.headers.get('X-Code-Confirmation')).toBe('482016');
    rejeu.flush({});
    expect(await r).toEqual({});
    expect(svc.demande()).toBeNull();
  });

  it('code refusé : le message reste sous le champ, un nouvel essai est possible', async () => {
    const r = svc.executer(e => api.post('/moi/mot-de-passe', {}, e));
    codeRequis(http.expectOne('/v1/moi/mot-de-passe'));
    await attendre();
    http.expectOne('/v1/moi/codes').flush({ destinataire: 'x', expire_dans: 120 });
    await attendre();
    svc.valider('000000');
    await attendre();
    http.expectOne('/v1/moi/mot-de-passe').flush(
      { erreur: { code: 'code_invalide', message: 'Code incorrect : vérifiez-le et réessayez', action: 'mot_de_passe' } },
      { status: 403, statusText: 'Forbidden' });
    await attendre();
    expect(svc.demande()?.erreur).toBe('Code incorrect : vérifiez-le et réessayez');
    expect(svc.demande()?.perime).toBe(false);

    svc.annuler();
    expect(await r).toBeNull();
    expect(svc.demande()).toBeNull();
  });

  it('les autres erreurs remontent à l’écran', async () => {
    const r = svc.executer(e => api.post('/moi/mot-de-passe', {}, e));
    http.expectOne('/v1/moi/mot-de-passe').flush(
      { erreur: { code: 'mot_de_passe_incorrect', message: 'Mot de passe actuel incorrect' } }, { status: 400, statusText: 'Bad Request' });
    await expect(r).rejects.toBeTruthy();
  });
});
