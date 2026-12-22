import { Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api, lireErreur } from '../../../core/api/api';
import { ActionCharte, CharteLogo, CreationCharte, LogoCree, VersionCharte } from '../../../core/api/modeles';
import { ADRESSE_OFFRES, Droits } from '../../../core/droits';
import { ConversationService } from '../../../core/services/conversation.service';
import { ToastService } from '../../../core/services/toast.service';
import { BadgeEtatComponent } from '../../../shared/badge-etat/badge-etat.component';
import { EntetePageComponent } from '../../../shared/entete-page/entete-page.component';
import { EtatListeComponent } from '../../../shared/etat-liste/etat-liste.component';
import { IconeComponent } from '../../../shared/icone/icone.component';

/** Les quatre étapes affichées en haut de l'écran. */
export const ETAPES_CREATION = [
  { cle: 'questions', nom: 'Questions' },
  { cle: 'charte', nom: 'Charte' },
  { cle: 'logo', nom: 'Logo' },
  { cle: 'finale', nom: 'Charte finale' },
];

/** Étape du serveur → nombre d'étapes atteintes dans la barre (1 à 4). */
const RANG: Record<string, number> = { collecte: 1, charte_v1: 2, logos: 3, choix_logo: 3, charte_finale: 4, validee: 4 };

export const PISTES: Record<LogoCree['direction'], { nom: string; style: string }> = {
  A: { nom: 'Piste A', style: 'Typographique' },
  B: { nom: 'Piste B', style: 'Symbole et nom' },
  C: { nom: 'Piste C', style: 'Emblème' },
  depose: { nom: 'Votre logo', style: 'Fichier déposé' },
};

/** Ce que montre le corps de l'écran. */
export type Vue = 'aucune' | 'travail' | 'attente' | 'echec' | 'arretee' | 'collecte' | 'charte' | 'logos' | 'finale' | 'validee';

/** Vue à partir de l'état renvoyé par le serveur. */
export function vueDe(c: CreationCharte | null): Vue {
  if (!c) return 'aucune';
  if (c.etat === 'abandonnee' || c.actions.includes('reprendre')) return 'arretee';
  if (c.attente) return 'attente';
  if (c.actions.includes('reessayer')) return 'echec';
  if (c.au_travail) return 'travail';
  switch (c.etape) {
    case 'collecte': return 'collecte';
    case 'charte_v1': return 'charte';
    case 'logos': case 'choix_logo': return 'logos';
    case 'charte_finale': return 'finale';
    case 'validee': return 'validee';
    default: return 'travail';
  }
}

/**
 * Logo et charte (GET /charte-logo) : création guidée avec le superviseur. Questions, une
 * charte corrigée jusqu'à 5 fois, trois pistes de logo (ou le dépôt d'un logo), puis la charte
 * finale à valider. N'affiche que les gestes de `creation.actions` ; le serveur revérifie
 * chacun avec le `tour` attendu. Pendant qu'un agent travaille, l'écran se relit seul.
 */
@Component({
  selector: 'app-charte-logo-page',
  imports: [FormsModule, NgTemplateOutlet, RouterLink, BadgeEtatComponent, EntetePageComponent, EtatListeComponent, IconeComponent],
  templateUrl: './charte-logo-page.component.html',
  styleUrl: './charte-logo-page.component.scss',
})
export class CharteLogoPageComponent implements OnDestroy {
  private api = inject(Api);
  private toast = inject(ToastService);
  private conv = inject(ConversationService);
  readonly droits = inject(Droits);
  readonly adresseOffres = ADRESSE_OFFRES;
  readonly etapes = ETAPES_CREATION;
  readonly pistes = PISTES;

  chargement = signal<'chargement' | 'erreur' | 'pret'>('chargement');
  erreurChargement = signal('');
  etat = signal<CharteLogo | null>(null);
  envoi = signal(false);
  erreur = signal('');
  /** Texte en cours de saisie, par geste (réponse, correction de la charte, du logo). */
  textes = signal<Record<string, string>>({});
  choix = signal<string | null>(null);

  private minuterie: ReturnType<typeof setTimeout> | null = null;

  readonly creation = computed(() => this.etat()?.creation ?? null);
  readonly vue = computed(() => vueDe(this.creation()));
  readonly rang = computed(() => RANG[this.creation()?.etape ?? ''] ?? 0);
  readonly superviseur = computed(() => this.conv.agent('superviseur'));
  readonly prenom = computed(() => this.superviseur()?.prenom || 'votre équipe');
  readonly titreSuperviseur = computed(() => this.superviseur()?.titre || 'Superviseur marketing');

