import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CharteLogo } from '../../../core/api/modeles';
import { Session } from '../../../core/api/session';
import { charteLogo, creation } from '../../../testing/entreprise';
import { profil } from '../../../testing/profil';
import { CharteLogoPageComponent, vueDe } from './charte-logo-page.component';

const LOGOS = [
  { id: 'la', direction: 'A' as const, statut: 'propose' as const, controle: 'conforme' as const, selectionnable: true, url: '/a.png' },
  { id: 'lb', direction: 'B' as const, statut: 'propose' as const, controle: 'en_attente_controle' as const, selectionnable: true, url: '/b.png' },
];

describe('Logo et charte', () => {
  let serveur: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CharteLogoPageComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    serveur = TestBed.inject(HttpTestingController);
  });

  async function ouvrir(etat: CharteLogo, offre: 'free' | 'premium' = 'premium') {
    TestBed.inject(Session).profil.set(profil({ offre_choisie: offre }));
    const fixture = TestBed.createComponent(CharteLogoPageComponent);
    serveur.expectOne('/v1/charte-logo').flush(etat);
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('choisit la vue d’après l’état du serveur', () => {
    expect(vueDe(null)).toBe('aucune');
    expect(vueDe(creation({ etape: 'collecte', actions: ['repondre'] }))).toBe('collecte');
    expect(vueDe(creation({ au_travail: true, actions: ['abandonner'] }))).toBe('travail');
    expect(vueDe(creation({ attente: 'Le service qui crée les images', actions: ['ignorer'] }))).toBe('attente');
    expect(vueDe(creation({ actions: ['reessayer', 'abandonner'] }))).toBe('echec');
    expect(vueDe(creation({ etat: 'abandonnee', actions: ['reprendre'] }))).toBe('arretee');
    expect(vueDe(creation({ etape: 'choix_logo' }))).toBe('logos');
  });

  it('première charte : couleurs, polices, et seuls les gestes permis', async () => {
    const fixture = await ouvrir(charteLogo(creation()));
    const page: HTMLElement = fixture.nativeElement;
    expect(page.textContent).toContain('Charte, première version');
    expect(page.textContent).toContain('#1F6F5C');
    expect(page.textContent).toContain('Montserrat pour les titres');
    expect(page.textContent).toContain('Passer aux logos');
    expect(page.textContent).toContain('5 corrections restantes');
    expect(page.textContent).not.toContain('Valider la charte');
    fixture.componentInstance.ecrire('corriger_charte', 'Un vert plus clair');
    void fixture.componentInstance.envoyerTexte('corriger_charte');
    const req = serveur.expectOne('/v1/charte-logo/actions');
    expect(req.request.body).toEqual({ action: 'corriger_charte', tour: 3, texte: 'Un vert plus clair' });
    req.flush(charteLogo(creation({ au_travail: true, actions: ['abandonner'] })));
  });

  it('pistes de logo : le choix part avec l’identifiant de la piste', async () => {
    const fixture = await ouvrir(charteLogo(creation({ etape: 'choix_logo', actions: ['choisir_logo', 'deposer_logo', 'abandonner'], logos: LOGOS })));
    const page: HTMLElement = fixture.nativeElement;
    expect(page.textContent).toContain('Choisissez une piste de logo');
    expect(page.textContent).toContain('Contrôle en cours');
    expect(page.textContent).toContain('Vous avez déjà un logo ?');
    fixture.componentInstance.choix.set('lb');
    void fixture.componentInstance.garderLogo();
    expect(serveur.expectOne('/v1/charte-logo/actions').request.body).toEqual({ action: 'choisir_logo', tour: 3, logo_id: 'lb' });
  });

  it('service indisponible : message lisible et gestes de secours', async () => {
    const page: HTMLElement = (await ouvrir(charteLogo(creation({
      attente: 'Le service qui crée les images', actions: ['ignorer', 'deposer_logo', 'abandonner'],
    })))).nativeElement;
    expect(page.textContent).toContain('Le service qui crée les images ne répond pas pour le moment.');
    expect(page.textContent).toContain('Garder la version précédente');
    expect(page.textContent).toContain('Déposer mon logo');
    expect(page.textContent).not.toContain('Réessayer');
  });

  it('charte finale validée en Free : à l’écran, sans PDF', async () => {
    const fin = creation({ etape: 'validee', etat: 'validee', actions: [], logo_id: 'la', logos: [{ ...LOGOS[0], statut: 'retenu' }] });
    fin.versions[0].statut = 'validee';
    const page: HTMLElement = (await ouvrir(charteLogo(fin, { possible: false }), 'free')).nativeElement;
    expect(page.textContent).toContain('Votre charte est prête');
    expect(page.textContent).toContain('Dans l\'offre Free, la charte se consulte sur la plateforme.');
    expect(page.textContent).not.toContain('Télécharger le PDF');
    expect(page.querySelector('img[alt="Logo retenu"]')).not.toBeNull();
  });

  it('pas encore lancée : « Commencer », ou la raison du serveur', async () => {
    let page: HTMLElement = (await ouvrir(charteLogo(null))).nativeElement;
    expect(page.textContent).toContain('Commencer avec');
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [CharteLogoPageComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    serveur = TestBed.inject(HttpTestingController);
    page = (await ouvrir(charteLogo(null, { possible: false, raison: 'Validez d\'abord le résumé du questionnaire d\'accueil' }))).nativeElement;
    expect(page.textContent).toContain('Validez d\'abord le résumé du questionnaire d\'accueil');
    expect(page.textContent).not.toContain('Commencer avec');
  });

  it('en lecture seule, aucun geste même si le serveur en propose', async () => {
    TestBed.inject(Session).profil.set(profil({ role_systeme: 'collaborateur', titre: 'analyste', permissions: ['agents:lire', 'agents:utiliser'] }));
    const fixture = TestBed.createComponent(CharteLogoPageComponent);
    serveur.expectOne('/v1/charte-logo').flush(charteLogo(creation()));
    await fixture.whenStable();
    fixture.detectChanges();
    const page: HTMLElement = fixture.nativeElement;
    expect(page.textContent).toContain('Montserrat pour les titres');
    expect(page.textContent).not.toContain('Passer aux logos');
    expect(page.textContent).not.toContain('Demander la correction');
    expect(page.textContent).not.toContain('Déposer mon logo');
    expect(page.textContent).toContain('Seul l\'administrateur de l\'entreprise crée et valide');
  });
});
