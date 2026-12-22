import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { ActionTerrain, PlanTerrain } from '../../../core/api/modeles';
import { Session } from '../../../core/api/session';
import { CompteurPlans } from '../../../core/services/compteur-plans.service';
import { profil } from '../../../testing/profil';
import { PlansPageComponent, actionsFaites, enteteRetour, planParDefaut } from './plans-page.component';

const attendre = () => new Promise(r => setTimeout(r));
const plat = (t: string | null | undefined) => (t ?? '').replace(/[\u202f\u00a0]/g, ' ');

function action(p: Partial<ActionTerrain> = {}): ActionTerrain {
  return { id: 'a1', rang: 1, titre: 'Visiter les salles', description: 'Laisser des modèles.', canal: 'Visite', responsable: 'Yann',
    echeance: '2026-12-20', statut: 'en_cours', avancement: 60, en_retard: true, relances: 2,
    retours: [{ le: '2026-12-21T09:00:00Z', auteur: 'coordinateur', texte: 'Où en êtes-vous ?', statut: 'en_cours', avancement: 60 }], ...p };
}

function plan(p: Partial<PlanTerrain> = {}): PlanTerrain {
  return { id: 'p1', titre: 'Cartes à Brazzaville', objectif: 'Rencontrer les salles.', statut: 'actif',
    cree_le: '2026-12-07T10:00:00Z', lance_le: '2026-12-08T10:00:00Z',
    actions: [action(), action({ id: 'a2', rang: 2, titre: 'Lister les salles', statut: 'faite', avancement: 100, en_retard: false, retours: [] })], ...p };
}

