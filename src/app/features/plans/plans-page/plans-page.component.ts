import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Api, lireErreur } from '../../../core/api/api';
import { ActionTerrain, MessageDiscussion, PlanTerrain, RetourAction, RetourEnvoye, StatutAction } from '../../../core/api/modeles';
import { Droits } from '../../../core/droits';
import { dateCourte, dateJour, motEtat } from '../../../core/libelles';
import { CompteurPlans } from '../../../core/services/compteur-plans.service';
import { ToastService } from '../../../core/services/toast.service';
import { BadgeEtatComponent } from '../../../shared/badge-etat/badge-etat.component';
import { EntetePageComponent } from '../../../shared/entete-page/entete-page.component';
import { EtatListeComponent } from '../../../shared/etat-liste/etat-liste.component';
import { IconeComponent } from '../../../shared/icone/icone.component';
import { VerrouOffreComponent } from '../../../shared/verrou-offre/verrou-offre.component';

/** Commentaire d'un retour ou d'une difficulté : 2 000 caractères au plus (serveur). */
export const TEXTE_MAX = 2000;

/** Statuts qu'un retour peut donner ; « Abandonnée » est réservé à l'équipe. */
export const STATUTS_RETOUR: Exclude<StatutAction, 'abandonnee'>[] = ['a_faire', 'en_cours', 'faite', 'bloquee'];

/** Plan montré à l'ouverture : l'actif, sinon celui qui attend une décision, sinon le premier. */
export function planParDefaut(plans: PlanTerrain[]): PlanTerrain | null {
  return plans.find(p => p.statut === 'actif') ?? plans.find(p => p.statut === 'propose') ?? plans[0] ?? null;
}

/** « 21 déc. · Coordinateur de l'équipe · En cours, 60 % » */
export function enteteRetour(r: RetourAction): string {
  const parties = [dateCourte(r.le), r.auteur === 'utilisateur' ? 'Vous' : 'Coordinateur de l’équipe'];
  if (r.statut) parties.push(r.avancement != null ? `${motEtat('actionsPlan', r.statut).mot}, ${r.avancement} %` : motEtat('actionsPlan', r.statut).mot);
  return parties.join(' · ');
}

/** Actions faites sur le total (les abandonnées ne comptent pas). */
export function actionsFaites(p: PlanTerrain): { faites: number; total: number } {
  const suivies = p.actions.filter(a => a.statut !== 'abandonnee');
  return { faites: suivies.filter(a => a.statut === 'faite').length, total: suivies.length };
}

/**
 * Plans terrain (Premium) : les plans proposés par le coordinateur de l'équipe, que l'on lance
 * ou abandonne, puis le suivi de leurs actions (retours, difficultés).
 * GET /terrain/plans, POST /terrain/plans/{id}/decision, POST /terrain/actions/{id}/retour,
 * POST /terrain/actions/{id}/difficulte.
 */
@Component({
  selector: 'app-plans-page',
  imports: [FormsModule, RouterLink, BadgeEtatComponent, EntetePageComponent, EtatListeComponent, IconeComponent, VerrouOffreComponent],
  templateUrl: './plans-page.component.html',
  styleUrl: './plans-page.component.scss',
})
export class PlansPageComponent {
  private api = inject(Api);
  private router = inject(Router);
  private toast = inject(ToastService);
  private compteur = inject(CompteurPlans);
  readonly droits = inject(Droits);

  etat = signal<'chargement' | 'erreur' | 'verrou' | 'pret'>('chargement');
  erreur = signal('');
  plans = signal<PlanTerrain[]>([]);
  choisiId = signal<string | null>(null);
  /** Actions dont les retours sont dépliés. */
  ouverts = signal<ReadonlySet<string>>(new Set());
  envoi = signal(false);
  erreurEnvoi = signal('');
  message = signal('');

  /** Fenêtre « Abandonner ce plan ? » */
  abandon = signal<PlanTerrain | null>(null);
  /** Fenêtre « Donner un retour » */
  retour = signal<ActionTerrain | null>(null);
  statut: Exclude<StatutAction, 'abandonnee'> = 'en_cours';
  avancement = 0;
  texte = '';

  readonly statutsRetour = STATUTS_RETOUR;
  readonly texteMax = TEXTE_MAX;
  readonly dateJour = dateJour;
  readonly dateCourte = dateCourte;
  readonly enteteRetour = enteteRetour;
  readonly actionsFaites = actionsFaites;
  readonly mot = (s: string) => motEtat('actionsPlan', s).mot;

  readonly choisi = computed(() => this.plans().find(p => p.id === this.choisiId()) ?? null);
  readonly actions = computed(() => [...(this.choisi()?.actions ?? [])].sort((a, b) => a.rang - b.rang));

  constructor() {
    if (this.droits.premium()) void this.charger();
    else this.etat.set('verrou');
  }

  async charger() {
    this.etat.set('chargement');
    try {
      const plans = await this.api.get<PlanTerrain[]>('/terrain/plans');
      this.plans.set(plans);
      this.compteur.fixer(plans);
      if (!plans.some(p => p.id === this.choisiId())) this.choisiId.set(planParDefaut(plans)?.id ?? null);
      this.etat.set('pret');
    } catch (e) {
      // L'offre a pu changer depuis la connexion : le serveur a le dernier mot.
      if (lireErreur(e).code === 'reserve_premium') { this.etat.set('verrou'); return; }
      this.erreur.set(lireErreur(e).message);
      this.etat.set('erreur');
    }
  }

