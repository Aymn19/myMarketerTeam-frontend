import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { MessageDiscussion } from '../../../core/api/modeles';
import { ConversationService } from '../../../core/services/conversation.service';
import { ConversationPage } from './conversation-page';

const message = (m: Partial<MessageDiscussion> & { contenu?: MessageDiscussion['contenu'] }): MessageDiscussion => ({
  id: 'm1', conversation_id: 'c1', auteur: 'agent', agent: null, contenu: {}, traitement: null,
  repond_a: null, cree_le: new Date().toISOString(), ...m,
});

describe('ConversationPage', () => {
  let component: ConversationPage;
  let fixture: ComponentFixture<ConversationPage>;
  let conv: ConversationService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ConversationPage],
    }).compileComponents();

    fixture = TestBed.createComponent(ConversationPage);
    component = fixture.componentInstance;
    conv = TestBed.inject(ConversationService);
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('affiche la version courte en mode synthétique, et la réponse complète sur demande', () => {
    const m = message({ contenu: { texte: 'Réponse longue', texte_court: 'Réponse courte' } });
    expect(component.text(m)).toBe('Réponse longue');
    conv.preferences.update(p => ({ ...p, mode_dialogue: 'synthetique' }));
    expect(component.text(m)).toBe('Réponse courte');
    component.toggleFull(m.id);
    expect(component.text(m)).toBe('Réponse longue');
  });

  it('n’ouvre que les liens web en http(s)', () => {
    expect(component.webLink('https://exemple.tn/page')).toBe('https://exemple.tn/page');
    expect(component.webLink('javascript:alert(1)')).toBeNull();
    expect(component.domain('https://www.exemple.tn/page')).toBe('exemple.tn');
  });

  it('propose les pages de l’équipe, et signale celles qui manquent', () => {
    const nav = (page_id: string) => ({ page_id, titre: page_id, mode: 'bouton' as const, ancre: null, contexte_id: null, pour: null });
    const m = message({
      auteur: 'systeme',
      contenu: {
        activite: [{ type: 'action', demandeur: 'superviseur', executant: null, capacite: null, objectif: '', statut: 'terminee',
          motif: null, resultat: null, sources: [], navigation: nav('identite_marque') }],
        refus: { code: 'droits', message: 'Non', navigation: nav('publications') },
      },
    });
    const pages = component.navigations(m);
    expect(pages.map(n => n.page_id)).toEqual(['identite_marque', 'publications']);
    expect(component.pageAvailable(pages[0])).toBe(true);
    expect(component.pageAvailable(pages[1])).toBe(false);
  });

  it('affiche l’étape en cours rédigée par la plateforme', () => {
    component.messages.set([message({
      auteur: 'utilisateur',
      traitement: { etape: 'mission', progression: { message: 'Tom : cadrage de l’étude', pourcentage: 20 } },
    })]);
    expect(component.thinking()).toBe(true);
    expect(component.step()).toEqual({ message: 'Tom : cadrage de l’étude', pourcentage: 20 });
  });

  it('attend aussi pendant la rédaction d’un document et la création de la charte', () => {
    expect(component.inProgress(message({ auteur: 'utilisateur', traitement: { etape: 'document' } }))).toBe(true);
    expect(component.inProgress(message({ auteur: 'utilisateur', traitement: { etape: 'charte' } }))).toBe(true);
  });

  it('demande la lecture de la réponse en dialogue vocal, sans changer les préférences', async () => {
    const serveur = TestBed.inject(HttpTestingController);
    fixture.componentRef.setInput('id', 'c1');
    await fixture.whenStable();
    const repondre = () => serveur.match(() => true).forEach(r =>
      r.request.url.endsWith('/messages') ? r.flush([]) : r.flush(null, { status: 404, statusText: 'Absent' }));
    repondre();
    conv.preferences.update(p => ({ ...p, langue_voix: 'ar' }));
    conv.voiceMode.set(true);
    component.draft.set('Bonjour');

    const envoi = component.send();
    await Promise.resolve();
    const req = serveur.expectOne('/v1/conversations/c1/messages');
    expect(req.request.body).toEqual({ texte: 'Bonjour', dialogue_vocal: 'ar' });
    req.flush(message({ auteur: 'utilisateur' }));
    await Promise.resolve();
    repondre();
    await envoi;
    serveur.expectNone('/v1/moi/preferences');
    conv.voiceMode.set(false);
  });
});
