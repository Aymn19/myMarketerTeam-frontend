import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { Api } from '../../core/api/api';
import { EtatAccueil, QuestionAccueil } from '../../core/api/modeles';
import { Session } from '../../core/api/session';
import { QuestionnairePageComponent } from './questionnaire-page.component';

const QUESTION: QuestionAccueil = {
  cle: 'cible', intitule: 'Qui sont vos clients ?', aide: null, type_reponse: 'texte', choix: [],
  bloquante: true, je_ne_sais_pas: true, tentatives: 0, statut: 'ouverte', relance: null, reponse: null,
  origine: 'statique',
};

function etat(partiel: Partial<EtatAccueil>): EtatAccueil {
  return {
    etat: 'questions_statiques', intervenant: { prenom: 'Lina', titre: 'Stratège', couleur: '#6c4cff' },
    avertissement: '', certification: { texte: 'Je certifie…', version: 'v1', certifiee: true },
    types_disponibles: [], types: [], type_principal: null, local: null, coherence: null, connu: [],
    question: null, questions: [], en_attente_modele: false, exigences_images: {}, images: [], catalogue: [],
    resume: null, corrections: [], raisons_blocage: [], valide: false, ...partiel,
  };
}

describe('QuestionnairePageComponent', () => {
  let api: { get: ReturnType<typeof vi.fn>; post: ReturnType<typeof vi.fn> };

  async function ouvrir(initial: EtatAccueil) {
    api.get.mockResolvedValue(initial);
    const fixture = TestBed.createComponent(QuestionnairePageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(() => {
    api = { get: vi.fn(), post: vi.fn() };
    TestBed.configureTestingModule({
      imports: [QuestionnairePageComponent],
      providers: [
        provideRouter([]),
        { provide: Api, useValue: api },
        { provide: Session, useValue: { profil: () => ({ permissions: ['entreprise:modifier'] }) } },
      ],
    });
  });

  it('commence par la certification, avec la version donnée par le serveur', async () => {
    const f = await ouvrir(etat({ etat: 'certification', certification: { texte: 'Je certifie…', version: 'v7', certifiee: false } }));
    api.post.mockResolvedValue(etat({ question: QUESTION }));
    await f.componentInstance.commencer(f.componentInstance.etat()!);
    expect(api.post).toHaveBeenCalledWith('/accueil/certification', { accepte: true, version: 'v7' });
    expect(f.componentInstance.etat()!.question?.cle).toBe('cible');
  });

  it('affiche la question de l’agent et envoie la réponse sans espaces autour', async () => {
    const f = await ouvrir(etat({ question: QUESTION }));
    expect(f.nativeElement.textContent).toContain('Qui sont vos clients ?');
    api.post.mockResolvedValue(etat({}));
    await f.componentInstance.envoyer(QUESTION, '  Des familles  ');
    expect(api.post).toHaveBeenCalledWith('/accueil/reponses/cible', { reponse: 'Des familles' });
  });

  it('« Je ne sais pas » est envoyé comme tel', async () => {
    const f = await ouvrir(etat({ question: QUESTION }));
    api.post.mockResolvedValue(etat({}));
    await f.componentInstance.jeNeSaisPas(QUESTION);
    expect(api.post).toHaveBeenCalledWith('/accueil/reponses/cible', { je_ne_sais_pas: true });
  });

  it('valide le résumé', async () => {
    const f = await ouvrir(etat({ etat: 'synthese', resume: { texte: 'Résumé', modele: null } }));
    expect(f.nativeElement.textContent).toContain('Valider le résumé');
    api.post.mockResolvedValue(etat({ etat: 'valide', valide: true }));
    await f.componentInstance.valider();
    expect(api.post).toHaveBeenCalledWith('/accueil/validation');
    expect(f.componentInstance.etat()!.valide).toBe(true);
  });

  it('affiche l’erreur du serveur', async () => {
    api.get.mockRejectedValue(new Error('x'));
    const f = TestBed.createComponent(QuestionnairePageComponent);
    f.detectChanges();
    await f.whenStable();
    expect(f.componentInstance.error()).toBeTruthy();
  });
});
