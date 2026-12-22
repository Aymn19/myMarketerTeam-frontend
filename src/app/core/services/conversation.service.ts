import { Injectable, computed, inject, signal } from '@angular/core';
import { Api } from '../api/api';
import { AgentCatalogue, Conversation, Langue, MessageDiscussion, Preferences } from '../api/modeles';

export interface ConversationGroup { label: string; items: Conversation[]; }

/** Corps de POST /conversations/{id}/messages. */
export interface NouveauMessage {
  texte: string;
  repond_a?: string;
  brouillon_id?: string;
  fichiers?: { id: string; texte_id?: string }[];
  /** Photos jointes (4 au plus), déposées avant l'envoi. */
  photos?: string[];
  /** Dialogue vocal : la réponse est lue à voix haute dans cette langue, sans toucher aux préférences. */
  dialogue_vocal?: Langue;
}

const DAY = 24 * 60 * 60 * 1000;

/**
 * Conversations de l'entreprise, partagées entre la sidebar et la page Conversation.
 * Tout vient de l'API : rien n'est gardé dans le stockage du navigateur.
 */
@Injectable({ providedIn: 'root' })
export class ConversationService {
  private api = inject(Api);

  conversations = signal<Conversation[]>([]);
  agents = signal<AgentCatalogue[]>([]);
  preferences = signal<Preferences>({ lecture_auto: false, vitesse_voix: 1, langue_voix: 'fr' });
  loaded = signal(false);

  /** Conversations dont une réponse est attendue (point animé dans la sidebar). */
  pending = signal<ReadonlySet<string>>(new Set());

  /**
   * Dialogue vocal : état de cet onglet seulement. Chaque message envoyé pendant le dialogue
   * porte `dialogue_vocal` ; la préférence « lecture automatique » n'est plus modifiée.
   */
  voiceMode = signal(false);

  /** Conversations de la plus récente à la plus ancienne, regroupées par période. */
  groups = computed<ConversationGroup[]>(() => {
    const startOfToday = new Date().setHours(0, 0, 0, 0);
    const buckets: ConversationGroup[] = [
      { label: 'Aujourd’hui', items: [] },
      { label: 'Hier', items: [] },
      { label: '7 derniers jours', items: [] },
      { label: '30 derniers jours', items: [] },
      { label: 'Plus ancien', items: [] },
    ];
    const time = (c: Conversation) => new Date(c.modifie_le).getTime();
    for (const c of [...this.conversations()].sort((a, b) => time(b) - time(a))) {
      const t = time(c);
      const i = t >= startOfToday ? 0
        : t >= startOfToday - DAY ? 1
        : t >= startOfToday - 7 * DAY ? 2
        : t >= startOfToday - 30 * DAY ? 3 : 4;
      buckets[i].items.push(c);
    }
    return buckets.filter(g => g.items.length > 0);
  });

  /** Menu « Récents » : les 7 derniers jours d'abord, les plus anciennes sur demande. */
  recentes = computed(() => this.trier().filter(c => this.age(c) < 7 * DAY));
  anciennes = computed(() => this.trier().filter(c => this.age(c) >= 7 * DAY));

  private trier() {
    const time = (c: Conversation) => new Date(c.modifie_le).getTime();
    return [...this.conversations()].sort((a, b) => time(b) - time(a));
  }

  private age(c: Conversation) {
    return new Date().setHours(0, 0, 0, 0) + DAY - new Date(c.modifie_le).getTime();
  }

  constructor() {
    // L'ancienne maquette gardait les conversations dans le navigateur : on efface ce reste.
    try { localStorage.removeItem('mmt.conversations'); } catch { /* stockage indisponible */ }
  }

  /** Premier chargement, après la connexion. Les échecs restent silencieux : la page les affiche. */
  async load() {
    await Promise.all([
      this.refreshList(),
      this.api.get<AgentCatalogue[]>('/agents').then(a => this.agents.set(a)).catch(() => undefined),
      this.api.get<Preferences>('/moi/preferences').then(p => this.preferences.set(p)).catch(() => undefined),
    ]);
    this.loaded.set(true);
  }

  async refreshList() {
    try {
      this.conversations.set(await this.api.get<Conversation[]>('/conversations'));
    } catch { /* la liste reste telle quelle */ }
  }

  /** Vide tout à la déconnexion. */
  reset() {
    this.conversations.set([]);
    this.agents.set([]);
    this.pending.set(new Set());
    this.voiceMode.set(false);
    this.loaded.set(false);
  }

  async create(): Promise<Conversation> {
    const c = await this.api.post<Conversation>('/conversations', {});
    this.conversations.update(list => [c, ...list.filter(x => x.id !== c.id)]);
    return c;
  }

  messages(id: string) {
    return this.api.get<MessageDiscussion[]>(`/conversations/${id}/messages`);
  }

  send(id: string, message: NouveauMessage) {
    return this.api.post<MessageDiscussion>(`/conversations/${id}/messages`, message);
  }

  setVoiceMode(on: boolean) {
    this.voiceMode.set(on);
  }

  /** Moment depuis lequel la lecture automatique est active : seules les réponses
   *  arrivées après sont lues (pas l'historique de la conversation). */
  readonly lectureAutoDepuis = signal(Date.now());

  /** Lecture automatique de chaque réponse des agents (préférence enregistrée sur le
   *  compte : la plateforme prépare alors la voix de chaque réponse). */
  async setLectureAuto(on: boolean) {
    const avant = this.preferences();
    if (avant.lecture_auto === on) return;
    this.preferences.set({ ...avant, lecture_auto: on });
    if (on) this.lectureAutoDepuis.set(Date.now());
    try {
      this.preferences.set(await this.api.put<Preferences>('/moi/preferences', { ...avant, lecture_auto: on }));
    } catch (e) {
      this.preferences.set(avant);
      throw e;
    }
  }

  setPending(id: string, waiting: boolean) {
    if (this.pending().has(id) === waiting) return;
    this.pending.update(s => {
      const copy = new Set(s);
      if (waiting) copy.add(id); else copy.delete(id);
      return copy;
    });
  }

  agent(code: string | null) {
    return this.agents().find(a => a.code === code) ?? null;
  }
}
