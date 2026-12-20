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

  it('active le dialogue vocal sans toucher aux préférences du serveur', () => {
    service.setVoiceMode(true);
    serveur.expectNone('/v1/moi/preferences');
    expect(service.voiceMode()).toBe(true);
    expect(service.preferences().lecture_auto).toBe(false);
  });

  it('coupe le dialogue vocal à la déconnexion', () => {
    service.setVoiceMode(true);
    service.reset();
    expect(service.voiceMode()).toBe(false);
  });

  it('ne garde plus rien dans le stockage du navigateur', () => {
    expect(localStorage.getItem('mmt.conversations')).toBeNull();
  });
});
