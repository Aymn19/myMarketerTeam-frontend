import { Component, HostListener, inject } from '@angular/core';
import { ConfirmService } from '../../core/services/confirm.service';

/** Fenêtre de confirmation sans code : le bouton dit ce qui va se passer. */
@Component({
  selector: 'app-confirm-modal',
  template: `
    @if (cs.config(); as c) {
      <div class="voile">
        <div class="dialogue" role="dialog" aria-modal="true" aria-labelledby="conf-titre" aria-describedby="conf-texte">
          <h2 id="conf-titre">{{ c.title }}</h2>
          <p id="conf-texte">{{ c.body }}</p>
          @if (c.note) { <p class="petit muet">{{ c.note }}</p> }
          <div class="rang plein">
            <button type="button" class="btn" [class.d]="c.danger || c.confirmClass === 'btn-danger'"
                    [class.p]="!c.danger && c.confirmClass !== 'btn-danger'" (click)="cs.accept()">{{ c.confirmLabel }}</button>
            <button type="button" class="btn" (click)="cs.close()">{{ c.cancelLabel || 'Annuler' }}</button>
          </div>
        </div>
      </div>
    }`,
})
export class ConfirmModalComponent {
  cs = inject(ConfirmService);
  @HostListener('document:keydown.escape') esc() {
    if (this.cs.config()) this.cs.close();
  }
}
