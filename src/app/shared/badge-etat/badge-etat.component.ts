import { Component, computed, input } from '@angular/core';
import { DomaineEtat, motEtat } from '../../core/libelles';

/** Badge d'état : toujours un mot (jamais la valeur technique), avec sa teinte. */
@Component({
  selector: 'app-badge-etat',
  template: `<span [class]="'badge ' + e().teinte">{{ e().mot }}</span>`,
  styles: [':host{display:inline-flex}'],
})
export class BadgeEtatComponent {
  readonly domaine = input.required<DomaineEtat>();
  readonly valeur = input<string | null | undefined>(null);
  readonly e = computed(() => motEtat(this.domaine(), this.valeur()));
}
