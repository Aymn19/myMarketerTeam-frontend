import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { Api, lireErreur } from '../../../core/api/api';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';

interface Controle {
  resultat: 'conforme' | 'alerte' | 'bloquant';
  motifs: string[];
}

interface FenetreUrgente {
  id: string;
  publication: {
    id: string;
    reseau: string;
    texte: string;
    media_type: string;
    media_lien: string;
    prevue_le: string;
    reglages: { confidentialite: string };
    controle_marque: Controle | null;
  };
  motif_urgence: string;
  forcer: boolean;
  expire_le: string;
}

const RESEAUX: Record<string, string> = { tiktok: 'TikTok', facebook: 'Facebook' };
const VISIBILITES: Record<string, string> = {
  PUBLIC_TO_EVERYONE: 'Tout le monde',
  MUTUAL_FOLLOW_FRIENDS: 'Amis',
  FOLLOWER_OF_CREATOR: 'Abonnés',
  SELF_ONLY: 'Moi seulement (privée)',
  PUBLIC_PAGE: 'Publique (Page Facebook)',
};
const CONTROLES: Record<Controle['resultat'], { mot: string; ton: 'ok' | 'warn' | 'bad' }> = {
  conforme: { mot: 'Conforme', ton: 'ok' },
  alerte: { mot: 'À vérifier', ton: 'warn' },
  bloquant: { mot: 'Bloquant', ton: 'bad' },
};

/**
 * Fenêtre de validation urgente d'une publication, demandée par Léo dans la conversation.
 * Seul le bouton « Valider » valide : Échap ou un clic à côté valent « plus tard », et la
 * publication reste à valider. La fenêtre expire à l'heure fixée par le serveur.
 */
@Component({
  selector: 'app-validation-urgente',
  host: { '(document:keydown.escape)': 'echap()' },
  template: `
    @if (courante(); as f) {
      <div class="veil" (click)="plusTard(f)">
        <section class="card window" role="dialog" aria-modal="true" aria-labelledby="titre-urgence" (click)="$event.stopPropagation()">
          <header class="card-head">
            <h3 id="titre-urgence">Publication {{ reseau(f.publication.reseau) }} à valider</h3>
            <span class="badge warn">Urgent</span>
          </header>
          @if (f.motif_urgence) { <p class="small muted-text" dir="auto">{{ f.motif_urgence }}</p> }

          @if (f.publication.media_type === 'photo') {
            <img class="preview" [src]="f.publication.media_lien" alt="Visuel qui sera publié">
          } @else {
            <video class="preview" [src]="f.publication.media_lien" controls></video>
          }
          <p class="post" dir="auto">{{ f.publication.texte }}</p>

          <dl class="facts">
            <div><dt>Publication</dt><dd>{{ f.forcer ? 'Immédiate, dès votre validation' : date(f.publication.prevue_le) }}</dd></div>
            <div><dt>Visibilité</dt><dd>{{ visibilite(f.publication.reglages.confidentialite) }}</dd></div>
            @if (f.publication.controle_marque; as c) {
              <div><dt>Image de marque</dt><dd><span class="badge" [class]="controles[c.resultat].ton">{{ controles[c.resultat].mot }}</span></dd></div>
            }
          </dl>
          @if (f.publication.controle_marque?.motifs?.length) {
            <ul class="reasons">@for (m of f.publication.controle_marque!.motifs; track m) { <li dir="auto">{{ m }}</li> }</ul>
          }
          @if (f.publication.reseau === 'tiktok') {
            <p class="muted">Sur TikTok, la publication reste privée tant que l’audit de la plateforme n’est pas obtenu.</p>
          }

          @if (refus()) {
            <label class="label" for="motif-refus">Motif du refus</label>
            <textarea id="motif-refus" rows="2" dir="auto" #motif (input)="raison.set(motif.value)"></textarea>
          }

          <p class="muted clock">Fenêtre ouverte encore {{ restant() }}. Ensuite, la publication reste à valider.</p>

          <div class="actions">
            @if (refus()) {
              <button type="button" class="btn-link" [disabled]="busy()" (click)="refus.set(false)">Retour</button>
              <button type="button" class="btn-secondary" [disabled]="busy()" (click)="decider(f, 'refuser')">Confirmer le refus</button>
            } @else {
              <button type="button" class="btn-link" [disabled]="busy()" (click)="refus.set(true)">Refuser</button>
              <button type="button" class="btn-secondary" [disabled]="busy()" (click)="decider(f, 'modifier')">Modifier</button>
              <button type="button" class="btn-primary" [disabled]="busy() || f.publication.controle_marque?.resultat === 'bloquant'"
                      (click)="decider(f, 'valider')">Valider</button>
            }
          </div>
          @if (erreur()) { <p class="alert-error" role="alert">{{ erreur() }}</p> }
        </section>
      </div>
    }
  `,
  styleUrl: './validation-urgente.scss',
})
export class ValidationUrgente {
  private api = inject(Api);
  private auth = inject(AuthService);
  private toast = inject(ToastService);

