import { TestBed } from '@angular/core/testing';
import { ThemeService } from './theme.service';

describe('ThemeService', () => {
  beforeEach(() => localStorage.removeItem('mmt-theme'));

  it('bascule le thème, le pose sur <html> et le garde sur l’appareil', () => {
    const t = TestBed.inject(ThemeService);
    t.theme.set('clair');
    TestBed.tick();
    expect(document.documentElement.dataset['theme']).toBeUndefined();
    t.basculer();
    TestBed.tick();
    expect(document.documentElement.dataset['theme']).toBe('sombre');
    expect(localStorage.getItem('mmt-theme')).toBe('sombre');
    t.basculer();
    TestBed.tick();
    expect(document.documentElement.dataset['theme']).toBeUndefined();
  });
});
