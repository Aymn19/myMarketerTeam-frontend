import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { Droits } from '../../../core/droits';
import { EntetePageComponent } from '../../../shared/entete-page/entete-page.component';
import { IconeComponent } from '../../../shared/icone/icone.component';

/** En-tête « Publications » et ses trois onglets : Calendrier, Créneaux, Réseaux connectés. */
@Component({
  selector: 'app-publications-cadre',
  imports: [RouterLink, RouterLinkActive, RouterOutlet, EntetePageComponent, IconeComponent],
  template: `
    <app-entete-page titre="Publications">
      @if (calendrier() && droits.ecrire()) {
        <a class="btn p" routerLink="/publications/nouvelle"><app-icone nom="action-ajouter" [taille]="20" />Créer une publication</a>
      }
    </app-entete-page>
    <nav class="onglets" aria-label="Publications">
      <a routerLink="/publications" routerLinkActive="ici" ariaCurrentWhenActive="page" [routerLinkActiveOptions]="{ exact: true }">Calendrier</a>
      <a routerLink="/publications/creneaux" routerLinkActive="ici" ariaCurrentWhenActive="page">Créneaux</a>
      <a routerLink="/publications/reseaux" routerLinkActive="ici" ariaCurrentWhenActive="page">Réseaux connectés</a>
    </nav>
    <router-outlet />`,
  styles: [':host{display:flex;flex-direction:column;gap:24px}', 'router-outlet{display:none}'],
})
export class PublicationsCadreComponent {
  private router = inject(Router);
  readonly droits = inject(Droits);
  private url = toSignal(this.router.events.pipe(filter(e => e instanceof NavigationEnd), map(() => this.router.url)),
    { initialValue: this.router.url });
  /** Le bouton « Créer une publication » n'est montré que sur le calendrier. */
  readonly calendrier = computed(() => /^\/publications\/?(\?|#|$)/.test(this.url()));
}
