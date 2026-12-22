import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Session } from '../../../core/api/session';
import { libelleCreneau } from '../../../core/libelles';
import { profil } from '../../../testing/profil';
import { OFFRE_FREE, OFFRE_PREMIUM } from '../../../testing/publication';
import { CreneauxComponent } from './creneaux.component';

const ETAT = {
  en_vigueur: [
    { reseau: 'tiktok', creneaux: [{ jours: [3], heure: '18:00' }], origine: 'defaut', prochain: null },
    { reseau: 'facebook', creneaux: [{ jours: [1], heure: '18:30' }, { jours: [5], heure: '10:00' }], origine: 'strategie', prochain: null },
  ],
  propositions: [
    { id: 'c1', reseau: 'tiktok', creneaux: [{ jours: [3, 6], heure: '18:00' }], statut: 'propose', source: 'agent',
      propose_par: 'stratege', valide_le: null, cree_le: '2026-12-21T10:00:00Z' },
  ],
};

describe('Créneaux de publication', () => {
  let serveur: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CreneauxComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    serveur = TestBed.inject(HttpTestingController);
  });

  async function ouvrir(o: { offre?: object; permissions?: string[] } = {}) {
    TestBed.inject(Session).profil.set(profil(o.permissions ? { permissions: o.permissions } : {}));
    const fixture = TestBed.createComponent(CreneauxComponent);
    serveur.expectOne('/v1/entreprise/offre').flush(o.offre ?? OFFRE_PREMIUM);
    serveur.expectOne('/v1/publications/creneaux').flush(ETAT);
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('jours numérotés de 0 (lundi) à 6 (dimanche)', () => {
    expect(libelleCreneau({ jours: [3, 6], heure: '18:00' })).toBe('Jeudi et dimanche, 18:00');
    expect(libelleCreneau({ jours: [0, 1, 2, 3, 4, 5, 6], heure: '10:00' })).toBe('Chaque jour, 10:00');
  });

  it('créneaux en vigueur et proposition à accepter', async () => {
    const fixture = await ouvrir();
    const page: HTMLElement = fixture.nativeElement;
    expect(page.textContent).toContain('Mardi, 18:30');
    expect(page.textContent).toContain('proposés par l’équipe');
    expect(page.textContent).toContain('Jeudi et dimanche, 18:00');
    const accepter = [...page.querySelectorAll<HTMLButtonElement>('button')].find(b => b.textContent?.trim() === 'Accepter')!;
    accepter.click();
    const req = serveur.expectOne('/v1/publications/creneaux/c1/decision');
    expect(req.request.body).toEqual({ decision: 'valider' });
    req.flush({ ...ETAT.propositions[0], statut: 'valide' });
    await fixture.whenStable();
    serveur.expectOne('/v1/publications/creneaux').flush({ ...ETAT, propositions: [] });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(page.textContent).toContain('Acceptée');
    expect(page.textContent).toContain('Les créneaux sont enregistrés.');
  });

  it('saisie manuelle : plusieurs créneaux, jours envoyés de 0 à 6', async () => {
    const fixture = await ouvrir();
    const c = fixture.componentInstance;
    c.ouvrir('facebook');
    expect(c.lignes().length).toBe(2);
    c.ajouter();
    c.basculerJour(2, 6);
    c.regler(2, '09:00');
    c.enregistrer();
    const req = serveur.expectOne('/v1/publications/creneaux');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ reseau: 'facebook', creneaux: [
      { jours: [1], heure: '18:30' }, { jours: [5], heure: '10:00' }, { jours: [6], heure: '09:00' }] });
  });

  it('sans le droit de valider : lecture seule', async () => {
    const page: HTMLElement = (await ouvrir({ permissions: ['agents:lire'] })).nativeElement;
    expect(page.textContent).toContain('En attente d\'un responsable');
    expect(page.textContent).not.toContain('Modifier');
  });

  it('Free : Facebook seulement', async () => {
    const page: HTMLElement = (await ouvrir({ offre: OFFRE_FREE })).nativeElement;
    expect([...page.querySelectorAll('.reseaux h2')].map(h => h.textContent)).toEqual(['Facebook']);
    expect(page.textContent).not.toContain('Jeudi et dimanche');
  });
});
