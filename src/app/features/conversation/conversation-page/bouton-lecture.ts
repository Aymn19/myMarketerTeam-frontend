import { Component, input, output } from '@angular/core';

export type EtatLecture = 'pret' | 'preparation' | 'lecture' | 'pause';

/** Lecture à voix haute d'une réponse : icônes Écouter, Pause / Reprendre et Arrêter ;
 *  pendant la préparation de la voix, une petite animation d'attente. */
@Component({
  selector: 'app-bouton-lecture',
  template: `
    @switch (etat()) {
      @case ('preparation') {
        <span class="attente" role="status" aria-label="Préparation de la voix" title="Préparation de la voix">
          <i></i><i></i><i></i>
        </span>
      }
      @case ('pret') {
        <button type="button" class="icone" aria-label="Écouter" title="Écouter" (click)="ecouter.emit()">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 9v6h4l5 4V5L8 9H4z" class="plein" />
            <path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" />
          </svg>
        </button>
      }
      @default {
        <button type="button" class="icone" [attr.aria-label]="etat() === 'pause' ? 'Reprendre' : 'Pause'"
                [title]="etat() === 'pause' ? 'Reprendre' : 'Pause'" (click)="basculer.emit()">
          @if (etat() === 'pause') {
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l11 7-11 7V5z" class="plein" /></svg>
          } @else {
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3v14H7zM14 5h3v14h-3z" class="plein" /></svg>
          }
        </button>
        @if (arret()) {
          <button type="button" class="icone" aria-label="Arrêter" title="Arrêter" (click)="arreter.emit()">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6h12v12H6z" class="plein" /></svg>
          </button>
        }
      }
    }
  `,
  styleUrl: './bouton-lecture.scss',
})
export class BoutonLecture {
  etat = input.required<EtatLecture>();
  /** Bouton Arrêter affiché (absent de la barre du dialogue vocal, qui a « Interrompre »). */
  arret = input(true);
  ecouter = output<void>();
  basculer = output<void>();
  arreter = output<void>();
}
