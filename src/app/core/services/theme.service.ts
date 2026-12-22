import { DOCUMENT } from '@angular/common';
import { Injectable, effect, inject, signal } from '@angular/core';

export type Theme = 'clair' | 'sombre';

const CLE = 'mmt-theme';

/**
 * Thème clair ou sombre (gris neutre). Le choix reste sur l'appareil ; sans choix, on suit
 * le réglage du système. Le thème est posé sur <html data-theme="…">.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly doc = inject(DOCUMENT);
  readonly theme = signal<Theme>(this.initial());

  constructor() {
    effect(() => {
      const t = this.theme();
      if (t === 'sombre') this.doc.documentElement.dataset['theme'] = 'sombre';
      else delete this.doc.documentElement.dataset['theme'];
    });
  }

  basculer(): void {
    const t: Theme = this.theme() === 'sombre' ? 'clair' : 'sombre';
    this.theme.set(t);
    try {
      localStorage.setItem(CLE, t);
    } catch {
      /* stockage indisponible : le choix vaut pour la session */
    }
  }

  private initial(): Theme {
    try {
      const garde = localStorage.getItem(CLE);
      if (garde === 'clair' || garde === 'sombre') return garde;
    } catch {
      /* rien */
    }
    const vue = this.doc.defaultView;
    return vue?.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'sombre' : 'clair';
  }
}
