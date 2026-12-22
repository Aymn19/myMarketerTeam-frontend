import { Injectable, inject, signal } from '@angular/core';
import { Api } from '../api/api';
import { PlanTerrain } from '../api/modeles';

/**
 * Plans terrain qui attendent « Lancer » ou « Abandonner » : badge du menu, partagé avec
 * la page Plans terrain pour qu'une décision le mette à jour tout de suite.
 */
@Injectable({ providedIn: 'root' })
export class CompteurPlans {
  private readonly api = inject(Api);
  readonly nombre = signal(0);

  fixer(plans: Pick<PlanTerrain, 'statut'>[]): void {
    this.nombre.set(plans.filter(p => p.statut === 'propose').length);
  }

  async actualiser(): Promise<void> {
    try {
      this.fixer(await this.api.get<PlanTerrain[]>('/terrain/plans'));
    } catch {
      this.nombre.set(0);
    }
  }
}
