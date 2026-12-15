import { Injectable, computed, signal } from '@angular/core';
import { Collaborateur, makeLevels, summarize } from '../models/collaborateur.model';

@Injectable({ providedIn: 'root' })
export class MembersService {
  readonly MAX = 5;
  private nextId = 4;

  members = signal<Collaborateur[]>([
    { id: 1, name: 'Léa Martin', email: 'lea@atelier-nova.example', title: 'Responsable marketing',
      perms: 'Contenus, Campagnes', active: true,
      levels: makeLevels({ Contenus: 'Consultation', Campagnes: 'Consultation' }) },
    { id: 2, name: 'Hugo Bernard', email: 'hugo@atelier-nova.example', title: 'Chargé de stratégie',
      perms: 'Stratégies, Performances', active: true,
      levels: makeLevels({ Stratégies: 'Consultation', Performances: 'Consultation' }) },
    { id: 3, name: 'Inès Robert', email: 'ines@atelier-nova.example', title: 'Responsable éditoriale',
      perms: 'Contenus, Rapports', active: false,
      levels: makeLevels({ Contenus: 'Consultation', Rapports: 'Consultation' }) },
  ]);

  count = computed(() => this.members().length);
  isFull = computed(() => this.count() >= this.MAX);
  percent = computed(() => this.count() / this.MAX * 100);

  get(id: number) { return this.members().find(m => m.id === id); }

  add(d: Omit<Collaborateur, 'id' | 'active' | 'perms'>) {
    if (this.isFull()) return;
    this.members.update(l => [...l, { ...d, id: this.nextId++, active: true, perms: summarize(d.levels) }]);
  }

  update(id: number, d: Partial<Collaborateur>) {
    this.members.update(l => l.map(m => m.id === id
      ? { ...m, ...d, perms: d.levels ? summarize(d.levels) : m.perms }
      : m));
  }

  setActive(id: number, active: boolean) { this.update(id, { active }); }

  remove(id: number) { this.members.update(l => l.filter(m => m.id !== id)); }
}