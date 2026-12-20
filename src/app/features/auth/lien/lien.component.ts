import { Component, OnInit, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, lireErreur } from '../../../core/api/api';

/**
 * Liens reçus par e-mail pour confirmer une adresse :
 * /confirmer-email (inscription) et /confirmer-nouvel-email (changement d'adresse).
 */
@Component({
  selector: 'app-lien',
  imports: [RouterLink],
  template: `
    <div class="auth-card wide">
      <span class="auth-brand">myMarketerTeam</span>
      <h1>{{ mode() === 'inscription' ? 'Confirmation de votre adresse' : 'Confirmation de votre nouvelle adresse' }}</h1>
      @if (fait()) {
        <div class="auth-ok" role="status">
          {{ mode() === 'inscription'
            ? 'Votre adresse est confirmée : vous pouvez vous connecter.'
            : 'Votre nouvelle adresse est enregistrée : connectez-vous avec elle.' }}
        </div>
        <a class="btn btn-primary" style="display:inline-flex;align-items:center;justify-content:center;text-decoration:none" routerLink="/connexion">Se connecter</a>
      } @else if (error()) {
        <div class="auth-err" role="alert">{{ error() }}</div>
        <a class="btn-tertiary" style="align-self:flex-start;display:inline-flex;align-items:center;text-decoration:none" routerLink="/connexion">Aller à la connexion</a>
      } @else {
        <p class="subtitle" style="margin-top:0">Vérification en cours…</p>
      }
    </div>`
})
export class LienComponent implements OnInit {
  private api = inject(Api);

  /** Paramètre ?jeton= du lien ; le mode vient des données de la route. */
  readonly jeton = input('');
  readonly mode = input<'inscription' | 'changement'>('inscription');
  fait = signal(false);
  error = signal('');

  async ngOnInit() {
    if (!this.jeton()) {
      this.error.set('Ce lien est incomplet.');
      return;
    }
    const chemin = this.mode() === 'inscription' ? '/inscription/confirmation' : '/moi/email/confirmation';
    try {
      await this.api.post(chemin, { jeton: this.jeton() });
      this.fait.set(true);
    } catch (e) {
      this.error.set(lireErreur(e).message);
    }
  }
}
