import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Publication } from '../../../core/api/modeles';
import { Session } from '../../../core/api/session';
import { profil } from '../../../testing/profil';
import { OFFRE_FREE, OFFRE_PREMIUM, publication } from '../../../testing/publication';
import { CalendrierComponent, lundi } from './calendrier.component';

/** Dans une heure, sans passer minuit (sinon « expire demain » à 23 h). */
function plusTardAujourdhui() {
  const fin = new Date();
  fin.setHours(23, 59, 59, 0);
  return new Date(Math.min(Date.now() + 3_600_000, Math.max(Date.now() + 1000, fin.getTime() - 1000)));
}

describe('Publications : calendrier', () => {
  let serveur: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CalendrierComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    serveur = TestBed.inject(HttpTestingController);
  });

  async function ouvrir(pubs: Publication[], o: { offre?: object; permissions?: string[]; semaine?: Publication[] } = {}) {
    TestBed.inject(Session).profil.set(profil(o.permissions ? { permissions: o.permissions } : {}));
    const fixture = TestBed.createComponent(CalendrierComponent);
    if (!o.permissions || o.permissions.includes('publications:valider')) {
      serveur.expectOne('/v1/publications/validations-urgentes').flush([
        { id: 'u1', publication: pubs[0] ?? publication(), motif_urgence: 'Offre du jour', forcer: true, expire_le: plusTardAujourdhui().toISOString() },
      ]);
    }
    serveur.match(r => r.url.startsWith('/v1/publications?'))[0].flush(pubs);
    serveur.expectOne('/v1/entreprise/offre').flush(o.offre ?? OFFRE_PREMIUM);
    await fixture.whenStable();
    if (o.semaine) {
      serveur.match(r => r.url.startsWith('/v1/publications?')).forEach(r => r.flush(o.semaine!));
      await fixture.whenStable();
    }
    fixture.detectChanges();
    return fixture;
  }

  it('place les publications du mois dans leur jour, avec heure, réseau et état', async () => {
    const p = publication({ texte: 'Bonne année à tous' });
    const fixture = await ouvrir([p]);
    const page: HTMLElement = fixture.nativeElement;
    const evt = page.querySelector('.evt')!;
    expect(evt.textContent).toContain('10:00 Facebook');
    expect(evt.textContent).toContain('Bonne année à tous');
    expect(evt.textContent).toContain('À valider');
    expect(evt.classList).toContain('al');
    expect(page.querySelectorAll('.semaine:not(.entetes) .jour').length % 7).toBe(0);
  });

  it('demande le mois affiché au serveur', () => {
    TestBed.inject(Session).profil.set(profil({ permissions: ['agents:lire'] }));
    TestBed.createComponent(CalendrierComponent);
    const req = serveur.match(r => r.url.startsWith('/v1/publications?'))[0];
    const debut = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    expect(req.request.url).toContain('du=' + encodeURIComponent(debut.toISOString()));
  });

  it('montre la validation urgente et la publication immédiate demandée', async () => {
    const page: HTMLElement = (await ouvrir([publication()])).nativeElement;
    const urgente = page.querySelector('.urgente')!;
    expect(urgente.textContent).toContain('Validation urgente sur Facebook');
    expect(urgente.textContent).toContain('publication immédiate demandée');
    expect(urgente.textContent).toContain('expire aujourd’hui');
  });

  it('filtre par réseau ; la liste dit le média, l’origine et le contrôle de marque', async () => {
    const fixture = await ouvrir([
      publication({ id: 'a' }),
      publication({ id: 'b', reseau: 'tiktok', media_type: 'video', duree_s: 32, origine: 'utilisateur', controle_marque: null }),
    ]);
    fixture.componentInstance.vue.set('liste');
    fixture.componentInstance.reseau.set('tiktok');
    fixture.detectChanges();
    const page: HTMLElement = fixture.nativeElement;
    const cartes = page.querySelectorAll('.pub');
    expect(cartes.length).toBe(1);
    expect(cartes[0].textContent).toContain('Vidéo, 0:32');
    expect(cartes[0].textContent).toContain('Saisie manuelle · Pas encore contrôlée');
  });

  it('Free : compte de la semaine et TikTok hors offre', async () => {
    const fixture = await ouvrir([publication()], {
      offre: OFFRE_FREE, permissions: ['agents:lire', 'agents:utiliser'], semaine: [publication({ etat: 'planifiee' })],
    });
    const page: HTMLElement = fixture.nativeElement;
    expect(page.textContent).toContain('1 publication sur 1 cette semaine.');
    expect(page.textContent).toContain('TikTok : non inclus dans votre offre.');
    const puces = [...page.querySelectorAll('[aria-label="Filtrer par réseau"] .puce')].map(b => b.textContent?.trim());
    expect(puces).toEqual(['Tous', 'Facebook']);
  });

  it('mois vide', async () => {
    const page: HTMLElement = (await ouvrir([], { permissions: ['agents:lire'] })).nativeElement;
    expect(page.textContent).toContain('Aucune publication ce mois-ci');
    expect(page.textContent).not.toContain('Créer une publication');
  });

  it('lundi() rend le lundi de la semaine', () => {
    expect(lundi(new Date(2026, 11, 27)).getDate()).toBe(21);  // dimanche 27 → lundi 21
    expect(lundi(new Date(2026, 11, 21)).getDate()).toBe(21);
  });
});
