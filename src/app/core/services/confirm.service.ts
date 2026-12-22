import { Injectable, signal } from '@angular/core';

/** Fenêtre de confirmation sans code (suppression, déconnexion d'un réseau…). */
export interface ConfirmConfig {
  title: string;
  body: string;
  /** Le bouton dit ce qui va se passer : « Supprimer », « Déconnecter »… */
  confirmLabel: string;
  /** « Garder », « Annuler »… */
  cancelLabel?: string;
  /** Geste destructeur : bouton rouge. */
  danger?: boolean;
  /** Précision facultative sous le texte. */
  note?: string;
  onConfirm?: () => void;
  // Anciens réglages, encore passés par la page Collaborateurs (refaite au lot 6).
  kicker?: string; kickerColor?: string; noteBg?: string; noteColor?: string; confirmClass?: string;
}

@Injectable({ providedIn: 'root' })
export class ConfirmService {
  config = signal<ConfirmConfig | null>(null);
  private reponse: ((ok: boolean) => void) | null = null;

  open(c: ConfirmConfig) {
    this.reponse?.(false);
    this.reponse = null;
    this.config.set(c);
  }

  /** Ouvre la fenêtre et attend la réponse : vrai si la personne confirme. */
  demander(c: ConfirmConfig): Promise<boolean> {
    this.open(c);
    return new Promise(r => (this.reponse = r));
  }

  close() {
    this.reponse?.(false);
    this.reponse = null;
    this.config.set(null);
  }

  accept() {
    const c = this.config();
    const r = this.reponse;
    this.reponse = null;
    this.config.set(null);
    c?.onConfirm?.();
    r?.(true);
  }
}
