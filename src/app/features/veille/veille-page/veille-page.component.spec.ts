import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { VeillePageComponent } from './veille-page.component';

describe('Écran Veille', () => {
  let serveur: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [VeillePageComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    serveur = TestBed.inject(HttpTestingController);
  });

  async function ouvrir() {
    const fixture = TestBed.createComponent(VeillePageComponent);
    serveur.expectOne('/v1/veille/planning').flush({ frequence: 'hebdomadaire', jour: 3, actif: true, prochaine: '2026-12-23' });
    serveur.expectOne('/v1/veille/abonnements').flush([
      { id: 'a1', agent: 'stratege', intitule: 'Prix des bûches', type_sujet: 'prix', entites: ['Alpha'],
        pays: 'TN', derniere_couverture: null, actif: true },
    ]);
    serveur.expectOne('/v1/veille/bulletins?limite=30').flush([
      { id: 'b1', id_veille: 'VE-1', destinataire: 'stratege', cree_le: '2026-12-16T08:00:00Z', lu_le: null,
        livraison: { resume: 'Alpha vend sa bûche 45 TND.', a_confirmer: ['f1'] },
        fiches: [{ id: 'f1', fait: 'Bûche praliné : 45 TND', source: { url: 'https://alpha.tn', editeur: 'alpha.tn' } }] },
    ]);
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('montre le jour de passage dans le semainier et la cadence en clair', async () => {
    const fixture = await ouvrir();
    const page: HTMLElement = fixture.nativeElement;
    const jours = page.querySelectorAll('.day');
    expect(jours.length).toBe(7);
    expect(jours[2].classList).toContain('on');
    expect(page.querySelectorAll('.day.on').length).toBe(1);
    expect(page.textContent).toContain('Sam fait le tour de vos sujets chaque mercredi.');
    expect(page.textContent).toContain('Prix des bûches');
    expect(page.querySelector('.count')?.textContent?.trim()).toBe('1');
  });

  it('enregistre un nouveau jour de passage', async () => {
    const fixture = await ouvrir();
    fixture.componentInstance.choisirJour(1);  // lundi (boutons désactivés : offre gratuite par défaut)
    const req = serveur.expectOne('/v1/veille/planning');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ frequence: 'hebdomadaire', jour: 1, actif: true });
    req.flush({ frequence: 'hebdomadaire', jour: 1, actif: true, prochaine: '2026-12-21' });
  });

  it('affiche les bulletins avec les faits à confirmer et leurs sources', async () => {
    const fixture = await ouvrir();
    fixture.componentInstance.onglet.set('bulletins');
    fixture.detectChanges();
    const page: HTMLElement = fixture.nativeElement;
    expect(page.querySelector('.summary')?.textContent).toContain('45 TND');
    expect(page.querySelector('.tbc')?.textContent).toContain('à confirmer');
    expect(page.querySelector('.facts a')?.getAttribute('href')).toBe('https://alpha.tn');
    expect(page.querySelector('.bulletin')?.classList).toContain('unread');
  });
});
