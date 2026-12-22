import { Component, input, output } from '@angular/core';
import { IconeComponent } from '../icone/icone.component';

/**
 * États d'une liste, à la place de la liste : chargement, liste vide (avec l'action qui la
 * remplit, en contenu projeté), erreur avec le message du serveur et « Réessayer ».
 */
@Component({
  selector: 'app-etat-liste',
  imports: [IconeComponent],
  template: `
    @switch (etat()) {
      @case ('chargement') {
        <div class="carte" aria-busy="true">
          @for (l of lignes; track $index) {
            <div class="rang ligne">
              <span class="os carre"></span>
              <span class="pile serre grand"><span class="os" [style.height.px]="14" [style.width.%]="l"></span>
                <span class="os" [style.height.px]="12" [style.width.%]="l - 25"></span></span>
            </div>
          }
          <span class="petit muet" role="status">{{ chargement() }}</span>
        </div>
      }
      @case ('vide') {
        <div class="carte">
          <div class="pile debut">
            <span class="tuile"><app-icone [nom]="icone()" [taille]="22" /></span>
            <p class="titre">{{ titreVide() }}</p>
            @if (texteVide()) { <p class="petit muet">{{ texteVide() }}</p> }
            <ng-content />
          </div>
        </div>
      }
      @case ('erreur') {
        <div class="carte">
          <div class="msg er" role="alert"><app-icone nom="statut-echec" [taille]="20" /><span>{{ message() }}</span></div>
          @if (texteErreur()) { <p class="petit muet">{{ texteErreur() }}</p> }
          <button type="button" class="btn seul" (click)="reessayer.emit()">Réessayer</button>
        </div>
      }
    }`,
  styles: [`
    .ligne{flex-wrap:nowrap}
    .carre{width:44px;height:44px;flex:none}
    .grand{flex:1;gap:8px}
    .debut{align-items:flex-start;align-self:flex-start}
    .titre{font-weight:500}
    .seul{align-self:flex-start}
  `],
})
export class EtatListeComponent {
  readonly etat = input.required<'chargement' | 'vide' | 'erreur'>();
  /** « Chargement des documents… » */
  readonly chargement = input('Chargement…');
  readonly icone = input('ui-documents');
  readonly titreVide = input('Rien pour le moment');
  readonly texteVide = input('');
  /** Message du serveur. */
  readonly message = input('');
  readonly texteErreur = input('');
  readonly reessayer = output<void>();
  readonly lignes = [80, 65, 72];
}