  readonly controles = CONTROLES;
  fenetres = signal<FenetreUrgente[]>([]);
  /** Fenêtres reportées dans cet onglet : elles ne se rouvrent pas. */
  private ecartees = signal<ReadonlySet<string>>(new Set());
  private maintenant = signal(Date.now());
  refus = signal(false);
  raison = signal('');
  busy = signal(false);
  erreur = signal('');

  courante = computed(() =>
    this.fenetres().find(f => !this.ecartees().has(f.id) && new Date(f.expire_le).getTime() > this.maintenant()) ?? null);

  restant = computed(() => {
    const f = this.courante();
    if (!f) return '';
    const s = Math.max(0, Math.round((new Date(f.expire_le).getTime() - this.maintenant()) / 1000));
    return `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`;
  });

  constructor() {
    void this.charger();
    const releve = setInterval(() => void this.charger(), 10000);
    const horloge = setInterval(() => this.maintenant.set(Date.now()), 1000);
    inject(DestroyRef).onDestroy(() => { clearInterval(releve); clearInterval(horloge); });
  }

  reseau(code: string) { return RESEAUX[code] ?? code; }
  visibilite(code: string) { return VISIBILITES[code] ?? code; }
  date(iso: string) {
    return 'Le ' + new Date(iso).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' });
  }

  async charger() {
    if (!this.auth.can('publications:valider')) { this.fenetres.set([]); return; }
    try {
      this.fenetres.set(await this.api.get<FenetreUrgente[]>('/publications/validations-urgentes'));
    } catch { /* relevé suivant dans 10 s : une coupure passagère n'ouvre ni ne ferme rien */ }
  }

  echap() {
    const f = this.courante();
    if (f) void this.plusTard(f);
  }

  /** Échap ou clic à côté : jamais une validation. */
  async plusTard(f: FenetreUrgente) {
    if (this.busy()) return;
    this.fermer(f);
    await this.api.post(`/publications/validations-urgentes/${f.id}/decision`, { decision: 'plus_tard' }).catch(() => undefined);
    this.toast.show('Reportée : la publication reste à valider.');
  }

  async decider(f: FenetreUrgente, decision: 'valider' | 'refuser' | 'modifier') {
    this.busy.set(true);
    this.erreur.set('');
    try {
      await this.api.post(`/publications/validations-urgentes/${f.id}/decision`,
        { decision, motif: decision === 'refuser' ? this.raison().trim() : null });
      this.fermer(f);
      if (decision === 'modifier') {
        this.toast.show('La publication reste à valider : la page Publications n’existe pas encore dans cette interface.');
      } else {
        this.toast.show(decision === 'refuser' ? 'Publication refusée.'
          : f.forcer ? 'Validée : elle part tout de suite.' : 'Validée : elle sera publiée à l’heure prévue.');
      }
      await this.charger();
    } catch (e) {
      this.erreur.set(lireErreur(e).message);
    } finally {
      this.busy.set(false);
    }
  }

  private fermer(f: FenetreUrgente) {
    this.ecartees.update(s => new Set([...s, f.id]));
    this.refus.set(false);
    this.raison.set('');
    this.erreur.set('');
  }
}
