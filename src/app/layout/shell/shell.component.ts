import { Component, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { Api } from '../../core/api/api';
import { PAGES_LIVREES } from '../../core/pages';
import { Droits } from '../../core/droits';
import { AuthService } from '../../core/services/auth.service';
import { ConversationService } from '../../core/services/conversation.service';
import { IconeComponent } from '../../shared/icone/icone.component';

/** Entrée du menu. `visible` dit si la personne la voit (droit, offre). */
export interface EntreeMenu {
  chemin: string;
  libelle: string;
  icone: string;
  visible: () => boolean;
}

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, IconeComponent],
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.scss',
})
export class ShellComponent {
  readonly auth = inject(AuthService);
  readonly droits = inject(Droits);
  readonly conv = inject(ConversationService);
  private readonly api = inject(Api);
  private readonly router = inject(Router);

  /** Plans terrain : badge quand un plan attend la décision « Lancer » ou « Abandonner ». */
  readonly plansProposes = signal(0);
  readonly anciennesOuvertes = signal(false);
  /** Mobile : corps du menu ouvert ou fermé. */
  readonly menuOuvert = signal(false);

  readonly principal: EntreeMenu[] = [
    { chemin: 'publications', libelle: 'Publications', icone: 'ui-publications', visible: () => true },
    // Premium seulement, même sans plan : sinon personne ne peut lancer le premier.
    { chemin: 'plans-terrain', libelle: 'Plans terrain', icone: 'ui-plans', visible: () => this.droits.premium() },
  ];

  readonly parametres: EntreeMenu[] = [
    { chemin: 'compte', libelle: 'Mon compte', icone: 'ui-compte', visible: () => true },
    { chemin: 'preferences', libelle: 'Préférences', icone: 'ui-preferences', visible: () => true },
    { chemin: 'agents', libelle: 'Agents', icone: 'ui-agents', visible: () => true },
    { chemin: 'documents', libelle: 'Documents', icone: 'ui-documents', visible: () => true },
    { chemin: 'veille', libelle: 'Veille', icone: 'ui-veille', visible: () => true },
    { chemin: 'identite', libelle: 'Identité de marque', icone: 'module-identite-marque', visible: () => true },
    { chemin: 'connaissances', libelle: 'Base de connaissances', icone: 'ui-connaissances', visible: () => true },
    { chemin: 'collaborateurs', libelle: 'Collaborateurs', icone: 'ui-collaborateurs', visible: () => this.droits.administrateur() },
    { chemin: 'comptes-ia', libelle: 'Comptes IA', icone: 'ui-comptes-ia', visible: () => this.droits.modifierEntreprise() },
    { chemin: 'consommation', libelle: 'Consommation', icone: 'ui-consommation', visible: () => true },
    { chemin: 'restauration', libelle: 'Restauration', icone: 'ui-restauration', visible: () => this.droits.restaurer() },
    { chemin: 'contact', libelle: 'Contact plateforme', icone: 'ui-contact', visible: () => true },
  ];

  readonly principalVisibles = computed(() => this.principal.filter(e => PAGES_LIVREES.has(e.chemin) && e.visible()));
  readonly parametresVisibles = computed(() => this.parametres.filter(e => PAGES_LIVREES.has(e.chemin) && e.visible()));

  private readonly urlCourante = signal(this.router.url);
  /** Conversation : pleine hauteur, sans la marge du contenu (bandeau, fil et saisie à elle). */
  readonly pleinCadre = computed(() => /^\/conversation(\/|\?|#|$)/.test(this.urlCourante()));
  readonly dansParametres = computed(() => this.parametres.some(e => this.urlCourante().startsWith('/' + e.chemin)));
  /** Paramètres : ouvert tout seul sur une de ses pages ; la personne peut le refermer. */
  private readonly choixParametres = signal<boolean | null>(null);
  readonly parametresOuverts = computed(() => this.choixParametres() ?? this.dansParametres());

  constructor() {
    // Historique, agents et préférences de voix : chargés une fois, après la connexion.
    void this.conv.load();

    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd), takeUntilDestroyed())
      .subscribe(e => {
        this.urlCourante.set(e.urlAfterRedirects);
        this.choixParametres.set(null);
        this.menuOuvert.set(false);
      });

    effect(() => {
      if (this.droits.premium()) void this.compterPlans();
    });
  }

  basculerParametres(): void {
    this.choixParametres.set(!this.parametresOuverts());
  }

  async deconnecter(): Promise<void> {
    await this.auth.logout();
    this.conv.reset();
    await this.router.navigateByUrl('/connexion');
  }

  private async compterPlans(): Promise<void> {
    try {
      const plans = await this.api.get<{ statut: string }[]>('/terrain/plans');
      this.plansProposes.set(plans.filter(p => p.statut === 'propose').length);
    } catch {
      this.plansProposes.set(0);
    }
  }
}
