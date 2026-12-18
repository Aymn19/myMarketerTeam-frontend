import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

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
    expect(component.step()).toEqual({ message: 'Tom : cadrage de l’étude', pourcentage: 20, avis: null });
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

  it('lance la lecture dès que la voix demandée est prête, avec des icônes', async () => {
    const lecture = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
    const serveur = TestBed.inject(HttpTestingController);
    fixture.componentRef.setInput('id', 'c1');
    await fixture.whenStable();
    const reponse = message({ contenu: { texte: 'Bonjour' } });
    const repondre = (messages: MessageDiscussion[]) => serveur.match(() => true).forEach(r =>
      r.request.url.endsWith('/messages') ? r.flush(messages) : r.flush(null, { status: 404, statusText: 'Absent' }));
    repondre([reponse]);
    await fixture.whenStable();
    fixture.detectChanges();
    const pied = () => fixture.nativeElement.querySelector('app-bouton-lecture') as HTMLElement;
    expect(pied().querySelector('[aria-label="Écouter"] svg')).toBeTruthy();
    expect(pied().textContent?.trim()).toBe('');

    const demande = component.listen(reponse);
    serveur.expectOne(r => r.url.includes('/messages/m1/lecture')).flush(null);
    await demande;
    fixture.detectChanges();
    expect(pied().querySelector('.attente[aria-label="Préparation de la voix"]')).toBeTruthy();

    // Voix prête : elle part sans nouveau clic, et Pause / Arrêter sont des icônes.
    const rafraichi = (component as unknown as { refresh(): Promise<void> }).refresh();
    repondre([message({ contenu: { texte: 'Bonjour', lecture: { url: '/voix/m1.wav' } } as MessageDiscussion['contenu'] })]);
    await rafraichi;
    await fixture.whenStable();
    fixture.detectChanges();
    expect(component.playing()).toBe('m1');
    expect(lecture).toHaveBeenCalled();
    expect(pied().querySelector('[aria-label="Pause"]')).toBeTruthy();
    expect(pied().querySelector('[aria-label="Arrêter"]')).toBeTruthy();
    vi.restoreAllMocks();
  });

  it('active la lecture automatique : préférence enregistrée, réponses suivantes lues seules', async () => {
    const lecture = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
    const serveur = TestBed.inject(HttpTestingController);
    fixture.componentRef.setInput('id', 'c1');
    await fixture.whenStable();
    const repondre = (messages: MessageDiscussion[]) => serveur.match(() => true).forEach(r =>
      r.request.url.endsWith('/messages') ? r.flush(messages) : r.flush(null, { status: 404, statusText: 'Absent' }));
    const ancienne = message({ id: 'm0', cree_le: new Date(Date.now() - 3_600_000).toISOString(),
      contenu: { texte: 'Ancienne', lecture: { url: '/voix/m0.wav' } } as MessageDiscussion['contenu'] });
    repondre([ancienne]);
    await fixture.whenStable();
    fixture.detectChanges();

    const inter = fixture.nativeElement.querySelector('app-lecture-auto button[role="switch"]') as HTMLButtonElement;
    expect(inter.getAttribute('aria-checked')).toBe('false');
    inter.click();
    const put = serveur.expectOne('/v1/moi/preferences');
    expect(put.request.method).toBe('PUT');
    expect(put.request.body.lecture_auto).toBe(true);
    put.flush({ ...put.request.body });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(inter.getAttribute('aria-checked')).toBe('true');

    // Nouvelle réponse avec sa voix : lue sans clic ; l'ancienne ne l'est pas.
    const rafraichi = (component as unknown as { refresh(): Promise<void> }).refresh();
    repondre([ancienne, message({ id: 'm2', contenu: { texte: 'Nouvelle', lecture: { url: '/voix/m2.wav' } } as MessageDiscussion['contenu'] })]);
    await rafraichi;
    expect(component.playing()).toBe('m2');
    expect(lecture).toHaveBeenCalledTimes(1);
    vi.restoreAllMocks();
  });
});
