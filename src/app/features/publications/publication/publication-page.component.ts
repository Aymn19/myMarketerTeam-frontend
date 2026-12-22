import { Component, HostListener, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Api, lireErreur } from '../../../core/api/api';
import { CreateurTikTok, Publication, Tentative, ValidationUrgente } from '../../../core/api/modeles';
import { Droits } from '../../../core/droits';
import { CONFIDENTIALITES, dateHeure, dateJour, duree, heure, ORIGINES_PUBLICATION, RESEAUX } from '../../../core/libelles';
import { ToastService } from '../../../core/services/toast.service';
import { BadgeEtatComponent } from '../../../shared/badge-etat/badge-etat.component';
import { BoutonThemeComponent } from '../../../shared/bouton-theme/bouton-theme.component';
import { EtatListeComponent } from '../../../shared/etat-liste/etat-liste.component';
import { IconeComponent } from '../../../shared/icone/icone.component';
import { memeJour } from '../calendrier/calendrier.component';

/** Étapes d'un envoi, telles que le serveur les note. */
const ETAPES: Record<string, string> = {
  creator_info: 'Vérification du compte',
  init: 'Préparation de l’envoi',
  envoi: 'Envoi du média',
  statut: 'Mise en ligne',
  facebook: 'Mise en ligne',
};
const VALIDABLES = ['brouillon', 'a_valider'];
const MODIFIABLES = ['brouillon', 'a_valider', 'planifiee', 'echouee'];
const ANNULABLES = ['brouillon', 'a_valider', 'planifiee', 'echouee'];

/**
 * Détail d'une publication : média, texte, contrôle de marque, tentatives d'envoi ;
 * décision (valider avec consentement, refuser avec motif), modifier, annuler.
 * Une validation urgente ouverte passe par sa propre route, qui peut publier tout de suite.
 */
@Component({
  selector: 'app-publication-page',
  imports: [FormsModule, RouterLink, BadgeEtatComponent, BoutonThemeComponent, EtatListeComponent, IconeComponent],
  templateUrl: './publication-page.component.html',
  styleUrl: './publication-page.component.scss',
})
export class PublicationPageComponent {
  private api = inject(Api);
  private router = inject(Router);
  private toast = inject(ToastService);
  readonly droits = inject(Droits);

  readonly id = input.required<string>();

  chargement = signal(true);
  erreur = signal('');
  pub = signal<Publication | null>(null);
  tentatives = signal<Tentative[] | null>(null);
  urgence = signal<ValidationUrgente | null>(null);
  createur = signal<CreateurTikTok | null>(null);

  message = signal('');
  erreurAction = signal('');
  envoi = signal(false);
  accord = signal(false);
  confidentialite = signal('');
  fenetre = signal<'refus' | 'annulation' | null>(null);
  motif = signal('');

  readonly reseau = computed(() => RESEAUX[this.pub()?.reseau ?? ''] ?? '');
  readonly validable = computed(() => VALIDABLES.includes(this.pub()?.etat ?? ''));
  readonly peutValider = computed(() => this.validable() && this.droits.validerPublications());
  readonly peutRefuser = computed(() => this.peutValider() && this.pub()?.etat === 'a_valider');
  readonly bloquant = computed(() => this.pub()?.controle_marque?.resultat === 'bloquant');
  /** TikTok : confidentialité laissée vide par la plateforme, à choisir avant de valider. */
  readonly choisirConfidentialite = computed(() => this.pub()?.reseau === 'tiktok' && !this.pub()?.reglages.confidentialite);
  readonly peutModifier = computed(() => this.droits.ecrire() && MODIFIABLES.includes(this.pub()?.etat ?? ''));
  readonly peutAnnuler = computed(() => this.droits.ecrire() && ANNULABLES.includes(this.pub()?.etat ?? ''));
  readonly pretAValider = computed(() =>
    this.accord() && !this.bloquant() && !this.envoi() && (!this.choisirConfidentialite() || !!this.confidentialite()));

  constructor() {
    effect(() => { this.charger(this.id()); });
  }

  async charger(id = this.id()) {
    this.chargement.set(true);
    this.erreur.set('');
    try {
      const p = await this.api.get<Publication>('/publications/' + id);
      this.pub.set(p);
      this.chargerAutour(p);
    } catch (e) {
      this.erreur.set(lireErreur(e).message);
    } finally {
      this.chargement.set(false);
    }
  }

