import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Profil } from '../../core/api/modeles';
import { Session } from '../../core/api/session';
import { profil } from '../../testing/profil';
import { ShellComponent } from './shell.component';

async function rendre(p: Profil) {
  TestBed.inject(Session).profil.set(p);
  const fixture = TestBed.createComponent(ShellComponent);
  fixture.detectChanges();
  await fixture.whenStable();
  const http = TestBed.inject(HttpTestingController);
  http.match(() => true).forEach(r => r.flush(r.request.url.includes('terrain') ? [{ statut: 'propose' }, { statut: 'actif' }] : []));
  fixture.componentInstance.basculerParametres();
  await fixture.whenStable();
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  return { fixture, el, texte: el.textContent ?? '' };
}

describe('ShellComponent : menu selon le rôle et l’offre', () => {
  it('administrateur : nouvelle conversation, collaborateurs, restauration ; jamais le questionnaire', async () => {
    const { texte } = await rendre(profil());
    expect(texte).toContain('Tableau de bord');
    expect(texte).toContain('Nouvelle conversation');
    expect(texte).toContain('Collaborateurs');
    expect(texte).toContain('Restauration');
    expect(texte).toContain('Offre Premium');
    expect(texte).not.toContain('Questionnaire');
    expect(texte).not.toContain('Dashboard');
  });

  it('lecteur : pas de nouvelle conversation, ni collaborateurs, ni restauration ; son titre affiché', async () => {
    const { texte } = await rendre(profil({ role_systeme: 'collaborateur', titre: 'lecteur', permissions: ['agents:lire'], offre_choisie: 'free' }));
    expect(texte).not.toContain('Nouvelle conversation');
    expect(texte).not.toContain('Collaborateurs');
    expect(texte).not.toContain('Restauration');
    expect(texte).toContain('Lecteur');
    expect(texte).toContain('Offre Free');
  });

  it('Premium : compte les plans proposés pour le badge', async () => {
    const { fixture } = await rendre(profil());
    expect(fixture.componentInstance.plansProposes()).toBe(1);
  });
});
