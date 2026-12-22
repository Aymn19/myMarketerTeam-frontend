import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Api, lireErreur } from '../../../core/api/api';
import { CompteReseau, CreateurTikTok, EtatCreneaux, MediaDepose, Publication, Reseau } from '../../../core/api/modeles';
import { Droits } from '../../../core/droits';
import { CONFIDENTIALITES, duree, heure, initiale, RESEAUX } from '../../../core/libelles';
import { OffreService } from '../../../core/services/offre.service';
import { ToastService } from '../../../core/services/toast.service';
import { BoutonThemeComponent } from '../../../shared/bouton-theme/bouton-theme.component';
import { IconeComponent } from '../../../shared/icone/icone.component';

const FORMATS = 'image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm';

function deuxChiffres(n: number) {
  return String(n).padStart(2, '0');
}
/** Date et heure locales pour les champs date et time. */
export function versChamps(d: Date): { date: string; heure: string } {
  return {
    date: `${d.getFullYear()}-${deuxChiffres(d.getMonth() + 1)}-${deuxChiffres(d.getDate())}`,
    heure: `${deuxChiffres(d.getHours())}:${deuxChiffres(d.getMinutes())}`,
  };
}

/**
 * Créer ou modifier une publication : réseau, texte, média (PUT /medias), date et heure,
 * et les réglages que TikTok exige (confidentialité choisie, interactions, divulgation,
 * couverture). Toute modification renvoie la publication en validation.
 */
@Component({
  selector: 'app-publication-form',
  imports: [DecimalPipe, NgTemplateOutlet, FormsModule, RouterLink, BoutonThemeComponent, IconeComponent],
  templateUrl: './publication-form.component.html',
  styleUrl: './publication-form.component.scss',
})
export class PublicationFormComponent {
  private api = inject(Api);
  private router = inject(Router);
  private toast = inject(ToastService);
  private offre = inject(OffreService);
  readonly droits = inject(Droits);
  readonly formats = FORMATS;
  readonly confidentialiteNom = (c: string) => CONFIDENTIALITES[c] ?? c;
  readonly duree = duree;
  readonly initiale = initiale;

  /** Présent en modification (route publications/:id/modifier). */
  readonly id = input<string>();

  chargement = signal(true);
  erreurChargement = signal('');
  original = signal<Publication | null>(null);

  reseau = signal<Reseau>('facebook');
  texte = signal('');
  media = signal<Pick<MediaDepose, 'media_id' | 'famille' | 'duree_s' | 'lien'> | null>(null);
  depot = signal(false);
  erreurMedia = signal('');
  date = signal('');
  heure = signal('');

  // Réglages TikTok
  confidentialite = signal('');
  commentairesFermes = signal(false);
  duoFerme = signal(false);
  collageFerme = signal(false);
  genereParIa = signal(false);
  contenuDeMarque = signal(false);
  promotionPropre = signal(false);
  couverture = signal(0);

  createur = signal<CreateurTikTok | null>(null);
  facebook = signal<CompteReseau | null>(null);
  creneaux = signal<EtatCreneaux | null>(null);

  envoi = signal(false);
  erreur = signal('');

  readonly modification = computed(() => !!this.id());
  readonly reseaux = Object.keys(RESEAUX) as Reseau[];
  readonly nomReseau = (r: string) => RESEAUX[r] ?? r;
  inclus(r: string) {
    return this.offre.reseauInclus(r);
  }

