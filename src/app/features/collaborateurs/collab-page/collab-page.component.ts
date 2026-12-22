import { NgTemplateOutlet } from '@angular/common';
import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, lireErreur } from '../../../core/api/api';
import { Collaborateur, TitreCode, TitreCollaborateur } from '../../../core/api/modeles';
import { Droits, libelleTitre } from '../../../core/droits';
import { EMAIL, Erreurs, SANS_ERREUR, erreursDe } from '../../../core/erreurs';
import { dateCourte } from '../../../core/libelles';
import { CodeConfirmation } from '../../../core/services/code-confirmation.service';
import { ToastService } from '../../../core/services/toast.service';
import { BadgeEtatComponent } from '../../../shared/badge-etat/badge-etat.component';
import { EntetePageComponent } from '../../../shared/entete-page/entete-page.component';
import { EtatListeComponent } from '../../../shared/etat-liste/etat-liste.component';
import { IconeComponent } from '../../../shared/icone/icone.component';

type Fenetre =
  | { type: 'inviter' }
  | { type: 'titre'; c: Collaborateur }
  | { type: 'desactiver'; c: Collaborateur };

/** Gestes permis sur une ligne ; l'administrateur n'en a aucun sur lui-même. */
export function gestes(c: Collaborateur) {
  const membre = c.role_systeme === 'collaborateur';
  return {
    titre: membre,
    // Le serveur n'envoie un nouveau lien qu'à une invitation pas encore acceptée.
    renvoyer: membre && c.statut === 'invitation',
    // Il ignore aussi la désactivation d'une invitation : on ne la propose pas.
    desactiver: membre && c.statut === 'actif',
    reactiver: membre && c.statut === 'desactive',
  };
}

/**
 * Collaborateurs (GET /entreprise/collaborateurs) : réservé à l'administrateur de l'entreprise,
 * dans toutes les offres. Inviter avec un titre (ses permissions sont affichées), changer le
 * titre, désactiver ou réactiver (code de confirmation), renvoyer l'invitation.
 */
@Component({
  selector: 'app-collab-page',
  imports: [FormsModule, NgTemplateOutlet, BadgeEtatComponent, EntetePageComponent, EtatListeComponent, IconeComponent],
  templateUrl: './collab-page.component.html',
  styleUrl: './collab-page.component.scss',
})
export class CollabPageComponent {
  private api = inject(Api);
  private codes = inject(CodeConfirmation);
  private toast = inject(ToastService);
  readonly droits = inject(Droits);
  readonly date = dateCourte;
  readonly titreDe = (t: string | null) => libelleTitre(t) || 'Sans titre';
  readonly role = (c: Collaborateur) => (c.role_systeme === 'collaborateur' ? 'Collaborateur' : 'Administrateur');
  readonly gestes = gestes;

  etat = signal<'chargement' | 'erreur' | 'pret'>('chargement');
  erreur = signal('');
  liste = signal<Collaborateur[]>([]);
  titres = signal<TitreCollaborateur[]>([]);

  fenetre = signal<Fenetre | null>(null);
  envoi = signal(false);
  erreurs = signal<Erreurs>(SANS_ERREUR);
  /** Saisie de l'invitation. */
  prenom = '';
  nom = '';
  email = '';
  titreChoisi = signal<TitreCode | null>(null);
  renvoi = signal<string | null>(null);

  readonly permissions = computed(() => this.titres().find(t => t.code === this.titreChoisi())?.permissions ?? []);

  constructor() {
    if (this.droits.administrateur()) void this.charger();
  }

  async charger() {
    this.etat.set('chargement');
    try {
      const [liste, titres] = await Promise.all([
        this.api.get<Collaborateur[]>('/entreprise/collaborateurs'),
        this.api.get<TitreCollaborateur[]>('/entreprise/collaborateurs/titres'),
      ]);
      this.liste.set(liste);
      this.titres.set(titres);
      this.etat.set('pret');
    } catch (e) {
      this.erreur.set(lireErreur(e).message);
      this.etat.set('erreur');
    }
  }

  ouvrirInvitation() {
    this.prenom = '';
    this.nom = '';
    this.email = '';
    this.titreChoisi.set(null);
    this.ouvrir({ type: 'inviter' });
  }

