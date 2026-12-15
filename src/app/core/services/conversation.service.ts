import { Injectable, computed, effect, signal } from '@angular/core';

export interface Message { id: number; from: 'user' | 'ia'; text: string; at: number; files?: string[]; }
export interface Conversation { id: number; title: string; updatedAt: number; messages: Message[]; }
export interface ConversationGroup { label: string; items: Conversation[]; }

const STORAGE_KEY = 'mmt.conversations';
const DAY = 24 * 60 * 60 * 1000;

/** Historique des conversations, partagé entre la sidebar et la page Conversation. */
@Injectable({ providedIn: 'root' })
export class ConversationService {
  conversations = signal<Conversation[]>(this.load());

  /** Conversation pour laquelle l'équipe IA est en train d'écrire. */
  pendingId = signal<number | null>(null);

  /** Dialogue vocal activé. Gardé ici pour survivre au passage de /conversation à /conversation/:id. */
  voiceMode = signal(false);

  /** Conversations triées de la plus récente à la plus ancienne, regroupées par période. */
  groups = computed<ConversationGroup[]>(() => {
    const startOfToday = new Date().setHours(0, 0, 0, 0);
    const buckets: ConversationGroup[] = [
      { label: 'Aujourd’hui', items: [] },
      { label: 'Hier', items: [] },
      { label: '7 derniers jours', items: [] },
      { label: '30 derniers jours', items: [] },
      { label: 'Plus ancien', items: [] },
    ];
    const sorted = [...this.conversations()].sort((a, b) => b.updatedAt - a.updatedAt);
    for (const c of sorted) {
      const t = c.updatedAt;
      const i = t >= startOfToday ? 0
        : t >= startOfToday - DAY ? 1
        : t >= startOfToday - 7 * DAY ? 2
        : t >= startOfToday - 30 * DAY ? 3 : 4;
      buckets[i].items.push(c);
    }
    return buckets.filter(g => g.items.length > 0);
  });

  constructor() {
    effect(() => {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(this.conversations())); } catch { /* stockage indisponible */ }
    });
  }

  get(id: number) {
    return this.conversations().find(c => c.id === id) ?? null;
  }

  /** Crée une conversation à partir du premier message et lance la réponse. Renvoie son id. */
  start(text: string, files: string[] = []): number {
    const id = this.newId();
    const title = this.titleFrom(text || files[0] || 'Nouvelle conversation');
    this.conversations.update(list => [{ id, title, updatedAt: Date.now(), messages: [] }, ...list]);
    this.send(id, text, files);
    return id;
  }

  send(id: number, text: string, files: string[] = []) {
    this.addMessage(id, 'user', text, files);
    this.pendingId.set(id);
    setTimeout(() => {
      // La conversation a pu être supprimée entre-temps.
      if (this.get(id)) {
        this.addMessage(id, 'ia', 'Réponse simulée. La connexion à votre équipe IA arrive à l’étape suivante.');
      }
      if (this.pendingId() === id) this.pendingId.set(null);
    }, 1200);
  }

  rename(id: number, title: string) {
    const clean = title.trim();
    if (!clean) return;
    this.conversations.update(list => list.map(c => c.id === id ? { ...c, title: clean } : c));
  }

  remove(id: number) {
    this.conversations.update(list => list.filter(c => c.id !== id));
  }

  private addMessage(id: number, from: Message['from'], text: string, files: string[] = []) {
    const now = Date.now();
    const msg: Message = { id: this.newId(), from, text, at: now, ...(files.length ? { files } : {}) };
    this.conversations.update(list => list.map(c => c.id !== id ? c : {
      ...c, updatedAt: now, messages: [...c.messages, msg],
    }));
  }

  private titleFrom(text: string) {
    const t = text.replace(/\s+/g, ' ').trim();
    return t.length > 40 ? t.slice(0, 40).trimEnd() + '…' : t;
  }

  private newId() {
    return Date.now() + Math.floor(Math.random() * 1000);
  }

  private load(): Conversation[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch { /* données illisibles : on repart des exemples */ }
    const now = Date.now();
    return [
      {
        id: 1, title: 'Calendrier éditorial de janvier', updatedAt: now - 60 * 60 * 1000,
        messages: [
          { id: 2, from: 'user', text: 'Peux-tu proposer un calendrier éditorial pour janvier ?', at: now - 61 * 60 * 1000 },
          { id: 3, from: 'ia', text: 'Voici une base : deux posts par semaine sur LinkedIn, une newsletter le premier jeudi du mois et un article de fond à la mi-janvier. Je peux détailler les thèmes semaine par semaine.', at: now - 60 * 60 * 1000 },
        ],
      },
      {
        id: 4, title: 'Ton de la marque', updatedAt: now - DAY,
        messages: [
          { id: 5, from: 'user', text: 'Quel ton adopter pour nos réseaux sociaux ?', at: now - DAY },
          { id: 6, from: 'ia', text: 'Un ton chaleureux et expert : tutoiement sur Instagram, vouvoiement sur LinkedIn, phrases courtes et concrètes.', at: now - DAY },
        ],
      },
      {
        id: 7, title: 'Campagne de lancement printemps', updatedAt: now - 4 * DAY,
        messages: [
          { id: 8, from: 'user', text: 'Prépare les grandes lignes de la campagne de printemps.', at: now - 4 * DAY },
        ],
      },
    ];
  }
}
