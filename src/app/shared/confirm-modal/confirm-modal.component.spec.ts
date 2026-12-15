import { Component, HostListener, inject } from '@angular/core';
import { ConfirmService } from '../../core/services/confirm.service';

@Component({
  selector: 'app-confirm-modal',
  template: `
    @if (cs.config(); as c) {
      <div class="overlay">
        <div class="modal" role="dialog" aria-modal="true">
          <span class="kicker" [style.color]="c.kickerColor">{{ c.kicker }}</span>
          <h2>{{ c.title }}</h2>
          <p class="body">{{ c.body }}</p>
          <div class="consequence" [style.background]="c.noteBg" [style.color]="c.noteColor">{{ c.note }}</div>
          <div class="form-actions">
            <button class="btn btn-secondary" (click)="cs.close()">Annuler</button>
            <button [class]="'btn ' + c.confirmClass" (click)="cs.accept()">{{ c.confirmLabel }}</button>
          </div>
        </div>
      </div>
    }`
})
export class ConfirmModalComponent {
  cs = inject(ConfirmService);
  @HostListener('document:keydown.escape') esc() { this.cs.close(); }
}