  /** Compte du réseau choisi pas connecté : message et enregistrement impossible. */
  readonly nonConnecte = computed(() => {
    if (this.chargement()) return false;
    return this.reseau() === 'tiktok' ? !this.createur() : !this.facebook()?.connecte;
  });
  readonly tropLongue = computed(() => {
    const m = this.media();
    const c = this.createur();
    return this.reseau() === 'tiktok' && !!c && m?.famille === 'video' && (m.duree_s ?? 0) > c.duree_video_max_s;
  });
  readonly maxCouverture = computed(() => Math.floor(this.media()?.duree_s ?? 0));
  readonly marquePrivee = computed(() => this.reseau() === 'tiktok' && this.contenuDeMarque() && this.confidentialite() === 'SELF_ONLY');
  readonly prochain = computed(() => this.creneaux()?.en_vigueur.find(c => c.reseau === this.reseau())?.prochain ?? null);
  readonly libelleProchain = computed(() => {
    const p = this.prochain();
    if (!p) return '';
    const d = new Date(p);
    return `Prochain créneau ${this.nomReseau(this.reseau())} : ${d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })} à ${heure(d)}.`;
  });
  readonly pret = computed(() =>
    !this.envoi() && !this.depot() && !this.nonConnecte() && !this.tropLongue() && !this.marquePrivee()
    && !!this.texte().trim() && !!this.media() && !!this.date() && !!this.heure()
    && (this.reseau() !== 'tiktok' || !!this.confidentialite()));

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => this.charger(id));
    });
  }

  private async charger(id: string | undefined) {
    this.chargement.set(true);
    this.erreurChargement.set('');
    const [, createur, facebook, creneaux] = await Promise.all([
      this.offre.charger(),
      this.api.get<CreateurTikTok>('/connecteurs/tiktok/createur').catch(() => null),
      this.api.get<CompteReseau>('/connecteurs/facebook').catch(() => null),
      this.api.get<EtatCreneaux>('/publications/creneaux').catch(() => null),
    ]);
    this.createur.set(createur);
    this.facebook.set(facebook);
    this.creneaux.set(creneaux);
    try {
      if (id) this.remplir(await this.api.get<Publication>('/publications/' + id));
      else this.preparer();
    } catch (e) {
      this.erreurChargement.set(lireErreur(e).message);
    } finally {
      this.chargement.set(false);
    }
  }

  /** Nouvelle publication : réseau compris dans l'offre et connecté, heure du prochain créneau. */
  private preparer() {
    const connectes = this.reseaux.filter(r => this.inclus(r) && (r === 'tiktok' ? !!this.createur() : !!this.facebook()?.connecte));
    this.choisirReseau(connectes[0] ?? this.reseaux.find(r => this.inclus(r)) ?? 'facebook');
  }

  private remplir(p: Publication) {
    this.original.set(p);
    this.reseau.set(p.reseau);
    this.texte.set(p.texte);
    this.media.set({ media_id: p.media_id, famille: p.media_type, duree_s: p.duree_s, lien: p.media_lien });
    const c = versChamps(new Date(p.prevue_le));
    this.date.set(c.date);
    this.heure.set(c.heure);
    const r = p.reglages;
    this.confidentialite.set(p.reseau === 'tiktok' ? r.confidentialite : '');
    this.commentairesFermes.set(r.commentaires_fermes);
    this.duoFerme.set(r.duo_ferme);
    this.collageFerme.set(r.collage_ferme);
    this.genereParIa.set(r.genere_par_ia);
    this.contenuDeMarque.set(r.contenu_de_marque);
    this.promotionPropre.set(r.promotion_propre);
    this.couverture.set(Math.round((r.couverture_ms ?? 0) / 1000));
  }

  choisirReseau(r: Reseau) {
    if (!this.inclus(r) || this.modification()) return;
    this.reseau.set(r);
    const prochain = this.creneaux()?.en_vigueur.find(c => c.reseau === r)?.prochain;
    const d = prochain ? new Date(prochain) : (() => { const t = new Date(); t.setDate(t.getDate() + 1); t.setHours(10, 0, 0, 0); return t; })();
    const c = versChamps(d);
    this.date.set(c.date);
    this.heure.set(c.heure);
    // Les interactions fermées par le compte TikTok restent fermées.
    const cr = this.createur();
    if (r === 'tiktok' && cr) {
      if (cr.commentaires_fermes) this.commentairesFermes.set(true);
      if (cr.duo_ferme) this.duoFerme.set(true);
      if (cr.collage_ferme) this.collageFerme.set(true);
    }
  }

  // ---------- Média ----------

  async deposer(fichier: File | undefined | null) {
    if (!fichier) return;
    if (!FORMATS.split(',').includes(fichier.type)) {
      this.erreurMedia.set('Choisissez une photo (JPEG, PNG, WEBP) ou une vidéo (MP4, MOV, WEBM).');
      return;
    }
    this.depot.set(true);
    this.erreurMedia.set('');
    try {
      const m = await this.api.deposerFichier<MediaDepose>(`/medias?nom=${encodeURIComponent(fichier.name)}`, fichier);
      this.media.set(m);
      this.couverture.set(0);
    } catch (e) {
      this.erreurMedia.set(lireErreur(e).message);
    } finally {
      this.depot.set(false);
    }
  }

  choisir(e: Event) {
    const champ = e.target as HTMLInputElement;
    this.deposer(champ.files?.[0]);
    champ.value = '';
  }

  lacher(e: DragEvent) {
    e.preventDefault();
    this.deposer(e.dataTransfer?.files?.[0]);
  }

  // ---------- Enregistrement ----------

  private reglages() {
    if (this.reseau() !== 'tiktok') return null;
    const cr = this.createur();
    const video = this.media()?.famille === 'video';
    return {
      confidentialite: this.confidentialite(),
      commentaires_fermes: !!cr?.commentaires_fermes || this.commentairesFermes(),
      duo_ferme: !!cr?.duo_ferme || this.duoFerme(),
      collage_ferme: !!cr?.collage_ferme || this.collageFerme(),
      contenu_de_marque: this.contenuDeMarque(),
      promotion_propre: this.promotionPropre(),
      genere_par_ia: this.genereParIa(),
      couverture_ms: video ? this.couverture() * 1000 : null,
    };
  }

  async enregistrer() {
    if (!this.pret()) return;
    const prevue = new Date(`${this.date()}T${this.heure()}`);
    if (Number.isNaN(prevue.getTime()) || prevue.getTime() < Date.now() + 2 * 60_000) {
      this.erreur.set('Choisissez une date et une heure dans deux minutes au moins.');
      return;
    }
    this.envoi.set(true);
    this.erreur.set('');
    const corps = {
      texte: this.texte().trim(),
      media_id: this.media()!.media_id,
      prevue_le: prevue.toISOString(),
      reglages: this.reglages(),
    };
    try {
      const o = this.original();
      const p = o
        ? await this.api.patch<Publication>('/publications/' + o.id, corps)
        : await this.api.post<Publication>('/publications', { reseau: this.reseau(), ...corps });
      this.toast.show(o ? 'La publication est modifiée. Elle attend de nouveau votre validation.'
        : 'La publication est enregistrée. Elle attend votre validation.');
      this.router.navigate(['/publications', p.id]);
    } catch (e) {
      this.erreur.set(lireErreur(e).message);
    } finally {
      this.envoi.set(false);
    }
  }

  retour() {
    const o = this.original();
    return o ? ['/publications', o.id] : ['/publications'];
  }
}
