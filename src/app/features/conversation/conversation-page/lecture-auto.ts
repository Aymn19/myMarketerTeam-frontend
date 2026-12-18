import { Component, computed, inject, signal } from '@angular/core';
import { lireErreur } from '../../../core/api/api';
import { ConversationService } from '../../../core/services/conversation.service';
import { ToastService } from '../../../core/services/toast.service';

/** Interrupteur « Lecture automatique » : chaque réponse des agents est lue à voix haute
 *  dès que sa voix est prête. Le choix est enregistré sur le compte. */
@Component({
  selector: 'app-lecture-auto',
  template: `
    <button type="button" role="switch" class="switch" [attr.aria-checked]="actif()" [disabled]="envoi()"
            title="Lire chaque réponse des agents à voix haute" (click)="basculer()">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 9v6h4l5 4V5L8 9H4z" class="plein" />
        @if (actif()) { <path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" /> }
        @else { <path d="M16.5 9.5l5 5M21.5 9.5l-5 5" /> }
      </svg>
      <span class="libelle">Lecture automatique</span>
      <span class="piste" aria-hidden="true"><span class="bouton"></span></span>
    </button>
  `,
  styleUrl: './lecture-auto.scss',
})
export class LectureAuto {
  private conv = inject(ConversationService);
  private toast = inject(ToastService);
  actif = computed(() => this.conv.preferences().lecture_auto);
  envoi = signal(false);

  async basculer() {
    this.envoi.set(true);
    try {
      await this.conv.setLectureAuto(!this.actif());
      this.toast.show(this.actif()
        ? 'Lecture automatique activée : chaque réponse sera lue à voix haute.'
        : 'Lecture automatique désactivée.');
    } catch (e) {
      this.toast.show(lireErreur(e).message);
    } finally {
      this.envoi.set(false);
    }
  }
}
