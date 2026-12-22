import { Component, input } from '@angular/core';

/**
 * Icône de la série unique de l'interface : sprite de la charte v1.2 (Lucide, trait 1,75)
 * et icônes ui-* des maquettes, dans public/icones/interface.svg. Toujours décorative :
 * le texte voisin, ou un aria-label sur le bouton, porte le sens.
 */
@Component({
  selector: 'app-icone',
  template: `<svg class="ic" [attr.width]="taille()" [attr.height]="taille()" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <use [attr.href]="'/icones/interface.svg#' + nom()" /></svg>`,
  styles: [':host{display:inline-flex;flex:none}'],
})
export class IconeComponent {
  readonly nom = input.required<string>();
  readonly taille = input(24);
}
