import { Component, OnInit, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, lireErreur } from '../../../core/api/api';

/**
 * Lien reçu par e-mail pour confirmer une nouvelle adresse : /confirmer-nouvel-email.
 * (Le lien d'inscription, /confirmer-email, fait aussi choisir le mot de passe :
 * voir ActivationComponent.)
 */
@Component({
  selector: 'app-lien',
  imports: [RouterLink],
  template: `
    <div class="auth-card wide">
      <img class="auth-logo seul-clair" src="/logos/logo-couleur-slogan.png" alt="myMarketerTeam, une équipe marketing à votre service" width="240" height="52"><img class="auth-logo seul-sombre" src="/logos/logo-clair-slogan.png" alt="myMarketerTeam, une équipe marketing à votre service" width="240" height="54">
      <h1>Confirmation de votre nouvelle adresse</h1>
      @if (fait()) {
        <div class="auth-ok" role="status">Votre nouvelle adresse est enregistrée : connectez-vous avec elle.</div>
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

  /** Paramètre ?jeton= du lien. */
  readonly jeton = input('');
  fait = signal(false);
  error = signal('');

  async ngOnInit() {
    if (!this.jeton()) {
      this.error.set('Ce lien est incomplet.');
      return;
    }
    try {
      await this.api.post('/moi/email/confirmation', { jeton: this.jeton() });
      this.fait.set(true);
    } catch (e) {
      this.error.set(lireErreur(e).message);
    }
  }
}
