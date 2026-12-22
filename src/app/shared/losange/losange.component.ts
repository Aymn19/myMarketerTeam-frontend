import { Component, input } from '@angular/core';

/** Losange de la marque ; animé quand un agent réfléchit (coupé si l'utilisateur l'a demandé). */
@Component({
  selector: 'app-losange',
  template: `<span class="losange" [class.pense]="pense()" [style.width.px]="taille()" [style.height.px]="taille()" aria-hidden="true">
    <i class="onde"></i><i class="corps"></i></span>`,
  styles: [':host{display:inline-flex;flex:none}'],
})
export class LosangeComponent {
  readonly pense = input(false);
  readonly taille = input(28);
}