  ouvrirTitre(c: Collaborateur) {
    this.titreChoisi.set(c.titre);
    this.ouvrir({ type: 'titre', c });
  }

  ouvrirDesactivation(c: Collaborateur) {
    this.ouvrir({ type: 'desactiver', c });
  }

  private ouvrir(f: Fenetre) {
    this.erreurs.set(SANS_ERREUR);
    this.fenetre.set(f);
  }

  @HostListener('document:keydown.escape') fermer() {
    if (!this.envoi() && !this.codes.demande()) this.fenetre.set(null);
  }

  private remplacer(c: Collaborateur) {
    this.liste.update(l => (l.some(x => x.id === c.id) ? l.map(x => (x.id === c.id ? c : x)) : [...l, c]));
  }

  async inviter() {
    const champs: Record<string, string> = {};
    if (!this.prenom.trim()) champs['prenom'] = 'Le prénom est obligatoire.';
    if (!this.nom.trim()) champs['nom'] = 'Le nom est obligatoire.';
    if (!EMAIL.test(this.email.trim())) champs['email'] = 'Indiquez une adresse e-mail valide.';
    if (!this.titreChoisi()) champs['titre'] = 'Choisissez un titre.';
    if (Object.keys(champs).length) {
      this.erreurs.set({ message: '', champs });
      return;
    }
    await this.envoyer(async () => {
      const c = await this.api.post<Collaborateur>('/entreprise/collaborateurs', {
        prenom: this.prenom.trim(), nom: this.nom.trim(), email: this.email.trim(), titre: this.titreChoisi(),
      });
      this.remplacer(c);
      this.toast.show(`Invitation envoyée à ${c.email}.`);
      return true;
    });
  }

  async changerTitre() {
    const f = this.fenetre();
    const titre = this.titreChoisi();
    if (f?.type !== 'titre' || !titre) return;
    if (titre === f.c.titre) { this.fenetre.set(null); return; }
    await this.envoyer(async () => {
      const c = await this.codes.executer(h => this.api.patch<Collaborateur>(`/entreprise/collaborateurs/${f.c.id}`, { titre }, h));
      if (!c) return false;
      this.remplacer(c);
      this.toast.show(`${c.prenom} ${c.nom} est maintenant ${libelleTitre(c.titre).toLowerCase()}.`);
      return true;
    });
  }

  async desactiver() {
    const f = this.fenetre();
    if (f?.type !== 'desactiver') return;
    await this.envoyer(() => this.activer(f.c, false));
  }

  /** Réactiver : sans fenêtre, le code de confirmation suffit. */
  async reactiver(c: Collaborateur) {
    this.erreurs.set(SANS_ERREUR);
    try {
      await this.activer(c, true);
    } catch (e) {
      this.toast.show(lireErreur(e).message);
    }
  }

  private async activer(cible: Collaborateur, actif: boolean) {
    const c = await this.codes.executer(h => this.api.patch<Collaborateur>(`/entreprise/collaborateurs/${cible.id}`, { actif }, h));
    if (!c) return false;
    this.remplacer(c);
    this.toast.show(actif ? `${c.prenom} ${c.nom} peut de nouveau se connecter.` : `${c.prenom} ${c.nom} est désactivé.`);
    return true;
  }

  async renvoyer(c: Collaborateur) {
    this.renvoi.set(c.id);
    try {
      await this.api.post(`/entreprise/collaborateurs/${c.id}/invitation`);
      this.toast.show(`Un nouveau lien d'activation a été envoyé à ${c.email}.`);
    } catch (e) {
      this.toast.show(lireErreur(e).message);
    } finally {
      this.renvoi.set(null);
    }
  }

  /** Envoi depuis une fenêtre : elle se ferme si l'appel aboutit, sinon l'erreur s'y affiche. */
  private async envoyer(appel: () => Promise<boolean>) {
    this.envoi.set(true);
    this.erreurs.set(SANS_ERREUR);
    try {
      if (await appel()) this.fenetre.set(null);
    } catch (e) {
      this.erreurs.set(erreursDe(e));
    } finally {
      this.envoi.set(false);
    }
  }
}
