import { Injectable, computed, inject } from '@angular/core';
import { Offre } from '../api/modeles';
import { Session } from '../api/session';

const LIBELLES: Record<Offre, string> = { free: 'Gratuite', standard: 'Standard', premium: 'Premium' };

/** Offre de l'entreprise, lue dans le profil (offre_choisie). */
@Injectable({ providedIn: 'root' })
export class PlanService {
  private session = inject(Session);

  plan = computed<Offre>(() => this.session.profil()?.offre_choisie ?? 'free');
  isPremium = computed(() => this.plan() === 'premium');
  label = computed(() => LIBELLES[this.plan()]);
}
