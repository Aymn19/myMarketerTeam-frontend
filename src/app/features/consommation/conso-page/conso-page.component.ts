import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, lireErreur } from '../../../core/api/api';
import { EtatPublication, LimitesImages, LimitesOffre, ListeDocuments, Publication } from '../../../core/api/modeles';
import { ADRESSE_OFFRES, LIBELLES_OFFRE } from '../../../core/droits';
import { RESEAUX } from '../../../core/libelles';
import { OffreService } from '../../../core/services/offre.service';
import { EntetePageComponent } from '../../../shared/entete-page/entete-page.component';
import { EtatListeComponent } from '../../../shared/etat-liste/etat-liste.component';
import { IconeComponent } from '../../../shared/icone/icone.component';
import { lundi } from '../../publications/calendrier/calendrier.component';

/** États qui comptent dans la limite hebdomadaire (comme le serveur). */
const COMPTEES: EtatPublication[] = ['planifiee', 'en_cours', 'publiee'];
const JOUR = 86_400_000;
/** Seuil à partir duquel la jauge des jetons passe en alerte. */
export const SEUIL_ALERTE = 90;

export type Niveau = 'normal' | 'presque' | 'atteint';

/** Part utilisée, en pourcentage entier borné à 100. */
export function part(utilise: number, limite: number): number {
  return limite > 0 ? Math.min(100, Math.round((100 * utilise) / limite)) : 100;
}

export function niveau(pourcent: number): Niveau {
  return pourcent >= 100 ? 'atteint' : pourcent >= SEUIL_ALERTE ? 'presque' : 'normal';
}

const nombre = new Intl.NumberFormat('fr-FR');

/**
 * Consommation (Paramètres) : jetons d'IA du mois, images du jour, documents PDF du mois,
 * publications de la semaine (offre limitée) et réseaux permis. Lecture seule.
 * L'offre (GET /entreprise/offre) est indispensable ; les autres cartes se masquent si leur
 * lecture échoue.
 */
@Component({
  selector: 'app-conso-page',
  imports: [NgTemplateOutlet, RouterLink, EntetePageComponent, EtatListeComponent, IconeComponent],
  templateUrl: './conso-page.component.html',
  styleUrl: './conso-page.component.scss',
})
export class ConsoPageComponent {
  private api = inject(Api);
  private offreService = inject(OffreService);
  readonly adresseOffres = ADRESSE_OFFRES;
  readonly nombre = (n: number) => nombre.format(n);

  etat = signal<'chargement' | 'erreur' | 'pret'>('chargement');
  erreur = signal('');
  offre = signal<LimitesOffre | null>(null);
  images = signal<LimitesImages | null>(null);
  documents = signal<ListeDocuments['quota'] | null>(null);
  semaine = signal<number | null>(null);

  readonly nomOffre = computed(() => { const o = this.offre(); return o ? LIBELLES_OFFRE[o.offre] : ''; });
  readonly mois = computed(() => {
    const t = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(new Date());
    return t.charAt(0).toUpperCase() + t.slice(1);
  });

  /** Jetons : null quand l'offre n'a pas de limite. */
  readonly jetons = computed(() => {
    const o = this.offre();
    if (!o || o.jetons_par_mois === null) return null;
    const p = part(o.jetons_utilises, o.jetons_par_mois);
    return { pourcent: p, niveau: niveau(p), utilises: o.jetons_utilises, limite: o.jetons_par_mois };
  });

  /** Réseaux connus de la plateforme, permis ou non par l'offre. */
  readonly reseauxOffre = computed(() => {
    const permis = this.offre()?.plateformes_sociales ?? [];
    const tous = [...new Set([...Object.keys(RESEAUX), ...permis])];
    return { permis: tous.filter(r => permis.includes(r)), exclus: tous.filter(r => !permis.includes(r)) };
  });

  constructor() {
    void this.charger();
  }

  async charger() {
    this.etat.set('chargement');
    const [offre] = await Promise.all([
      this.offreService.charger(true),
      this.api.get<LimitesImages>('/images/limites').then(l => this.images.set(l)).catch(() => this.images.set(null)),
      this.api.get<ListeDocuments>('/documents').then(l => this.documents.set(l.quota)).catch(() => this.documents.set(null)),
    ]);
    if (!offre) {
      // OffreService avale l'erreur : une seconde lecture donne le message du serveur.
      try { this.offre.set(await this.api.get<LimitesOffre>('/entreprise/offre')); }
      catch (e) { this.erreur.set(lireErreur(e).message); this.etat.set('erreur'); return; }
    } else {
      this.offre.set(offre);
    }
    await this.compterSemaine();
    this.etat.set('pret');
  }

  /** Offre limitée : publications de la semaine en cours qui comptent, comptées par l'écran. */
  private async compterSemaine() {
    if (this.offre()?.publications_par_semaine == null) { this.semaine.set(null); return; }
    const debut = lundi(new Date());
    const fin = new Date(debut.getTime() + 7 * JOUR);
    try {
      const pubs = await this.api.get<Publication[]>(
        `/publications?du=${encodeURIComponent(debut.toISOString())}&au=${encodeURIComponent(fin.toISOString())}`);
      this.semaine.set(pubs.filter(p => COMPTEES.includes(p.etat)).length);
    } catch {
      this.semaine.set(null);
    }
  }

  part = part;
  nomReseau(r: string): string {
    return RESEAUX[r] || r;
  }
  restant(utilise: number, limite: number) {
    return Math.max(0, limite - utilise);
  }
  pluriel(n: number, un: string, plusieurs: string) {
    return `${this.nombre(n)} ${n > 1 ? plusieurs : un}`;
  }
}
