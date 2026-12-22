import { Component, DestroyRef, ElementRef, HostListener, computed, effect, inject, signal, viewChild } from '@angular/core';
import { CodeConfirmation } from '../../core/services/code-confirmation.service';

/** Fenêtre « code de confirmation », ouverte par le service CodeConfirmation. */
@Component({
  selector: 'app-code-confirmation',
  template: `
    @if (svc.demande(); as d) {
      <div class="voile">
        <form class="dialogue" role="dialog" aria-modal="true" aria-labelledby="code-titre" (submit)="confirmer($event)">
          <h2 id="code-titre">Confirmez avec votre code</h2>
          @if (d.destinataire) {
            <p>Un code a été envoyé à <span class="adr">{{ d.destinataire }}</span>. Il est valable 2 minutes.</p>
          } @else {
            <p>Envoi du code à votre adresse e-mail…</p>
          }
          <label class="champ">Code de confirmation
            <input #champ class="saisie code" inputmode="numeric" autocomplete="one-time-code" maxlength="6"
                   [value]="code()" (input)="code.set(champ.value)"
                   [attr.aria-invalid]="d.erreur && !expire() ? 'true' : null"
                   [attr.aria-describedby]="d.erreur && !expire() ? 'code-err' : null">
            @if (d.erreur && !expire()) { <span id="code-err" class="err" role="alert">{{ d.erreur }}</span> }
          </label>
          <div class="rang entre">
            @if (expire()) {
              <span class="petit expire" role="alert">{{ d.erreur || 'Ce code a expiré.' }}</span>
            } @else if (d.destinataire) {
              <span class="petit muet">Expire dans {{ reste() }}</span>
            } @else { <span></span> }
            <button type="button" class="btn t" [disabled]="d.enCours" (click)="svc.renvoyer()">Renvoyer le code</button>
          </div>
          <div class="rang plein">
            <button type="submit" class="btn p" [disabled]="expire() || d.enCours || !code().trim()">Confirmer</button>
            <button type="button" class="btn" (click)="svc.annuler()">Annuler</button>
          </div>
        </form>
      </div>
    }`,
  styles: [`
    .adr{font-weight:500;overflow-wrap:anywhere}
    .code{font-size:22px;letter-spacing:6px}
    .expire{color:var(--erreur)}
  `],
})
export class CodeConfirmationComponent {
  readonly svc = inject(CodeConfirmation);
  readonly code = signal('');
  private readonly maintenant = signal(Date.now());
  private readonly champ = viewChild<ElementRef<HTMLInputElement>>('champ');

  /** Temps restant ; au-delà, seul le renvoi est possible. */
  readonly expire = computed(() => {
    const d = this.svc.demande();
    return !!d && (d.perime || (d.expireLe > 0 && this.maintenant() >= d.expireLe));
  });
  readonly reste = computed(() => {
    const d = this.svc.demande();
    const s = Math.max(0, Math.ceil(((d?.expireLe ?? 0) - this.maintenant()) / 1000));
    const min = Math.floor(s / 60);
    return min ? `${min} min ${s % 60} s` : `${s} s`;
  });

  constructor() {
    const minuterie = setInterval(() => this.maintenant.set(Date.now()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(minuterie));
    // Nouveau code : champ vidé, focus dessus.
    let dernier = 0;
    effect(() => {
      const d = this.svc.demande();
      if (!d) { this.code.set(''); dernier = 0; return; }
      if (d.expireLe !== dernier) {
        dernier = d.expireLe;
        this.code.set('');
        queueMicrotask(() => this.champ()?.nativeElement.focus());
      }
    });
  }

  confirmer(e: Event): void {
    e.preventDefault();
    if (!this.expire() && this.code().trim()) this.svc.valider(this.code());
  }

  @HostListener('document:keydown.escape')
  echap(): void {
    if (this.svc.demande()) this.svc.annuler();
  }
}
