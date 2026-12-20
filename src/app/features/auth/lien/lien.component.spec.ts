import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { Api } from '../../../core/api/api';
import { LienComponent } from './lien.component';

describe('LienComponent', () => {
  let post: ReturnType<typeof vi.fn>;

  async function ouvrir(jeton: string, mode: 'inscription' | 'changement') {
    const fixture = TestBed.createComponent(LienComponent);
    fixture.componentRef.setInput('jeton', jeton);
    fixture.componentRef.setInput('mode', mode);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(() => {
    post = vi.fn().mockResolvedValue({ message: 'ok' });
    TestBed.configureTestingModule({
      imports: [LienComponent],
      providers: [provideRouter([]), { provide: Api, useValue: { post } }],
    });
  });

  it('confirme l’adresse de l’inscription', async () => {
    const f = await ouvrir('abc', 'inscription');
    expect(post).toHaveBeenCalledWith('/inscription/confirmation', { jeton: 'abc' });
    expect(f.componentInstance.fait()).toBe(true);
  });

  it('confirme une nouvelle adresse', async () => {
    await ouvrir('xyz', 'changement');
    expect(post).toHaveBeenCalledWith('/moi/email/confirmation', { jeton: 'xyz' });
  });

  it('refuse un lien sans jeton sans appeler le serveur', async () => {
    const f = await ouvrir('', 'inscription');
    expect(post).not.toHaveBeenCalled();
    expect(f.componentInstance.error()).toBe('Ce lien est incomplet.');
  });
});
