import { Component, inject, input, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api, lireErreur } from '../../../core/api/api';

export const memesMotsDePasse = (g: AbstractControl): ValidationErrors | null =>
  g.get('password')?.value === g.get('confirm')?.value ? null : { mismatch: true };

/** Lien « mot de passe oublié » reçu par e-mail : /reinitialiser-mot-de-passe?jeton=… */
@Component({
  selector: 'app-reset',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <form class="auth-card wide" [formGroup]="form" (ngSubmit)="submit()">
      <img class="auth-logo seul-clair" src="/logos/logo-couleur-slogan.png" alt="myMarketerTeam, une équipe marketing à votre service" width="240" height="52"><img class="auth-logo seul-sombre" src="/logos/logo-clair-slogan.png" alt="myMarketerTeam, une équipe marketing à votre service" width="240" height="54">
      <h1>Nouveau mot de passe</h1>
      @if (fait()) {
        <div class="auth-ok" role="status">Votre mot de passe est changé : connectez-vous avec le nouveau.</div>
        <a class="btn btn-primary" style="display:inline-flex;align-items:center;justify-content:center;text-decoration:none" routerLink="/connexion">Se connecter</a>
      } @else if (!jeton()) {
        <div class="auth-err" role="alert">Ce lien est incomplet.</div>
        <a class="btn-tertiary" style="align-self:flex-start;display:inline-flex;align-items:center;text-decoration:none" routerLink="/mot-de-passe-oublie">Demander un nouveau lien</a>
      } @else {
        <p class="subtitle" style="margin-top:0">Choisissez le nouveau mot de passe de votre compte.</p>
        @if (error()) {
          <div class="auth-err" role="alert">{{ error() }}</div>
        }
        <div class="field">
          <label for="n-pass">Nouveau mot de passe *</label>
          <input id="n-pass" type="password" formControlName="password" autocomplete="new-password" [class.invalid]="bad('password')">
          <p class="hint" [class.err]="bad('password')">Au moins 12 caractères.</p>
        </div>
        <div class="field">
          <label for="n-confirm">Confirmer le mot de passe *</label>
          <input id="n-confirm" type="password" formControlName="confirm" autocomplete="new-password" [class.invalid]="bad('confirm') || mismatch">
          <p class="hint err">{{ mismatch ? 'Les mots de passe ne correspondent pas.' : '' }}</p>
        </div>
        <button type="submit" class="btn btn-primary" [disabled]="busy()">{{ busy() ? 'Enregistrement…' : 'Changer le mot de passe' }}</button>
        <a class="btn-tertiary" style="align-self:flex-start;display:inline-flex;align-items:center;text-decoration:none" routerLink="/mot-de-passe-oublie">Demander un nouveau lien</a>
      }
    </form>`
})
export class ResetComponent {
  private api = inject(Api);

  /** Paramètre ?jeton= du lien. */
  readonly jeton = input('');
  submitted = signal(false);
  busy = signal(false);
  fait = signal(false);
  error = signal('');

  form = inject(FormBuilder).nonNullable.group({
    password: ['', [Validators.required, Validators.minLength(12)]],
    confirm: ['', Validators.required],
  }, { validators: memesMotsDePasse });

  bad(c: 'password' | 'confirm') {
    return this.submitted() && this.form.controls[c].invalid;
  }

  get mismatch() {
    return this.submitted() && this.form.hasError('mismatch') && !!this.form.controls.confirm.value;
  }

  async submit() {
    this.submitted.set(true);
    this.error.set('');
    if (this.form.invalid || this.busy()) return;
    this.busy.set(true);
    try {
      await this.api.post('/auth/reinitialisation', {
        jeton: this.jeton(), nouveau_mot_de_passe: this.form.controls.password.value,
      });
      this.fait.set(true);
    } catch (e) {
      this.error.set(lireErreur(e).message);
    } finally {
      this.busy.set(false);
    }
  }
}
