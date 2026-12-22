import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MembreEquipe, Offre } from '../../core/api/modeles';
import { Session } from '../../core/api/session';
import { profil } from '../../testing/profil';
import { AgentsPageComponent, offreRequise, statutAgent } from './agents-page.component';

function membre(agent: string, disponible: boolean, raison: string | null = null): MembreEquipe {
  return { agent, role: 'Rôle : texte du serveur', disponible, raison, prenom: null, couleur: null };
}

describe('Agents', () => {
  let serveur: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AgentsPageComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    serveur = TestBed.inject(HttpTestingController);
  });

  async function ouvrir(offre: Offre, agents: MembreEquipe[], permissions?: string[]) {
    TestBed.inject(Session).profil.set(profil({ offre_choisie: offre, ...(permissions ? { permissions } : {}) }));
    const fixture = TestBed.createComponent(AgentsPageComponent);
    serveur.expectOne('/v1/equipe').flush({ agents, outils: [], membres: [], canaux_ouverts: [] });
    serveur.expectOne('/v1/agents').flush([
      { code: 'superviseur', libelle: 'Superviseur', disponible: true, modele: 'x', prenom: 'Léo', titre: 'Superviseur', couleur: null, inclus_offre: true },
    ]);
    await new Promise(r => setTimeout(r));
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('statut tiré de /equipe, jamais la raison brute', () => {
    expect(statutAgent(membre('a', true))).toBe('actif');
    expect(statutAgent(membre('a', false, 'hors offre free'))).toBe('hors_offre');
    expect(statutAgent(membre('a', false, 'pas encore disponible (lot 2)'))).toBe('bientot');
    expect(offreRequise('stratege', 'free')).toBe('standard');
    expect(offreRequise('coordinateur', 'free')).toBe('premium');
    expect(offreRequise('stratege', 'standard')).toBe('premium');
  });

  it('Free : actifs, non inclus avec l’offre qui les débloque, routeur caché', async () => {
    const page = await ouvrir('free', [
      membre('superviseur', true), membre('routeur', true), membre('stratege', false, 'hors offre free'),
      membre('coordinateur', false, 'hors offre free'),
    ]);
    expect(page.textContent).toContain('Votre offre : Free');
    expect(page.textContent).toContain('1 agent actif, 1 disponible en Standard, 1 réservé au Premium');
    expect(page.textContent).toContain('Léo, superviseur');
    expect(page.textContent).toContain('Écrire à Léo');
    expect(page.textContent).toContain('Disponible avec l\'offre Standard');
    expect(page.textContent).toContain('Disponible avec l\'offre Premium');
    expect(page.textContent).not.toContain('hors offre');
    expect(page.textContent).not.toContain('Routeur');
  });

  it('Premium : pas de groupe « Non inclus », les agents à venir à part ; lecteur sans « Écrire »', async () => {
    const page = await ouvrir('premium', [membre('superviseur', true), membre('video', false, 'pas encore disponible')], ['agents:lire']);
    expect(page.textContent).not.toContain('Non inclus dans votre offre');
    expect(page.textContent).toContain('Bientôt disponibles');
    expect(page.textContent).toContain('Crée des vidéos courtes.');
    expect(page.textContent).not.toContain('Écrire à');
  });
});
