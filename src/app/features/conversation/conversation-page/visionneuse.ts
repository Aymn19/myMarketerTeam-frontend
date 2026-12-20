import { Component, input, output } from '@angular/core';
import { PieceJointe } from '../../../core/api/modeles';

/** Visionneuse : image ou vidéo en grand, dans l'application. Échap ou un clic à côté ferme. */
@Component({
  selector: 'app-visionneuse',
  host: { '(document:keydown.escape)': 'fermer.emit()' },
  template: `
    @let p = piece();
    <div class="viewer" role="dialog" aria-modal="true" [attr.aria-label]="p.nom" (click)="fermer.emit()">
      <div class="viewer-body" (click)="$event.stopPropagation()">
        @if (p.famille === 'video' || p.type.startsWith('video/')) {
          <video [src]="p.url" controls autoplay></video>
        } @else {
          <img [src]="p.url" [alt]="p.nom">
        }
        <div class="viewer-bar">
          <strong class="file-name" dir="auto">{{ p.nom }}</strong>
          <a class="btn-secondary" [href]="telechargement()" [attr.download]="p.nom">Télécharger</a>
          <button type="button" class="btn-primary" (click)="fermer.emit()" autofocus>Fermer</button>
        </div>
      </div>
    </div>
  `,
  styleUrl: './visionneuse.scss',
})
export class Visionneuse {
  piece = input.required<PieceJointe>();
  fermer = output<void>();

  telechargement() {
    const url = this.piece().url ?? '';
    return url + (url.includes('?') ? '&' : '?') + 'telecharger=true';
  }
}
