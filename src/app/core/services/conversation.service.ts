import { Injectable, computed, inject, signal } from '@angular/core';
import { Api } from '../api/api';
import { AgentCatalogue, Conversation, MessageDiscussion, Preferences } from '../api/modeles';

export interface ConversationGroup { label: string; items: Conversation[]; }

/** Corps de POST /conversations/{id}/messages. */
export interface NouveauMessage {
  texte: string;
  repond_a?: string;
  brouillon_id?: string;
  fichiers?: { id: string; texte_id?: string }[];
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

  /** Dialogue vocal = lecture automatique des réponses, préférence enregistrée côté serveur. */
  voiceMode = computed(() => this.preferences().lecture_auto);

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

  /** Active ou coupe la lecture automatique ; revient en arrière si le serveur refuse. */
  async setVoiceMode(on: boolean) {
    const before = this.preferences();
    const next = { ...before, lecture_auto: on };
    this.preferences.set(next);
    try {
      this.preferences.set(await this.api.put<Preferences>('/moi/preferences', next));
    } catch (e) {
      this.preferences.set(before);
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
