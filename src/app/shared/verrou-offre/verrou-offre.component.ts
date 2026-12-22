import { Component, input } from '@angular/core';
import { ADRESSE_OFFRES } from '../../core/droits';
import { IconeComponent } from '../icone/icone.component';

/**
 * Verrou d'offre : la fonction reste visible, avec l'offre qui la débloque.
 * « Voir les offres » reste masqué tant que l'adresse des offres n'est pas décidée.
 */
@Component({
  selector: 'app-verrou-offre',
  imports: [IconeComponent],
  template: `
    <div class="carte">
      <div class="rang haut">
        <span class="tuile"><app-icone nom="statut-non-inclus" [taille]="22" /></span>
        <div class="pile corps">
          <div class="rang"><h3>{{ titre() }}</h3><span class="badge">Non inclus dans votre offre</span></div>
          <p>{{ texte() || 'Cette fonction est incluse à partir de l’offre ' + offre() + '.' }}</p>
          @if (adresse) { <a class="btn debut" [href]="adresse">Voir les offres</a> }
        </div>
      </div>
    </div>`,
  styles: [`
    .haut{flex-wrap:nowrap;align-items:flex-start}
    .corps{gap:12px;min-width:0}
    .debut{align-self:flex-start}
  `],
})
export class VerrouOffreComponent {
  readonly titre = input.required<string>();
  /** Offre qui débloque la fonction : « Standard », « Premium ». */
  readonly offre = input('Standard');
  readonly texte = input('');
  readonly adresse = ADRESSE_OFFRES;
}