  choisir(p: PlanTerrain) {
    this.choisiId.set(p.id);
    this.message.set('');
    this.erreurEnvoi.set('');
  }

  basculerRetours(a: ActionTerrain) {
    const s = new Set(this.ouverts());
    if (s.has(a.id)) s.delete(a.id); else s.add(a.id);
    this.ouverts.set(s);
  }

  /** On donne des nouvelles des actions d'un plan lancé, tant qu'elles ne sont pas abandonnées. */
  peutRepondre(a: ActionTerrain): boolean {
    return this.droits.ecrire() && this.choisi()?.statut === 'actif' && a.statut !== 'abandonnee';
  }

  // ---------- Lancer ou abandonner ----------

  async lancer(p: PlanTerrain) {
    if (await this.decider(p, 'lancer')) this.dire('Le plan est lancé. Votre équipe vous relancera à chaque échéance.', 'Le plan est lancé.');
  }

  demanderAbandon(p: PlanTerrain) {
    this.erreurEnvoi.set('');
    this.abandon.set(p);
  }

  async abandonner() {
    const p = this.abandon();
    if (p && await this.decider(p, 'abandonner')) {
      this.abandon.set(null);
      this.dire('Le plan est abandonné.', 'Le plan est abandonné.');
    }
  }

  private async decider(p: PlanTerrain, decision: 'lancer' | 'abandonner'): Promise<boolean> {
    if (this.envoi()) return false;
    this.envoi.set(true);
    this.erreurEnvoi.set('');
    this.message.set('');
    try {
      const mis = await this.api.post<PlanTerrain>(`/terrain/plans/${p.id}/decision`, { decision });
      this.remplacerPlan(mis);
      return true;
    } catch (e) {
      const err = lireErreur(e);
      // Déjà décidé ailleurs : on relit pour montrer l'état réel.
      if (err.code === 'etat_incompatible') void this.charger();
      this.erreurEnvoi.set(err.message);
      return false;
    } finally {
      this.envoi.set(false);
    }
  }

  // ---------- Retour sur une action ----------

  ouvrirRetour(a: ActionTerrain) {
    this.statut = a.statut === 'abandonnee' ? 'en_cours' : a.statut;
    this.avancement = a.avancement;
    this.texte = '';
    this.erreurEnvoi.set('');
    this.message.set('');
    this.retour.set(a);
  }

  /** « Faite » vaut 100 % ; 100 % vaut « Faite » (règle du serveur). */
  changerStatut(s: Exclude<StatutAction, 'abandonnee'>) {
    this.statut = s;
    if (s === 'faite') this.avancement = 100;
    else if (this.avancement === 100) this.avancement = 90;
  }

  changerAvancement(v: number) {
    this.avancement = Number(v);
    if (this.avancement === 100) this.statut = 'faite';
    else if (this.statut === 'faite') this.statut = 'en_cours';
  }

  async envoyerRetour() {
    const a = this.retour();
    if (!a || this.envoi()) return;
    this.envoi.set(true);
    this.erreurEnvoi.set('');
    const corps: RetourEnvoye = { statut: this.statut, avancement: this.avancement, texte: this.texte.trim() };
    try {
      const mise = await this.api.post<ActionTerrain>(`/terrain/actions/${a.id}/retour`, corps);
      this.remplacerAction(mise);
      this.retour.set(null);
      this.dire('Votre retour est enregistré.', 'Votre retour est enregistré.');
      // Le plan peut s'être terminé avec cette action : on relit sans bloquer la page.
      void this.relire();
    } catch (e) {
      this.erreurEnvoi.set(lireErreur(e).message);
    } finally {
      this.envoi.set(false);
    }
  }

  /** Action bloquée : la difficulté part au coordinateur, dans une nouvelle conversation. */
  async demanderAide() {
    const a = this.retour();
    const texte = this.texte.trim();
    if (!a || !texte || this.envoi()) return;
    this.envoi.set(true);
    this.erreurEnvoi.set('');
    try {
      const m = await this.api.post<MessageDiscussion>(`/terrain/actions/${a.id}/difficulte`, { texte });
      this.retour.set(null);
      this.toast.show('Votre difficulté est transmise au coordinateur de l’équipe.');
      await this.router.navigate(['/conversation', m.conversation_id]);
    } catch (e) {
      this.erreurEnvoi.set(lireErreur(e).message);
    } finally {
      this.envoi.set(false);
    }
  }

  @HostListener('document:keydown.escape')
  fermer() {
    if (this.envoi()) return;
    this.abandon.set(null);
    this.retour.set(null);
  }

  private async relire() {
    try {
      const plans = await this.api.get<PlanTerrain[]>('/terrain/plans');
      this.plans.set(plans);
      this.compteur.fixer(plans);
    } catch {
      // La page garde ce qu'elle montre ; le prochain chargement corrigera.
    }
  }

  private remplacerPlan(mis: PlanTerrain) {
    this.plans.update(l => l.map(p => (p.id === mis.id ? mis : p)));
    this.compteur.fixer(this.plans());
  }

  private remplacerAction(mise: ActionTerrain) {
    this.plans.update(l => l.map(p => ({ ...p, actions: p.actions.map(x => (x.id === mise.id ? mise : x)) })));
  }

  private dire(message: string, toast: string) {
    this.message.set(message);
    this.toast.show(toast);
  }
}
