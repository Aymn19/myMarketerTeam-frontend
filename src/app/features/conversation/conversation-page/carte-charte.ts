import { Component, computed, inject, input, output, signal } from '@angular/core';
import { Api, lireErreur } from '../../../core/api/api';
import { ActionCharte, CharteLogo, LogoCree } from '../../../core/api/modeles';

const LIBELLES: Partial<Record<ActionCharte, string>> = {
  continuer: 'Passer aux logos',
  garder_logo: 'Garder ce logo',
  reessayer: 'Réessayer',
  ignorer: 'Garder la version précédente',
  produire_pdf: 'Produire le PDF',
  valider: 'Valider la charte et le logo',
  corriger_charte: 'Corriger la charte',
  corriger_logo: 'Corriger le logo',
  abandonner: 'Arrêter pour le moment',
};

const DIRECTIONS: Record<LogoCree['direction'], string> = {
  A: 'A · typographique',
  B: 'B · symbole et nom',
  C: 'C · emblème',
  depose: 'Votre fichier',
};

const ETAPES: Record<string, string> = {
  collecte: 'Questions',
  charte_v1: 'Première charte',
  logos: 'Logos',
  choix_logo: 'Choix du logo',
  charte_finale: 'Charte finale',
  validee: 'Validée',
};

/**
 * Étape de la création guidée de la charte et du logo, dans la conversation.
 * Seuls les gestes renvoyés par le serveur (`actions`) sont proposés ; il les revérifie à chaque clic.
 */
@Component({
  selector: 'app-carte-charte',
  template: `
    @let c = creation();
    <section class="card" aria-label="Création de la charte et du logo">
      <header class="card-head">
        <h3>Charte graphique et logo</h3>
        <span class="badge" [class.ok]="c.etape === 'validee'">{{ etape() }}</span>
      </header>

      @if (apercu(); as v) {
        <ul class="swatches">
          @for (x of v.contenu.couleurs; track $index) {
            <li><span class="swatch" [style.background]="x.hexa"></span><strong dir="auto">{{ x.nom }}</strong><small>{{ x.hexa }}</small></li>
          }
        </ul>
        <p class="small" dir="auto">Titres : {{ v.contenu.typographies.titres.famille }} · Textes : {{ v.contenu.typographies.texte.famille }}</p>
        <p class="small" dir="auto">Ton : {{ v.contenu.ton.adjectifs.join(', ') }}</p>
      }

      @if (logos().length) {
        <div class="logos">
          @for (x of logos(); track x.id) {
            <figure>
              <img [src]="x.url" [alt]="'Logo ' + directions[x.direction]" loading="lazy">
              <figcaption>{{ directions[x.direction] }}</figcaption>
              @if (x.controle === 'faux') { <small class="bad">Nom mal écrit : ce logo ne peut pas être retenu.</small> }
              @if (x.controle === 'en_attente_controle') { <small class="muted">Nom pas encore vérifié</small> }
              @if (peut('choisir_logo') && x.selectionnable) {
                <button type="button" class="btn-secondary" [disabled]="busy()" (click)="faire('choisir_logo', { logo_id: x.id })">Choisir ce logo</button>
              }
            </figure>
          }
        </div>
      }

      @if (principale() || autres().length || peut('deposer_logo')) {
        <div class="actions">
          @if (principale(); as a) {
            <button type="button" class="btn-primary" [disabled]="busy()" (click)="faire(a)">{{ libelles[a] }}</button>
          }
          @for (a of autres(); track a) {
            @if (a === 'corriger_charte' || a === 'corriger_logo') {
              <button type="button" class="btn-link" [attr.aria-expanded]="correction() === a" [disabled]="busy()"
                      (click)="correction.set(correction() === a ? null : a)">
                {{ libelles[a] }} ({{ a === 'corriger_charte' ? c.revisions_restantes : c.corrections_restantes }} restantes)
              </button>
            } @else {
              <button type="button" class="btn-link" [disabled]="busy()" (click)="faire(a)">{{ libelles[a] }}</button>
            }
          }
          @if (peut('deposer_logo')) {
            <button type="button" class="btn-link" [disabled]="busy()" (click)="fichier.click()">Déposer mon logo</button>
            <input #fichier type="file" accept="image/png,image/jpeg,image/webp" hidden (change)="deposer(fichier)">
          }
        </div>
      }

      @if (correction(); as a) {
        <div class="correction">
          <label for="correction-charte">Que faut-il changer ?</label>
          <textarea id="correction-charte" rows="3" maxlength="4000" dir="auto" #texte (input)="saisie.set(texte.value)"></textarea>
          <button type="button" class="btn-secondary" [disabled]="busy() || saisie().trim().length < 3"
                  (click)="faire(a, { texte: saisie().trim() })">Envoyer la correction</button>
        </div>
      }

      @if (erreur()) { <p class="alert-error" role="alert">{{ erreur() }}</p> }
    </section>
  `,
  styleUrl: './carte-charte.scss',
})
export class CarteCharte {
  private api = inject(Api);
  etat = input.required<CharteLogo>();
  avance = output<CharteLogo>();

  readonly libelles = LIBELLES;
  readonly directions = DIRECTIONS;
  readonly etapes = ETAPES;
  busy = signal(false);
  erreur = signal('');
  correction = signal<ActionCharte | null>(null);
  saisie = signal('');

  creation = computed(() => this.etat().creation!);
  etape = computed(() => ETAPES[this.creation().etape] || this.creation().etape);
  derniere = computed(() => this.creation().versions.at(-1) ?? null);
  apercu = computed(() => (['charte_v1', 'charte_finale', 'validee'].includes(this.creation().etape) ? this.derniere() : null));
  /** Logos à choisir, sinon le logo retenu. */
  logos = computed(() => {
    const c = this.creation();
    if (c.etape === 'charte_v1') return [];
    return c.logos.filter(x => (c.logo_id ? x.id === c.logo_id : x.statut === 'propose'));
  });
  /** Un seul bouton principal par carte : le geste qui fait avancer la création. */
  principale = computed(() =>
    (['valider', 'continuer', 'garder_logo', 'reessayer', 'produire_pdf'] as const).find(a => this.peut(a)) ?? null);
  autres = computed(() =>
    (['ignorer', 'corriger_charte', 'corriger_logo', 'abandonner'] as const).filter(a => this.peut(a)));

  peut(action: ActionCharte) {
    return this.creation().actions.includes(action);
  }

  faire(action: ActionCharte, champs: { logo_id?: string; texte?: string } = {}) {
    const c = this.creation();
    // La validation porte sur ce que la personne a sous les yeux.
    const vus = action === 'valider' ? { version: this.derniere()?.numero, logo_id: c.logo_id } : {};
    return this.appeler(() => this.api.post<CharteLogo>('/charte-logo/actions', { action, tour: c.tour, ...vus, ...champs }));
  }

  async deposer(champ: HTMLInputElement) {
    const fichier = champ.files?.[0];
    champ.value = '';
    if (fichier) await this.appeler(() => this.api.posterFichier<CharteLogo>(`/charte-logo/logo?tour=${this.creation().tour}`, fichier));
  }

  private async appeler(appel: () => Promise<CharteLogo>) {
    this.busy.set(true);
    this.erreur.set('');
    try {
      const etat = await appel();
      this.saisie.set('');
      this.correction.set(null);
      this.avance.emit(etat);
    } catch (e) {
      this.erreur.set(lireErreur(e).message);
    } finally {
      this.busy.set(false);
    }
  }
}
