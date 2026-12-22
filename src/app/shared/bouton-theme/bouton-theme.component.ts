import { Component, computed, inject } from '@angular/core';
import { ThemeService } from '../../core/services/theme.service';
import { IconeComponent } from '../icone/icone.component';

/** Bouton rond : lune en clair (passer au sombre), soleil en sombre. */
@Component({
  selector: 'app-bouton-theme',
  imports: [IconeComponent],
  template: `<button type="button" class="rond" [attr.aria-label]="libelle()" [title]="libelle()" (click)="theme.basculer()">
    <app-icone [nom]="sombre() ? 'action-theme-clair' : 'action-theme-sombre'" [taille]="20" /></button>`,
})
export class BoutonThemeComponent {
  readonly theme = inject(ThemeService);
  readonly sombre = computed(() => this.theme.theme() === 'sombre');
  readonly libelle = computed(() => (this.sombre() ? 'Passer au thème clair' : 'Passer au thème sombre'));
}
