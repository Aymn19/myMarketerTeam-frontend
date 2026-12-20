import { Component, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api, lireErreur } from '../../../core/api/api';
import { memesMotsDePasse } from '../reset/reset.component';

/** Lien d'invitation d'un collaborateur : /activer-compte?jeton=… ; il choisit son mot de passe. */
@Component({
  selector: 'app-activation',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <form class="auth-card wide" [formGroup]="form" (ngSubmit)="submit()">
      <span class="auth-brand">myMarketerTeam</span>
      <h1>Activer votre compte</h1>
      @if (fait()) {
        <div class="auth-ok" role="status">Votre compte est activé : vous pouvez vous connecter.</div>
        <a class="btn btn-primary" style="display:inline-flex;align-items:center;justify-content:center;text-decoration:none" routerLink="/connexion">Se connecter</a>
      } @else if (!jeton()) {
        <div class="auth-err" role="alert">Ce lien est incomplet.</div>
      } @else {
        <p class="subtitle" style="margin-top:0">Choisissez le mot de passe de votre compte myMarketerTeam.</p>
        @if (error()) {
          <div class="auth-err" role="alert">{{ error() }}</div>
        }
        <div class="field">
          <label for="a-pass">Mot de passe *</label>
          <input id="a-pass" type="password" formControlName="password" autocomplete="new-password" [class.invalid]="bad('password')">
          <p class="hint" [class.err]="bad('password')">Au moins 12 caractères.</p>
        </div>
        <div class="field">
          <label for="a-confirm">Confirmer le mot de passe *</label>
          <input id="a-confirm" type="password" formControlName="confirm" autocomplete="new-password" [class.invalid]="bad('confirm') || mismatch">
          <p class="hint err">{{ mismatch ? 'Les mots de passe ne correspondent pas.' : '' }}</p>
        </div>
        <label class="note" style="display:flex;gap:8px;align-items:flex-start;font-size:13px;line-height:18px">
          <input type="checkbox" formControlName="accord">
          <span>J’accepte l’accord d’utilisation@if (accordVersion()) { (version {{ accordVersion() }})}, y compris l’apprentissage sur les données anonymisées. *</span>
        </label>
        @if (bad('accord')) {
          <p class="hint err" style="margin-top:-8px">Vous devez accepter l’accord d’utilisation.</p>
        }
        <button type="submit" class="btn btn-primary" [disabled]="busy()">{{ busy() ? 'Activation…' : 'Activer mon compte' }}</button>
      }
    </form>`
})
export class ActivationComponent {
  private api = inject(Api);

  /** Paramètre ?jeton= du lien. */
  readonly jeton = input('');
  accordVersion = signal('');
  submitted = signal(false);
  busy = signal(false);
  fait = signal(false);
  error = signal('');

  form = inject(FormBuilder).nonNullable.group({
    password: ['', [Validators.required, Validators.minLength(12)]],
    confirm: ['', Validators.required],
    accord: [false, Validators.requiredTrue],
  }, { validators: memesMotsDePasse });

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

  bad(c: 'password' | 'confirm' | 'accord') {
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
      const version = await this.chargerAccord();
      if (!version) {
        this.error.set('L’accord d’utilisation n’a pas pu être chargé. Réessayez dans un instant.');
        return;
      }
      await this.api.post('/inscription/activation', {
        jeton: this.jeton(), mot_de_passe: this.form.controls.password.value,
        accord_accepte: true, accord_version: version,
      });
      this.fait.set(true);
    } catch (e) {
      this.error.set(lireErreur(e).message);
    } finally {
      this.busy.set(false);
    }
  }
}
