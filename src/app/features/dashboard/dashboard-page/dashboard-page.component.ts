import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, lireErreur } from '../../../core/api/api';
import { LimitesOffre } from '../../../core/api/modeles';
import { AuthService } from '../../../core/services/auth.service';
import { ConversationService } from '../../../core/services/conversation.service';
import { PlanService } from '../../../core/services/plan.service';
import { EntetePageComponent } from '../../../shared/entete-page/entete-page.component';

/** Tableau de bord d'accueil : ce que l'offre permet, et où en est l'entreprise ce mois-ci. */
@Component({
  selector: 'app-dashboard-page',
  imports: [RouterLink, EntetePageComponent],
  templateUrl: './dashboard-page.component.html'
})
export class DashboardPageComponent {
  private api = inject(Api);
  auth = inject(AuthService);
  plan = inject(PlanService);
  conv = inject(ConversationService);

  limits = signal<LimitesOffre | null>(null);
  error = signal('');

  /** Part des jetons d'IA consommée ce mois-ci, en % (null : sans limite). */
  tokenShare = computed(() => {
    const l = this.limits();
    if (!l?.jetons_par_mois) return null;
    return Math.min(100, Math.round((100 * l.jetons_utilises) / l.jetons_par_mois));
  });

  agentCount = computed(() => {
    const l = this.limits();
    if (!l) return '';
    if (l.agents === null) return 'Toute l’équipe';
    return `${l.agents.length} agent${l.agents.length > 1 ? 's' : ''}`;
  });

  constructor() {
    this.api.get<LimitesOffre>('/entreprise/offre')
      .then(l => this.limits.set(l))
      .catch(e => this.error.set(lireErreur(e).message));
  }

  number(n: number) {
    return n.toLocaleString('fr-FR');
  }
}
