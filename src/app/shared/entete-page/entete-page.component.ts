import { Component, input } from '@angular/core';
import { BoutonThemeComponent } from '../bouton-theme/bouton-theme.component';

/**
 * En-tête commun des pages : titre, phrase d'introduction, actions (contenu projeté)
 * et bouton du thème, en haut à droite comme dans les maquettes.
 */
@Component({
  selector: 'app-entete-page',
  imports: [BoutonThemeComponent],
  template: `
    <header class="entete">
      <div class="pile serre texte">
        <h1>{{ titre() }}</h1>
        @if (intro()) { <p class="muet">{{ intro() }}</p> }
      </div>
      <div class="rang actions"><ng-content /><app-bouton-theme /></div>
    </header>`,
  styles: [`
    .entete{display:flex;align-items:flex-start;justify-content:space-between;gap:16px}
    .texte{min-width:0}
    .texte p{margin-top:4px}
    .actions{flex-wrap:nowrap}
    @media (max-width:760px){
      /* Le titre d'abord ; les actions restent à côté s'il y a la place, sinon passent dessous, à gauche. */
      .entete{flex-wrap:wrap;gap:16px 12px}
      .texte{flex:1 1 200px}
      .actions{flex-wrap:wrap}
    }
  `],
})
export class EntetePageComponent {
  readonly titre = input.required<string>();
  readonly intro = input('');
}
