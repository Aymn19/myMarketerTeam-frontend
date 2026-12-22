import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BaseConnaissance, ConnaissanceAjoutee, ElementBase } from '../../../core/api/modeles';
import { Session } from '../../../core/api/session';
import { profil } from '../../../testing/profil';
import { ConnaissancesPageComponent, blocsResume, infosElement, preuve, valeurSaisie } from './connaissances-page.component';

const attendre = () => new Promise(r => setTimeout(r));

function element(p: Partial<ElementBase> = {}): ElementBase {
  return { id: 'e1', cle: 'delai', libelle: 'Délai de livraison', domaine: 'entreprise', valeur: { texte: 'Selon la quantité.' },
    texte: 'Selon la quantité.', source: 'discussion', statut: 'incomplete', date: '2026-12-09T10:00:00Z', preuve: null, ...p };
}

function base(p: Partial<BaseConnaissance> = {}): BaseConnaissance {
  const resume = { version: 3, texte: 'Atelier fait des cartes.\n\n- Nom : Atelier', date: '2026-12-21T10:00:00Z', valide: false,
    structure: { synthese: ['Atelier crée des cartes d’invitation à Brazzaville.'],
      fiche: [{ element: 'Nom', valeur: 'Atelier', statut: 'validee' as const }, { element: 'Ton de communication', valeur: 'Chaleureux', statut: 'incomplete' as const }],
      a_confirmer: ['Budget moyen'] } };
  return {
    resume, versions: [resume, { ...resume, version: 2, date: '2026-12-10T10:00:00Z', structure: null, texte: 'Ancienne version.', valide: true }],
    elements: [element(), element({ id: 'e2', cle: 'budget', libelle: 'Budget moyen', statut: 'inconnue', texte: 'non renseigné', valeur: null }),
      element({ id: 'e3', cle: 'vieux', libelle: 'Ancien', statut: 'remplacee' })],
    performances: [],
    propositions: [element({ id: 'p1', cle: 'canal', libelle: 'Canal préféré', statut: 'proposee', texte: 'Par message.',
      preuve: { message_id: 'm1', extrait: 'ils commandent par message' } })],
    phrase_fiabilite: 'Les éléments incomplets ne sont pas fiables.',
    ...p,
  };
}

const AJOUTS: ConnaissanceAjoutee[] = [
  { document_id: 'd1', titre: 'Tarifs des cartes', source: 'depot', statut: 'valide', modifie_le: '2026-12-15T10:00:00Z' },
  { document_id: 'd2', titre: 'Questions fréquentes', source: 'depot', statut: 'propose', modifie_le: '2026-12-19T10:00:00Z' },
];