  /** Tentatives, fenêtre urgente et choix TikTok : facultatifs, leurs échecs restent discrets. */
  private chargerAutour(p: Publication) {
    this.api.get<Tentative[]>(`/publications/${p.id}/tentatives`).then(t => this.tentatives.set(t)).catch(() => this.tentatives.set([]));
    if (this.droits.validerPublications() && VALIDABLES.includes(p.etat)) {
      this.api.get<ValidationUrgente[]>('/publications/validations-urgentes')
        .then(v => this.urgence.set(v.find(u => u.publication.id === p.id) ?? null)).catch(() => undefined);
      if (p.reseau === 'tiktok' && !p.reglages.confidentialite) {
        this.api.get<CreateurTikTok>('/connecteurs/tiktok/createur').then(c => this.createur.set(c)).catch(() => undefined);
      }
    }
  }

  // ---------- Libellés ----------

  media(p: Publication) {
    return p.media_type === 'video' ? (p.duree_s != null ? `Vidéo, ${duree(p.duree_s)}` : 'Vidéo') : 'Photo';
  }
  origine(p: Publication) {
    return ORIGINES_PUBLICATION[p.origine] ?? 'Équipe';
  }
  dateLongue(d: string | null) {
    return d ? `${dateJour(d)}, ${heure(d)}` : '';
  }
  jour(d: string | null) {
    return dateJour(d);
  }
  heure(d: string | null) {
    return heure(d);
  }
  dateHeure(d: string) {
    return dateHeure(d);
  }
  etape(e: string) {
    return ETAPES[e] ?? 'Autre étape';
  }
  confidentialiteNom(c: string) {
    return CONFIDENTIALITES[c] ?? c;
  }
  /** « aujourd'hui avant 18:00 » ou « le 24 décembre avant 18:00 ». */
  echeance(v: ValidationUrgente) {
    const d = new Date(v.expire_le);
    const jour = memeJour(d, new Date()) ? 'aujourd’hui' : 'le ' + d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
    return `${jour} avant ${heure(d)}`;
  }

  // ---------- Décisions ----------

  async valider() {
    const p = this.pub();
    if (!p || !this.pretAValider()) return;
    const u = this.urgence();
    const reglages = this.choisirConfidentialite() ? { ...p.reglages, confidentialite: this.confidentialite() } : null;
    await this.agir(
      () => u
        ? this.api.post<Publication>(`/publications/validations-urgentes/${u.id}/decision`, { decision: 'valider' })
        : this.api.post<Publication>(`/publications/${p.id}/decision`, { decision: 'valider', consentement: true, reglages }),
      u?.forcer ? 'La publication part maintenant.' : 'La publication est validée.',
    );
  }

  ouvrir(f: 'refus' | 'annulation') {
    this.motif.set('');
    this.erreurAction.set('');
    this.fenetre.set(f);
  }

  @HostListener('document:keydown.escape') fermer() {
    if (!this.envoi()) this.fenetre.set(null);
  }

  async refuser() {
    const p = this.pub();
    const motif = this.motif().trim();
    if (!p || !motif) return;
    const u = this.urgence();
    await this.agir(
      () => u
        ? this.api.post<Publication>(`/publications/validations-urgentes/${u.id}/decision`, { decision: 'refuser', motif })
        : this.api.post<Publication>(`/publications/${p.id}/decision`, { decision: 'refuser', motif }),
      'La publication est refusée.',
    );
  }

  async annuler() {
    const p = this.pub();
    if (!p) return;
    this.envoi.set(true);
    this.erreurAction.set('');
    try {
      await this.api.supprimer(`/publications/${p.id}`);
      this.fenetre.set(null);
      this.toast.show('La publication est annulée.');
      this.router.navigate(['/publications']);
    } catch (e) {
      this.erreurAction.set(lireErreur(e).message);
    } finally {
      this.envoi.set(false);
    }
  }

  private async agir(appel: () => Promise<Publication>, reussite: string) {
    this.envoi.set(true);
    this.erreurAction.set('');
    this.message.set('');
    try {
      const p = await appel();
      this.pub.set(p);
      this.urgence.set(null);
      this.accord.set(false);
      this.fenetre.set(null);
      this.message.set(reussite);
      this.chargerAutour(p);
    } catch (e) {
      this.erreurAction.set(lireErreur(e).message);
    } finally {
      this.envoi.set(false);
    }
  }
}
