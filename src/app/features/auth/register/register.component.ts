import { Component, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api, lireErreur } from '../../../core/api/api';
import { Offre } from '../../../core/api/modeles';

/** Motif de téléphone accepté par le serveur (MOTIF_TELEPHONE). */
export const TELEPHONE = /^\+?[0-9][0-9 ().-]{5,24}$/;

/** Pays ouverts à l'inscription (code ISO). */
export const PAYS = [
  { code: 'TN', nom: 'Tunisie' },
  { code: 'CG', nom: 'Congo (Brazzaville)' },
];

export const OFFRES: { code: Offre; nom: string; detail: string }[] = [
  { code: 'free', nom: 'Gratuite', detail: 'Une publication par semaine, équipe d’agents réduite, Facebook uniquement.' },
  { code: 'standard', nom: 'Standard', detail: 'Toute l’équipe d’agents, publications sans limite.' },
  { code: 'premium', nom: 'Premium', detail: 'Tout le Standard, environnement dédié à votre entreprise.' },
];

// Vérifie que les deux mots de passe sont identiques
const sameAsPassword = (g: AbstractControl): ValidationErrors | null =>
  g.get('password')?.value === g.get('confirm')?.value ? null : { mismatch: true };

/** Étape 1 de l'inscription : POST /v1/inscription, puis lien de confirmation par e-mail. */
@Component({
  selector: 'app-register',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './register.component.html'
})
export class RegisterComponent {
  private fb = inject(FormBuilder);
  private api = inject(Api);

  countries = PAYS;
  offers = OFFRES;
  plan = signal<Offre>('standard');
  submitted = signal(false);
  busy = signal(false);
  error = signal('');
  sent = signal('');
  accordVersion = signal('');

  form = this.fb.nonNullable.group({
    prenom: ['', Validators.required],
    nom: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    telephone: ['', [Validators.required, Validators.pattern(TELEPHONE)]],
    org: ['', Validators.required],
    country: ['TN', Validators.required],
    password: ['', [Validators.required, Validators.minLength(12)]],
    confirm: ['', Validators.required],
    accord: [false, Validators.requiredTrue],
  }, { validators: sameAsPassword });

  constructor() {
    this.chargerAccord().catch(e => this.error.set(lireErreur(e).message));
  }

  /** Version de l'accord exigée par le serveur ; redemandée à l'envoi si le premier appel a échoué. */
  private async chargerAccord(): Promise<string> {
    if (!this.accordVersion()) {
      const a = await this.api.get<{ version: string }>('/inscription/accord');
      this.accordVersion.set(a?.version ?? '');
    }
    return this.accordVersion();
  }

  bad(c: 'prenom' | 'nom' | 'email' | 'telephone' | 'org' | 'password' | 'confirm' | 'accord') {
    return this.submitted() && this.form.controls[c].invalid;
  }

  get mismatch() {
    return this.submitted() && this.form.hasError('mismatch') && !!this.form.controls.confirm.value;
  }

  async submit() {
    this.submitted.set(true);
    this.error.set('');
    if (this.form.invalid || this.busy()) return;
    const v = this.form.getRawValue();
    this.busy.set(true);
    try {
      if (!(await this.chargerAccord())) {
        this.error.set('L’accord d’utilisation n’a pas pu être chargé. Réessayez dans un instant.');
        return;
      }
      const r = await this.api.post<{ message: string }>('/inscription', {
        prenom: v.prenom.trim(), nom: v.nom.trim(), email: v.email.trim(), telephone: v.telephone.trim(),
        nom_organisation: v.org.trim(), pays: v.country, mot_de_passe: v.password, offre: this.plan(),
        accord_accepte: true, accord_version: this.accordVersion(),
      });
      this.sent.set(r.message);
    } catch (e) {
      this.error.set(lireErreur(e).message);
    } finally {
      this.busy.set(false);
    }
  }
}
