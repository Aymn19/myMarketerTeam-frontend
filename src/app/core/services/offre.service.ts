import { Injectable, inject, signal } from '@angular/core';
import { Api } from '../api/api';
import { LimitesOffre } from '../api/modeles';

/**
 * Limites de l'offre de l'entreprise (GET /entreprise/offre) : réseaux permis, publications
 * par semaine. Lues une fois par session ; `charger(true)` relit.
 */
@Injectable({ providedIn: 'root' })
export class OffreService {
  private api = inject(Api);
  readonly limites = signal<LimitesOffre | null>(null);
  private enCours: Promise<LimitesOffre | null> | null = null;

  charger(relire = false): Promise<LimitesOffre | null> {
    if (this.limites() && !relire) return Promise.resolve(this.limites());
    if (!this.enCours || relire) {
      this.enCours = this.api.get<LimitesOffre>('/entreprise/offre')
        .then(l => { this.limites.set(l); return l; })
        .catch(() => null)
        .finally(() => { this.enCours = null; });
    }
    return this.enCours;
  }

  /** Réseau compris dans l'offre ? Vrai tant que l'offre n'est pas connue : le serveur tranche. */
  reseauInclus(reseau: string): boolean {
    const l = this.limites();
    return !l || l.plateformes_sociales.includes(reseau);
  }
}
