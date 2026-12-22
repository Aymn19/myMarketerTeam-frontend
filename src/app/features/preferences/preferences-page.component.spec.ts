import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Preferences } from '../../core/api/modeles';
import { PreferencesPageComponent } from './preferences-page.component';

const PREFS: Preferences = { lecture_auto: false, vitesse_voix: 1, langue_voix: 'fr', mode_dialogue: 'standard' };

describe('Préférences', () => {
  let serveur: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [PreferencesPageComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    serveur = TestBed.inject(HttpTestingController);
  });

  async function ouvrir() {
    const fixture = TestBed.createComponent(PreferencesPageComponent);
    serveur.expectOne('/v1/moi/preferences').flush(PREFS);
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('enregistre le mode synthétique', async () => {
    const fixture = await ouvrir();
    fixture.componentInstance.modifier({ mode_dialogue: 'synthetique' });
    const req = serveur.expectOne('/v1/moi/preferences');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ ...PREFS, mode_dialogue: 'synthetique' });
    req.flush({ ...PREFS, mode_dialogue: 'synthetique' });
    await fixture.whenStable();
    expect(fixture.componentInstance.message()).toBe('Vos préférences sont enregistrées.');
    expect(fixture.componentInstance.mode()).toBe('synthetique');
  });

  it('revient à la valeur précédente si le serveur refuse', async () => {
    const fixture = await ouvrir();
    fixture.componentInstance.modifier({ vitesse_voix: 1.5 });
    expect(fixture.componentInstance.vitesse()).toBe('× 1,5');
    serveur.expectOne('/v1/moi/preferences').flush({ erreur: { code: 'validation', message: 'Vitesse invalide' } },
      { status: 422, statusText: 'Unprocessable' });
    await fixture.whenStable();
    expect(fixture.componentInstance.vitesse()).toBe('normale');
    expect(fixture.componentInstance.erreur()).toBe('Vitesse invalide');
  });

  it('active la lecture automatique', async () => {
    const fixture = await ouvrir();
    fixture.componentInstance.basculerLecture();
    const req = serveur.expectOne('/v1/moi/preferences');
    expect(req.request.body.lecture_auto).toBe(true);
    req.flush({ ...PREFS, lecture_auto: true });
    await fixture.whenStable();
    expect(fixture.componentInstance.prefs().lecture_auto).toBe(true);
  });
});