  /** Dernière version de la charte (v1 ou finale). */
  readonly version = computed<VersionCharte | null>(() => this.creation()?.versions.at(-1) ?? null);
  /** Pistes à choisir, sinon le logo retenu. */
  readonly logos = computed(() => (this.creation()?.logos ?? []).filter(l => l.statut === 'propose' || l.statut === 'retenu'));
  readonly retenu = computed(() => {
    const c = this.creation();
    return c?.logos.find(l => l.id === c.logo_id) ?? null;
  });

  constructor() {
    void this.charger();
  }

  ngOnDestroy() {
    if (this.minuterie) clearTimeout(this.minuterie);
  }

  /** Action proposée par le serveur, et permise à cette personne (administrateur seulement). */
  peut(a: ActionCharte) {
    return !!this.etat()?.peut_agir && this.droits.modifierEntreprise() && (this.creation()?.actions.includes(a) ?? false);
  }

  async charger(silencieux = false) {
    if (!silencieux) this.chargement.set('chargement');
    try {
      this.appliquer(await this.api.get<CharteLogo>('/charte-logo'));
      this.chargement.set('pret');
    } catch (e) {
      if (silencieux) { this.relire(); return; }
      this.erreurChargement.set(lireErreur(e).message);
      this.chargement.set('erreur');
    }
  }

  private appliquer(e: CharteLogo) {
    this.etat.set(e);
    const c = e.creation;
    this.choix.set(c?.logo_id ?? null);
    if (c && (c.au_travail || c.attente)) this.relire();
  }

  /** Un agent prépare l'étape suivante : nouvelle lecture dans quelques secondes. */
  private relire() {
    if (this.minuterie) clearTimeout(this.minuterie);
    this.minuterie = setTimeout(() => { this.minuterie = null; void this.charger(true); }, 5000);
  }

  /** Lance la création, ou reprend celle qui a été arrêtée. */
  lancer() {
    return this.appeler(() => this.api.post<CharteLogo>('/charte-logo'));
  }

  faire(action: ActionCharte, champs: { texte?: string; logo_id?: string } = {}) {
    const c = this.creation();
    if (!c) return Promise.resolve();
    // La validation porte sur ce que la personne a sous les yeux.
    const vus = action === 'valider' ? { version: this.version()?.numero, logo_id: c.logo_id } : {};
    return this.appeler(() => this.api.post<CharteLogo>('/charte-logo/actions', { action, tour: c.tour, ...vus, ...champs }),
      action === 'valider' ? 'La charte et le logo sont validés.' : '');
  }

  envoyerTexte(action: 'repondre' | 'corriger_charte' | 'corriger_logo') {
    const t = this.saisie(action).trim();
    if (t.length < 3) {
      this.erreur.set(action === 'repondre' ? 'Écrivez votre réponse.' : 'Écrivez ce que vous voulez changer.');
      return Promise.resolve();
    }
    return this.faire(action, { texte: t });
  }

  garderLogo() {
    const c = this.creation();
    const choisi = this.choix();
    if (!c || !choisi) return Promise.resolve();
    // Logo déjà retenu : on le garde ; sinon on choisit la piste cochée.
    return choisi === c.logo_id && this.peut('garder_logo') ? this.faire('garder_logo') : this.faire('choisir_logo', { logo_id: choisi });
  }

  async deposer(champ: HTMLInputElement) {
    const fichier = champ.files?.[0];
    champ.value = '';
    const c = this.creation();
    if (fichier && c) await this.appeler(() => this.api.deposerFichier<CharteLogo>(`/charte-logo/logo?tour=${c.tour}`, fichier));
  }

  private async appeler(appel: () => Promise<CharteLogo>, reussite = '') {
    this.envoi.set(true);
    this.erreur.set('');
    try {
      this.appliquer(await appel());
      this.textes.set({});
      if (reussite) this.toast.show(reussite);
    } catch (e) {
      const err = lireErreur(e);
      this.erreur.set(err.message);
      // Étape changée entre-temps : l'écran se remet à jour.
      if (err.code === 'etape_depassee') void this.charger(true);
    } finally {
      this.envoi.set(false);
    }
  }

  saisie(action: string) {
    return this.textes()[action] ?? '';
  }

  ecrire(action: string, valeur: string) {
    this.textes.update(t => ({ ...t, [action]: valeur }));
  }

  couleurs(v: VersionCharte) {
    return v.contenu?.couleurs ?? [];
  }
}
