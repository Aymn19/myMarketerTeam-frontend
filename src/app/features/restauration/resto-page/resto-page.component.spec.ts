import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { EtatSauvegardes, SuiviRestauration } from '../../../core/api/modeles';
import { Session } from '../../../core/api/session';
import { profil } from '../../../testing/profil';
import { RestoPageComponent, frequence, noteSuivi, taille } from './resto-page.component';

const attendre = () => new Promise(r => setTimeout(r));
/** Espaces insécables du format français ramenés à des espaces simples. */
const plat = (t: string | null | undefined) => (t ?? '').replace(/[\u202f\u00a0]/g, ' ');

function suivi(p: Partial<SuiviRestauration> = {}): SuiviRestauration {
  return { id: 'r1', lot_id: 'l1', lot_du: '2026-12-02T02:00:00Z', statut: 'terminee', demandee_le: '2026-12-03T10:00:00Z',
    motif: null, lancee_le: '2026-12-03T10:00:00Z', terminee_le: '2026-12-03T10:05:00Z', bilan: { lignes: 15870, fichiers: 260 }, erreur: null, ...p };
}

function etat(p: Partial<EtatSauvegardes> = {}): EtatSauvegardes {
  return { offre: 'premium', mode: 'libre_service', periode_heures: 24,
    points: [{ id: 'l2', date: '2026-12-22T02:00:00Z', lignes: 18240, fichiers: 312, octets: 1_430_000_000 }],
    restaurations: [suivi()], ...p };
}

describe('Restauration', () => {
  let serveur: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [RestoPageComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    serveur = TestBed.inject(HttpTestingController);
  });

  async function ouvrir(e: EtatSauvegardes, offre: 'free' | 'standard' | 'premium' = 'premium') {
    TestBed.inject(Session).profil.set(profil({ offre_choisie: offre }));
    const fixture = TestBed.createComponent(RestoPageComponent);
    serveur.expectOne('/v1/sauvegardes').flush(e);
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('textes : taille, fréquence, bilan, refus', () => {
    expect(plat(taille(1_430_000_000))).toBe('1 430 Mo');
    expect(plat(taille(200))).toBe('moins de 1 Mo');
    expect(plat(frequence(24))).toBe('Toutes les 24 heures');
    expect(plat(frequence(1))).toBe('Toutes les heures');
    expect(plat(noteSuivi(suivi()))).toBe('Bilan : 15 870 lignes et 260 fichiers restaurés.');
    expect(plat(noteSuivi(suivi({ statut: 'refusee', motif: 'Doublon' })))).toBe('Motif : Doublon');
    expect(plat(noteSuivi(suivi({ statut: 'echec', erreur: 'Lot illisible' })))).toBe('Lot illisible');
  });

  it('Premium : restaure un point après confirmation', async () => {
    const fixture = await ouvrir(etat());
    const page: HTMLElement = fixture.nativeElement;
    expect(plat(page.textContent)).toContain('En libre-service');
    expect(plat(page.textContent)).toContain('Toutes les 24 heures');
    expect(plat(page.textContent)).toContain('18 240');
    expect(plat(page.textContent)).toContain('1 430 Mo');
    expect(plat(page.textContent)).toContain('Terminée');
    fixture.componentInstance.ouvrir(etat().points[0]);
    fixture.detectChanges();
    expect(plat(page.textContent)).toContain('conversations, documents et publications');
    const envoi = fixture.componentInstance.confirmer();
    const req = serveur.expectOne(r => r.method === 'POST' && r.url === '/v1/sauvegardes/restaurations');
    expect(req.request.body).toEqual({ lot_id: 'l2' });
    req.flush(suivi({ id: 'r2', lot_id: 'l2', statut: 'lancee', terminee_le: null, bilan: null }));
    await attendre();
    serveur.expectOne('/v1/sauvegardes').flush(etat({ restaurations: [suivi({ id: 'r2', statut: 'lancee', terminee_le: null, bilan: null })] }));
    await envoi;
    fixture.detectChanges();
    expect(plat(page.textContent)).toContain('Restauration en cours.');
    expect(fixture.componentInstance.occupe()).toBe(true);
    fixture.destroy();
  });

  it('Standard : la restauration se demande', async () => {
    const fixture = await ouvrir(etat({ offre: 'standard', mode: 'sur_demande', restaurations: [] }), 'standard');
    expect(fixture.componentInstance.geste()).toBe('Demander la restauration');
    expect(plat((fixture.nativeElement as HTMLElement).textContent)).toContain('La plateforme vérifie votre demande');
  });

  it('Free : non incluse', async () => {
    const page: HTMLElement = (await ouvrir(etat({ offre: 'free', mode: 'non_prevue', points: [], restaurations: [] }), 'free')).nativeElement;
    expect(plat(page.textContent)).toContain('Non incluse dans votre offre');
    expect(plat(page.textContent)).not.toContain('Points de restauration');
    expect(plat(page.textContent)).not.toContain('Voir les offres');
  });

  it('sans sauvegardes:restaurer : rien n\'est demandé au serveur', async () => {
    TestBed.inject(Session).profil.set(profil({ role_systeme: 'collaborateur', permissions: ['agents:lire'] }));
    const fixture = TestBed.createComponent(RestoPageComponent);
    await fixture.whenStable();
    fixture.detectChanges();
    serveur.expectNone('/v1/sauvegardes');
    expect(plat((fixture.nativeElement as HTMLElement).textContent)).toContain('Seul l\'administrateur de l\'entreprise');
  });
});