describe('Plans terrain', () => {
  let serveur: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [PlansPageComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    serveur = TestBed.inject(HttpTestingController);
  });

  async function ouvrir(plans: PlanTerrain[], p = profil()) {
    TestBed.inject(Session).profil.set(p);
    const fixture = TestBed.createComponent(PlansPageComponent);
    serveur.expectOne('/v1/terrain/plans').flush(plans);
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('textes : plan par défaut, retours, actions faites', () => {
    const propose = plan({ id: 'p2', statut: 'propose' });
    expect(planParDefaut([plan({ statut: 'termine' }), propose])?.id).toBe('p2');
    expect(planParDefaut([])).toBeNull();
    expect(plat(enteteRetour(action().retours[0]))).toBe('21 déc. · Coordinateur de l’équipe · En cours, 60 %');
    expect(plat(enteteRetour({ le: '2026-12-18T09:00:00Z', auteur: 'utilisateur', texte: '', statut: 'faite', avancement: 100 }))).toBe('18 déc. · Vous · Faite, 100 %');
    expect(actionsFaites(plan({ actions: [action(), action({ id: 'x', statut: 'faite' }), action({ id: 'y', statut: 'abandonnee' })] })))
      .toEqual({ faites: 1, total: 2 });
  });

  it('hors Premium : la page montre le verrou sans appeler le serveur', () => {
    TestBed.inject(Session).profil.set(profil({ offre_choisie: 'standard' }));
    const fixture = TestBed.createComponent(PlansPageComponent);
    fixture.detectChanges();
    serveur.expectNone('/v1/terrain/plans');
    const page: HTMLElement = fixture.nativeElement;
    expect(page.textContent).toContain('Non inclus dans votre offre');
    expect(page.textContent).toContain('Disponible avec l\'offre Premium.');
  });

  it('montre le plan actif, ses actions et les retours dépliés', async () => {
    const fixture = await ouvrir([plan({ id: 'p2', statut: 'propose', lance_le: null }), plan()]);
    const page: HTMLElement = fixture.nativeElement;
    expect(fixture.componentInstance.choisi()?.id).toBe('p1');
    expect(TestBed.inject(CompteurPlans).nombre()).toBe(1);
    expect(plat(page.textContent)).toContain('Actions faites : 1 sur 2');
    expect(page.textContent).toContain('En retard');
    expect(page.textContent).toContain('Relances : 2');
    // Ordre par rang : « Visiter » (rang 1) avant « Lister » (rang 2).
    const titres = [...page.querySelectorAll('.action h3')].map(h => h.textContent);
    expect(titres[0]).toContain('Visiter les salles');
    expect(page.textContent).toContain('Voir les retours (1)');
    fixture.componentInstance.basculerRetours(action());
    fixture.detectChanges();
    expect(page.textContent).toContain('Où en êtes-vous ?');
    expect(page.textContent).toContain('Masquer les retours');
  });

  it('lance un plan proposé, puis met le badge du menu à jour', async () => {
    const propose = plan({ id: 'p2', statut: 'propose', lance_le: null });
    const fixture = await ouvrir([propose]);
    const page: HTMLElement = fixture.nativeElement;
    expect(page.textContent).toContain('Lancer le plan');
    // Plan proposé : pas encore de retour possible.
    expect(page.textContent).not.toContain('Donner un retour');
    const envoi = fixture.componentInstance.lancer(propose);
    const req = serveur.expectOne('/v1/terrain/plans/p2/decision');
    expect(req.request.body).toEqual({ decision: 'lancer' });
    req.flush({ ...propose, statut: 'actif', lance_le: '2026-12-22T10:00:00Z' });
    await envoi;
    fixture.detectChanges();
    expect(TestBed.inject(CompteurPlans).nombre()).toBe(0);
    expect(page.textContent).toContain('Le plan est lancé.');
    expect(page.textContent).toContain('Donner un retour');
  });

  it('envoie un retour ; 100 % vaut « Faite »', async () => {
    const fixture = await ouvrir([plan()]);
    const c = fixture.componentInstance;
    c.ouvrirRetour(action());
    c.changerAvancement(100);
    expect(c.statut).toBe('faite');
    c.texte = '  Toutes les salles sont vues. ';
    const envoi = c.envoyerRetour();
    const req = serveur.expectOne('/v1/terrain/actions/a1/retour');
    expect(req.request.body).toEqual({ statut: 'faite', avancement: 100, texte: 'Toutes les salles sont vues.' });
    req.flush(action({ statut: 'faite', avancement: 100, en_retard: false }));
    await envoi;
    serveur.expectOne('/v1/terrain/plans').flush([plan({ statut: 'termine' })]);
    await attendre();
    fixture.detectChanges();
    expect(c.retour()).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Votre retour est enregistré.');
  });

  it('action bloquée : la difficulté part au coordinateur et ouvre la conversation', async () => {
    const fixture = await ouvrir([plan()]);
    const c = fixture.componentInstance;
    const naviguer = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    c.ouvrirRetour(action());
    c.changerStatut('bloquee');
    c.texte = 'Les salles refusent les dépôts.';
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Demander de l\'aide');
    const envoi = c.demanderAide();
    const req = serveur.expectOne('/v1/terrain/actions/a1/difficulte');
    expect(req.request.body).toEqual({ texte: 'Les salles refusent les dépôts.' });
    req.flush({ id: 'm1', conversation_id: 'conv9' });
    await envoi;
    expect(naviguer).toHaveBeenCalledWith(['/conversation', 'conv9']);
  });

  it('lecteur : pas de bouton Lancer ni Donner un retour', async () => {
    const lecteur = profil({ role_systeme: 'collaborateur', titre: 'lecteur', permissions: ['agents:lire'] });
    const fixture = await ouvrir([plan(), plan({ id: 'p2', statut: 'propose' })], lecteur);
    const page: HTMLElement = fixture.nativeElement;
    expect(page.textContent).toContain('Votre accès permet de lire les plans');
    expect(page.textContent).not.toContain('Donner un retour');
    fixture.componentInstance.choisir(plan({ id: 'p2', statut: 'propose' }));
    fixture.detectChanges();
    expect(page.textContent).not.toContain('Lancer le plan');
  });

  it('erreur et liste vide', async () => {
    TestBed.inject(Session).profil.set(profil());
    const fixture = TestBed.createComponent(PlansPageComponent);
    serveur.expectOne('/v1/terrain/plans').flush({ erreur: { code: 'interne', message: 'Service indisponible.' } }, { status: 500, statusText: 'Erreur' });
    await fixture.whenStable();
    fixture.detectChanges();
    const page: HTMLElement = fixture.nativeElement;
    expect(page.textContent).toContain('Service indisponible.');
    expect(page.textContent).toContain('Les plans n\'ont pas pu être chargés.');
    void fixture.componentInstance.charger();
    serveur.expectOne('/v1/terrain/plans').flush([]);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(page.textContent).toContain('Aucun plan pour le moment');
  });
});
