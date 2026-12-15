import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Conversation } from '../api/modeles';
import { ConversationService } from './conversation.service';

const conv = (id: string, modifie: Date): Conversation =>
  ({ id, titre: id, cree_le: modifie.toISOString(), modifie_le: modifie.toISOString() });

describe('ConversationService', () => {
  let service: ConversationService;
  let serveur: HttpTestingController;

  beforeEach(() => {
    service = TestBed.inject(ConversationService);
    serveur = TestBed.inject(HttpTestingController);
  });

  it('range l’historique par période, du plus récent au plus ancien', () => {
    const maintenant = new Date();
    const hier = new Date(maintenant); hier.setDate(hier.getDate() - 1); hier.setHours(12);
    const ancien = new Date(maintenant); ancien.setDate(ancien.getDate() - 90);
    service.conversations.set([conv('ancienne', ancien), conv('hier', hier), conv('ce-jour', maintenant)]);

    const groupes = service.groups();
    expect(groupes.map(g => g.label)).toEqual(['Aujourd’hui', 'Hier', 'Plus ancien']);
    expect(groupes[0].items[0].id).toBe('ce-jour');
  });

  it('enregistre le dialogue vocal dans les préférences du serveur', async () => {
    const fait = service.setVoiceMode(true);
    const req = serveur.expectOne('/v1/moi/preferences');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body.lecture_auto).toBe(true);
    req.flush(req.request.body);
    await fait;
    expect(service.voiceMode()).toBe(true);
  });

  it('revient en arrière si le serveur refuse la préférence', async () => {
    const fait = service.setVoiceMode(true).catch(() => 'refus');
    serveur.expectOne('/v1/moi/preferences').flush(null, { status: 500, statusText: 'Erreur' });
    expect(await fait).toBe('refus');
    expect(service.voiceMode()).toBe(false);
  });

  it('ne garde plus rien dans le stockage du navigateur', () => {
    expect(localStorage.getItem('mmt.conversations')).toBeNull();
  });
});
