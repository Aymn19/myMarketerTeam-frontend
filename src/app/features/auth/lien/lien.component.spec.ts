import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { Api } from '../../../core/api/api';
import { LienComponent } from './lien.component';

describe('LienComponent', () => {
  let post: ReturnType<typeof vi.fn>;

  async function ouvrir(jeton: string) {
    const fixture = TestBed.createComponent(LienComponent);
    fixture.componentRef.setInput('jeton', jeton);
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

  it('confirme une nouvelle adresse', async () => {
    const f = await ouvrir('xyz');
    expect(post).toHaveBeenCalledWith('/moi/email/confirmation', { jeton: 'xyz' });
    expect(f.componentInstance.fait()).toBe(true);
  });

  it('refuse un lien sans jeton sans appeler le serveur', async () => {
    const f = await ouvrir('');
    expect(post).not.toHaveBeenCalled();
    expect(f.componentInstance.error()).toBe('Ce lien est incomplet.');
  });
});
