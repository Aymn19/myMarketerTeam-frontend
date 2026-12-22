import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LimitesOffre } from '../../../core/api/modeles';
import { Session } from '../../../core/api/session';
import { profil } from '../../../testing/profil';
import { publication } from '../../../testing/publication';
import { ConsoPageComponent, niveau, part } from './conso-page.component';

const attendre = () => new Promise(r => setTimeout(r));
/** Espaces insécables du format français ramenés à des espaces simples. */
const plat = (t: string | null | undefined) => (t ?? '').replace(/[\u202f\u00a0]/g, ' ');

function offre(p: Partial<LimitesOffre> = {}): LimitesOffre {
  return { offre: 'premium', agents: null, jetons_par_mois: null, jetons_utilises: 0, publications_par_semaine: null,
    plateformes_sociales: ['facebook', 'tiktok'], ...p };
}

describe('Consommation', () => {
  let serveur: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ConsoPageComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    serveur = TestBed.inject(HttpTestingController);
  });

  async function ouvrir(o: LimitesOffre, limitePdf: number | null, publications?: ReturnType<typeof publication>[]) {
    TestBed.inject(Session).profil.set(profil({ offre_choisie: o.offre }));
    const fixture = TestBed.createComponent(ConsoPageComponent);
    serveur.expectOne('/v1/entreprise/offre').flush(o);
    serveur.expectOne('/v1/images/limites').flush({ creations: { utilisees: 3, limite: 10 }, modifications: { utilisees: 0, limite: 20 } });
    serveur.expectOne('/v1/documents').flush({ documents: [], quota: { offre: o.offre, limite: limitePdf, utilises: 7, offre_superieure: null } });
    await attendre();
    if (publications) {
      serveur.expectOne(r => r.url.startsWith('/v1/publications')).flush(publications);
      await attendre();
    }
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('calcule la part et le niveau de la jauge', () => {
    expect(part(276_000, 300_000)).toBe(92);
    expect(part(400, 300)).toBe(100);
    expect(niveau(64)).toBe('normal');
    expect(niveau(92)).toBe('presque');
    expect(niveau(100)).toBe('atteint');
  });

  it('Premium : sans limite, images du jour, PDF sans limite', async () => {
    const page = await ouvrir(offre(), null);
    expect(plat(page.textContent)).toContain('Sans limite');
    expect(plat(page.textContent)).toContain('3 sur 10');
    expect(plat(page.textContent)).toContain('7 créations restantes pour vous aujourd\'hui');
    expect(plat(page.textContent)).toContain('Votre offre ne fixe pas de limite.');
    expect(plat(page.textContent)).not.toContain('Publications par semaine');
    expect(plat(page.textContent)).not.toContain('Comparer les offres');
  });

  it('Standard : PDF du mois', async () => {
    const page = await ouvrir(offre({ offre: 'standard' }), 10);
    expect(plat(page.textContent)).toContain('7 sur 10');
    expect(plat(page.textContent)).toContain('3 PDF restants ce mois-ci');
  });

  it('Free : jauge en alerte, documents en texte, publications de la semaine comptées', async () => {
    const page = await ouvrir(
      offre({ offre: 'free', jetons_par_mois: 300_000, jetons_utilises: 276_000, publications_par_semaine: 1, plateformes_sociales: ['facebook'] }),
      0,
      [publication({ id: 'a', etat: 'planifiee' }), publication({ id: 'b', etat: 'brouillon' })],
    );
    expect(plat(page.textContent)).toContain('Il vous reste 8 % de vos jetons d\'IA du mois.');
    expect(plat(page.textContent)).toContain('276 000 jetons utilisés sur 300 000.');
    expect(plat(page.textContent)).toContain('En texte');
    expect(plat(page.textContent)).toContain('1 sur 1');
    expect(plat(page.textContent)).toContain('Limite de votre offre atteinte cette semaine');
    expect(plat(page.textContent)).toContain('TikTok : non inclus dans votre offre');
  });

  it('offre illisible : état d\'erreur', async () => {
    TestBed.inject(Session).profil.set(profil());
    const fixture = TestBed.createComponent(ConsoPageComponent);
    const panne = { erreur: { code: 'interne', message: 'Service indisponible' } };
    serveur.expectOne('/v1/entreprise/offre').flush(panne, { status: 500, statusText: 'Erreur' });
    serveur.expectOne('/v1/images/limites').flush(panne, { status: 500, statusText: 'Erreur' });
    serveur.expectOne('/v1/documents').flush(panne, { status: 500, statusText: 'Erreur' });
    await attendre();
    serveur.expectOne('/v1/entreprise/offre').flush(panne, { status: 500, statusText: 'Erreur' });
    await attendre();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(plat((fixture.nativeElement as HTMLElement).textContent)).toContain('La consommation n\'a pas pu être chargée.');
  });
});
