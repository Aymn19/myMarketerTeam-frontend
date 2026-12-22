import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, lireErreur } from '../../core/api/api';
import { Profil } from '../../core/api/modeles';
import { Session } from '../../core/api/session';
import { ADRESSE_OFFRES, Droits, libelleTitre } from '../../core/droits';
import { CodeConfirmation } from '../../core/services/code-confirmation.service';
import { EntetePageComponent } from '../../shared/entete-page/entete-page.component';
import { IconeComponent } from '../../shared/icone/icone.component';

const MOT_DE_PASSE_MIN = 12;

/** Erreurs d'un formulaire : message général et messages par champ (`erreur.champs`). */
interface Erreurs {
  message: string;
  champs: Record<string, string>;
}

const SANS_ERREUR: Erreurs = { message: '', champs: {} };

function erreursDe(e: unknown): Erreurs {
  const err = lireErreur(e);
  const champs: Record<string, string> = {};
  for (const c of err.champs ?? []) champs[c.champ] = c.message;
  return { message: err.message, champs };
}

/**
 * Mon compte : profil (PATCH /moi), mot de passe et adresse e-mail. Les deux derniers
 * demandent un code de confirmation reçu par e-mail (fenêtre commune `CodeConfirmation`).
 */
@Component({
  selector: 'app-compte-page',
  imports: [FormsModule, EntetePageComponent, IconeComponent],
  templateUrl: './compte-page.component.html',
  styleUrl: './compte-page.component.scss',
})
export class ComptePageComponent {
  private api = inject(Api);
  private session = inject(Session);
  private codes = inject(CodeConfirmation);
  readonly droits = inject(Droits);
  readonly adresseOffres = ADRESSE_OFFRES;
  readonly minimum = MOT_DE_PASSE_MIN;

  readonly profil = this.session.profil;
  readonly titre = computed(() => libelleTitre(this.profil()?.titre) || 'Aucun');
  readonly role = computed(() =>
    this.profil()?.role_systeme === 'administrateur_entreprise' ? 'Administrateur' : 'Collaborateur');

  /** Message de réussite affiché en haut de la page. */
  message = signal('');

  // Profil
  prenom = this.profil()?.prenom ?? '';
  nom = this.profil()?.nom ?? '';
  telephone = this.profil()?.telephone ?? '';
  enregistrement = signal(false);
  erreursProfil = signal<Erreurs>(SANS_ERREUR);

  // Mot de passe
  ancien = '';
  nouveau = '';
  changementMdp = signal(false);
  erreursMdp = signal<Erreurs>(SANS_ERREUR);

  // Adresse e-mail
  nouvelEmail = '';
  motDePasseEmail = '';
  changementEmail = signal(false);
  erreursEmail = signal<Erreurs>(SANS_ERREUR);
  emailEnvoye = signal(false);

  async enregistrerProfil() {
    this.message.set('');
    const prenom = this.prenom.trim();
    const nom = this.nom.trim();
    if (!prenom || !nom) {
      this.erreursProfil.set({ message: '', champs: {
        ...(prenom ? {} : { prenom: 'Le prénom est obligatoire.' }),
        ...(nom ? {} : { nom: 'Le nom est obligatoire.' }),
      } });
      return;
    }
    this.enregistrement.set(true);
    this.erreursProfil.set(SANS_ERREUR);
    try {
      const p = await this.api.patch<Profil>('/moi', { prenom, nom, telephone: this.telephone.trim() });
      this.session.profil.set(p);
      this.message.set('Votre profil est enregistré.');
    } catch (e) {
      this.erreursProfil.set(erreursDe(e));
    } finally {
      this.enregistrement.set(false);
    }
  }

  async changerMotDePasse() {
    this.message.set('');
    const champs: Record<string, string> = {};
    if (!this.ancien) champs['ancien_mot_de_passe'] = 'Saisissez votre mot de passe actuel.';
    if (this.nouveau.length < MOT_DE_PASSE_MIN) champs['nouveau_mot_de_passe'] = `${MOT_DE_PASSE_MIN} caractères minimum.`;
    if (Object.keys(champs).length) {
      this.erreursMdp.set({ message: '', champs });
      return;
    }
    this.changementMdp.set(true);
    this.erreursMdp.set(SANS_ERREUR);
    const corps = { ancien_mot_de_passe: this.ancien, nouveau_mot_de_passe: this.nouveau };
    try {
      const fait = await this.codes.executer(entetes => this.api.post('/moi/mot-de-passe', corps, entetes).then(() => true));
      if (fait) {
        this.ancien = '';
        this.nouveau = '';
        this.message.set('Votre mot de passe est changé.');
      }
    } catch (e) {
      this.erreursMdp.set(erreursDe(e));
    } finally {
      this.changementMdp.set(false);
    }
  }

  async changerEmail() {
    this.message.set('');
    this.emailEnvoye.set(false);
    const email = this.nouvelEmail.trim();
    const champs: Record<string, string> = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) champs['nouvel_email'] = 'Saisissez une adresse e-mail valide.';
    if (!this.motDePasseEmail) champs['mot_de_passe'] = 'Saisissez votre mot de passe actuel.';
    if (Object.keys(champs).length) {
      this.erreursEmail.set({ message: '', champs });
      return;
    }
    this.changementEmail.set(true);
    this.erreursEmail.set(SANS_ERREUR);
    const corps = { nouvel_email: email, mot_de_passe: this.motDePasseEmail };
    try {
      const fait = await this.codes.executer(entetes => this.api.post('/moi/email', corps, entetes).then(() => true));
      if (fait) {
        this.motDePasseEmail = '';
        this.emailEnvoye.set(true);
      }
    } catch (e) {
      this.erreursEmail.set(erreursDe(e));
    } finally {
      this.changementEmail.set(false);
    }
  }
}
