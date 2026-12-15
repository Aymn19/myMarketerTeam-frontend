import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class BrandService {
  org = signal({
    nom: 'Atelier Nova',
    raison: 'Atelier Nova SAS',
    secteur: 'Conseil et services aux entreprises',
    taille: '10 à 49 salariés',
    siret: '123 456 789 00012',
    desc: 'Conseil en transformation durable'
  });

  coord = signal({
    adresse: '24 rue des Ateliers',
    compl: 'Bâtiment B',
    cp: '69002',
    ville: 'Lyon',
    pays: 'France',
    tel: '+33 4 00 00 00 00',
    email: 'contact@atelier-nova.example',
    site: 'https://atelier-nova.example',
    linkedin: 'linkedin.com/company/atelier-nova',
    instagram: 'instagram.com/atelier.nova'
  });

  colors = signal<string[]>(['#0B0F3B', '#7A3BFF', '#00B4FF', '#E6E9FF']);
  logoName = signal('logo-atelier-nova.svg');
  logoUrl = signal('');
  regles = signal('Beaucoup d’espace blanc, formes arrondies et photographies naturelles. Ne pas déformer le logo.');
  vision = signal('Rendre la transformation durable accessible aux PME.');
  valeurs = signal('Clarté, proximité, impact et transparence.');
  objectifs = signal('Accroître notre notoriété et générer des contacts qualifiés auprès des dirigeants de PME.');

  // ----- Questionnaire -----
  answers = signal<string[]>([
    '',
    'Des dirigeants de TPE et PME qui souhaitent développer leur activité tout en réduisant leur impact environnemental. Ils recherchent un accompagnement concret, clair et adapté à leurs ressources.',
    '', '', ''
  ]);

  // ----- Propositions IA -----
  decisions = signal<Record<'A' | 'B', null | 'accepted' | 'refused' | 'notkept'>>({ A: null, B: null });
  private colorsBackup: string[] | null = null;

  accept(k: 'A' | 'B', colors: string[]) {
    const other = k === 'A' ? 'B' : 'A';
    this.colorsBackup = this.colorsBackup ?? [...this.colors()];
    this.colors.set([...colors]);
    this.decisions.update(d => ({ ...d, [k]: 'accepted', [other]: d[other] ?? 'notkept' }));
  }

  refuse(k: 'A' | 'B') {
    this.decisions.update(d => ({ ...d, [k]: 'refused' }));
  }

  resetDecisions() {
    this.decisions.set({ A: null, B: null });
    if (this.colorsBackup) { this.colors.set(this.colorsBackup); this.colorsBackup = null; }
  }
}