describe('Base de connaissances', () => {
  let serveur: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ConnaissancesPageComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    serveur = TestBed.inject(HttpTestingController);
  });

  async function ouvrir(b = base(), p = profil()) {
    TestBed.inject(Session).profil.set(p);
    const fixture = TestBed.createComponent(ConnaissancesPageComponent);
    serveur.expectOne('/v1/connaissances').flush(AJOUTS);
    serveur.expectOne('/v1/connaissances/base').flush(b);
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('textes : infos, preuve, valeur envoyée, résumé sans structure', () => {
    expect(infosElement(element())).toBe('Entreprise · Conversation · 9 déc.');
    expect(infosElement(element({ statut: 'inconnue' }))).toBe('Entreprise');
    expect(preuve(element({ preuve: { extrait: 'par message' } }))).toBe('« par message »');
    expect(preuve(element({ preuve: { origine: 'creation_charte' } }))).toBe('Échanges de la création de la charte');
    expect(valeurSaisie({ texte: 'a' }, ' b ')).toEqual({ texte: 'b' });
    expect(valeurSaisie(['a'], 'b, c ,')).toEqual(['b', 'c']);
    expect(valeurSaisie(3, '4,5')).toBe(4.5);
    expect(valeurSaisie(null, ' Brazzaville ')).toBe('Brazzaville');
    expect(blocsResume('Un.\nDeux.\n\n- A\n- B')).toEqual([{ liste: false, lignes: ['Un.', 'Deux.'] }, { liste: true, lignes: ['A', 'B'] }]);
  });

  it('résumé : synthèse, fiche, version choisie', async () => {
    const fixture = await ouvrir();
    const page: HTMLElement = fixture.nativeElement;
    expect(page.textContent).toContain('Les éléments incomplets ne sont pas fiables.');
    expect(page.textContent).toContain('Non validé');
    expect(page.textContent).toContain('Atelier crée des cartes');
    expect(page.textContent).toContain('Ton de communication');
    expect(page.textContent).toContain('À confirmer');
    expect(page.textContent).toContain('Propositions (1)');
    fixture.componentInstance.version.set(2);
    fixture.detectChanges();
    expect(page.textContent).toContain('Ancienne version.');
    expect(page.textContent).toContain('Validé');
  });

  it('éléments : masque les remplacés, complète une valeur inconnue', async () => {
    const fixture = await ouvrir();
    const c = fixture.componentInstance;
    c.choisirOnglet('elements');
    fixture.detectChanges();
    const page: HTMLElement = fixture.nativeElement;
    expect(page.textContent).toContain('Délai de livraison');
    expect(page.textContent).toContain('Incomplète');
    expect(page.textContent).not.toContain('Ancien');
    expect(page.textContent).toContain('Renseigner');
    c.ouvrirModif(c.elements()[1]);
    expect(c.valeur).toBe('');
    c.valeur = '20 000 F';
    const envoi = c.enregistrerValeur();
    const req = serveur.expectOne(r => r.method === 'PUT' && r.url === '/v1/connaissances/elements/budget');
    expect(req.request.body).toEqual({ valeur: '20 000 F' });
    req.flush(element({ id: 'e4', cle: 'budget', libelle: 'Budget moyen', statut: 'validee', texte: '20 000 F', source: 'questionnaire' }));
    await envoi;
    fixture.detectChanges();
    expect(page.textContent).toContain('20 000 F');
    expect(page.textContent).toContain('La valeur est enregistrée.');
  });

  it('propositions : accepter retire la carte et met à jour l\'élément', async () => {
    const fixture = await ouvrir();
    const c = fixture.componentInstance;
    c.choisirOnglet('propositions');
    fixture.detectChanges();
    const page: HTMLElement = fixture.nativeElement;
    expect(page.textContent).toContain('Preuve : « ils commandent par message »');
    const envoi = c.decider(c.propositions()[0], 'valider');
    const req = serveur.expectOne('/v1/connaissances/propositions/p1/decision');
    expect(req.request.body).toEqual({ decision: 'valider' });
    req.flush(element({ id: 'p1', cle: 'canal', libelle: 'Canal préféré', statut: 'validee', texte: 'Par message.' }));
    await envoi;
    fixture.detectChanges();
    expect(page.textContent).toContain('Vous avez répondu à toutes les propositions.');
    expect(c.elements().some(e => e.cle === 'canal')).toBe(true);
  });

  it('ajoutées : ajouter, valider, supprimer avec code', async () => {
    const fixture = await ouvrir();
    const c = fixture.componentInstance;
    c.choisirOnglet('ajouts');
    fixture.detectChanges();
    const page: HTMLElement = fixture.nativeElement;
    expect(page.textContent).toContain('Tarifs des cartes');
    expect(page.textContent).toContain('Saisie manuelle · modifiée le 15 déc.');
    c.ouvrirAjout();
    c.titre = ' Horaires ';
    c.texte = 'Du lundi au samedi.';
    const ajout = c.ajouter();
    const req = serveur.expectOne(r => r.method === 'POST' && r.url === '/v1/connaissances');
    expect(req.request.body).toEqual({ titre: 'Horaires', texte: 'Du lundi au samedi.' });
    req.flush({ document_id: 'd3', tache_id: 't1', statut: 'propose' }, { status: 202, statusText: 'Accepted' });
    await attendre();
    serveur.expectOne('/v1/connaissances').flush(AJOUTS);
    await ajout;

    const validation = c.valider(AJOUTS[1]);
    serveur.expectOne('/v1/connaissances/d2/validation').flush(null, { status: 204, statusText: 'No Content' });
    await validation;
    expect(c.ajouts()[1].statut).toBe('valide');

    c.demanderSuppression(AJOUTS[0]);
    const sup = c.supprimer();
    serveur.expectOne(r => r.method === 'DELETE' && r.url === '/v1/connaissances/d1').flush(null, { status: 204, statusText: 'No Content' });
    await sup;
    expect(c.ajouts().map(k => k.document_id)).toEqual(['d2']);
  });

  it('lecture seule sans connaissances:modifier', async () => {
    const lecteur = profil({ role_systeme: 'collaborateur', titre: 'lecteur', permissions: ['agents:lire'] });
    const fixture = await ouvrir(base(), lecteur);
    const c = fixture.componentInstance;
    const page: HTMLElement = fixture.nativeElement;
    expect(page.textContent).toContain('Votre accès permet de lire la base de connaissances.');
    for (const o of ['elements', 'propositions', 'ajouts'] as const) {
      c.choisirOnglet(o);
      fixture.detectChanges();
      expect(page.textContent).not.toMatch(/Modifier|Renseigner|Accepter|Ajouter|Supprimer/);
    }
  });
});
