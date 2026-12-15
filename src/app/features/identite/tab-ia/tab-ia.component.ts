import { Component, computed, inject } from '@angular/core';
import { BrandService } from '../../../core/services/brand.service';
import { ToastService } from '../../../core/services/toast.service';

interface Proposal {
  k: 'A' | 'B'; name: string; desc: string; colors: string[]; dark: boolean; style: string;
}

@Component({
  selector: 'app-tab-ia',
  templateUrl: './tab-ia.component.html'
})
export class TabIaComponent {
  brand = inject(BrandService);
  private toast = inject(ToastService);

  props: Proposal[] = [
    { k: 'A', name: 'Clarté & confiance',
      desc: 'Une direction sobre pour asseoir votre expertise auprès des décideurs.',
      colors: ['#0B0F3B', '#E6E9FF', '#7A3BFF'], dark: false,
      style: 'Grilles aérées · accents discrets · formes douces' },
    { k: 'B', name: 'Énergie & innovation',
      desc: 'Une direction expressive pour donner de l’élan à vos prises de parole.',
      colors: ['#7A3BFF', '#00B4FF', '#0B0F3B'], dark: true,
      style: 'Contrastes affirmés · accents vifs · formes dynamiques' }
  ];

  anyDecision = computed(() => !!(this.brand.decisions().A || this.brand.decisions().B));

  state(k: 'A' | 'B') { return this.brand.decisions()[k]; }

  label(k: 'A' | 'B') {
    const s = this.state(k);
    return s === 'accepted' ? 'ACCEPTÉE' : s === 'refused' ? 'REFUSÉE' : s === 'notkept' ? 'NON RETENUE' : 'À EXAMINER';
  }

  badge(k: 'A' | 'B') {
    const s = this.state(k);
    return s === 'accepted' ? '✓ Charte appliquée' : s === 'refused' ? 'Refusée' : 'Non retenue';
  }

  accept(p: Proposal) {
    this.brand.accept(p.k, p.colors);
    this.toast.show(`Charte « ${p.name} » appliquée.`);
  }

  refuse(p: Proposal) {
    this.brand.refuse(p.k);
    this.toast.show('Proposition refusée : votre charte actuelle est conservée.');
  }
}