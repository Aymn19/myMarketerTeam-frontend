import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { Api } from '../../../core/api/api';
import { ActivationComponent } from './activation.component';

describe('ActivationComponent', () => {
  let get: ReturnType<typeof vi.fn>;
  let post: ReturnType<typeof vi.fn>;

  async function ouvrir(mode: 'inscription' | 'invitation', jeton = 'jeton-du-lien-0123456789') {
    const fixture = TestBed.createComponent(ActivationComponent);
    fixture.componentRef.setInput('jeton', jeton);
    fixture.componentRef.setInput('mode', mode);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  function saisir(c: ActivationComponent, mdp = 'motdepasse-solide') {
    c.form.controls.password.setValue(mdp);
    c.form.controls.confirm.setValue(mdp);
  }

  beforeEach(() => {
    get = vi.fn().mockResolvedValue({ version: '2026-12' });
    post = vi.fn().mockResolvedValue({ message: 'ok' });
    TestBed.configureTestingModule({
      imports: [ActivationComponent],
      providers: [provideRouter([]), { provide: Api, useValue: { get, post } }],
    });
  });

  it('inscription : confirme l’adresse avec le mot de passe choisi, sans accord', async () => {
    const f = await ouvrir('inscription');
    const c = f.componentInstance;
    expect(get).not.toHaveBeenCalled();
    expect(f.nativeElement.querySelector('input[type=checkbox]')).toBeNull();
    saisir(c);
    await c.submit();
    expect(post).toHaveBeenCalledWith('/inscription/confirmation',
      { jeton: 'jeton-du-lien-0123456789', mot_de_passe: 'motdepasse-solide' });
    expect(c.fait()).toBe(true);
  });

  it('inscription : lien expiré, propose de recommencer l’inscription', async () => {
    post.mockRejectedValue(new HttpErrorResponse({
      status: 400, error: { erreur: { code: 'lien_invalide', message: 'Ce lien n’est plus valable.' } },
    }));
    const f = await ouvrir('inscription');
    saisir(f.componentInstance);
    await f.componentInstance.submit();
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('Ce lien n’est plus valable.');
    expect(f.nativeElement.querySelector('a[href="/inscription"]')).not.toBeNull();
  });

  it('invitation : exige l’accord et l’envoie avec sa version', async () => {
    const f = await ouvrir('invitation');
    const c = f.componentInstance;
    saisir(c);
    await c.submit();
    expect(post).not.toHaveBeenCalled();
    c.form.controls.accord.setValue(true);
    await c.submit();
    expect(post).toHaveBeenCalledWith('/inscription/activation', {
      jeton: 'jeton-du-lien-0123456789', mot_de_passe: 'motdepasse-solide',
      accord_accepte: true, accord_version: '2026-12',
    });
  });

  it('refuse des mots de passe différents sans appeler le serveur', async () => {
    const f = await ouvrir('inscription');
    const c = f.componentInstance;
    c.form.controls.password.setValue('motdepasse-solide');
    c.form.controls.confirm.setValue('autre-motdepasse');
    await c.submit();
    expect(post).not.toHaveBeenCalled();
    expect(c.mismatch).toBe(true);
  });
});
