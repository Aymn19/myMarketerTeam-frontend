import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, lireErreur } from '../../../core/api/api';
import { EtatPublication, Publication, ValidationUrgente } from '../../../core/api/modeles';
import { ADRESSE_OFFRES, Droits } from '../../../core/droits';
import { duree, ETATS, heure, jourHeure, motEtat, ORIGINES_PUBLICATION, RESEAUX } from '../../../core/libelles';
import { OffreService } from '../../../core/services/offre.service';
import { BadgeEtatComponent } from '../../../shared/badge-etat/badge-etat.component';
import { EtatListeComponent } from '../../../shared/etat-liste/etat-liste.component';
import { IconeComponent } from '../../../shared/icone/icone.component';

const JOUR = 86_400_000;
/** États qui comptent dans la limite hebdomadaire (comme le serveur). */
const COMPTEES: EtatPublication[] = ['planifiee', 'en_cours', 'publiee'];

export function majuscule(t: string) {
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** Lundi 00:00 de la semaine de `d`. */
export function lundi(d: Date): Date {
  const r = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  r.setDate(r.getDate() - ((r.getDay() + 6) % 7));
  return r;
}

export function memeJour(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

interface Jour {
  date: Date;
  dansLeMois: boolean;
  aujourdhui: boolean;
  publications: Publication[];
}

/**
 * Calendrier du mois et liste (GET /publications?du&au), filtres par réseau et par état,
 * validations urgentes en attente, et, pour une offre limitée, le compte de la semaine.
 */
@Component({
  selector: 'app-calendrier',
  imports: [RouterLink, BadgeEtatComponent, EtatListeComponent, IconeComponent],
  templateUrl: './calendrier.component.html',
  styleUrl: './calendrier.component.scss',
})
export class CalendrierComponent {
  private api = inject(Api);
  private offre = inject(OffreService);
  readonly droits = inject(Droits);
  readonly adresseOffres = ADRESSE_OFFRES;
  readonly etats = Object.entries(ETATS.publications).map(([valeur, e]) => ({ valeur, mot: e.mot }));
  readonly joursSemaine = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

  mois = signal(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  reseau = signal('');
  etat = signal('');
  vue = signal<'calendrier' | 'liste'>('calendrier');

  chargement = signal(true);
  erreur = signal('');
  publications = signal<Publication[]>([]);
  urgentes = signal<ValidationUrgente[]>([]);
  semaine = signal<number | null>(null);

  readonly titreMois = computed(() => majuscule(this.mois().toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })));
  readonly reseaux = computed(() => {
    const l = this.offre.limites();
    return Object.keys(RESEAUX).filter(r => !l || l.plateformes_sociales.includes(r));
  });
  readonly limiteSemaine = computed(() => this.offre.limites()?.publications_par_semaine ?? null);
  readonly tiktokExclu = computed(() => !this.offre.reseauInclus('tiktok'));

  readonly visibles = computed(() => {
    const r = this.reseau();
    const e = this.etat();
    return this.publications()
      .filter(p => (!r || p.reseau === r) && (!e || p.etat === e))
      .sort((a, b) => a.prevue_le.localeCompare(b.prevue_le));
  });

  readonly semaines = computed<Jour[][]>(() => {
    const m = this.mois();
    const fin = new Date(m.getFullYear(), m.getMonth() + 1, 0);
    const pubs = this.visibles();
    const aujourdhui = new Date();
    const semaines: Jour[][] = [];
    // Du lundi de la première semaine au dimanche de la dernière (pas à pas : heure d'été).
    for (let d = lundi(m); d <= fin || semaines[semaines.length - 1].length < 7; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
      if (!semaines.length || semaines[semaines.length - 1].length === 7) semaines.push([]);
      semaines[semaines.length - 1].push({
        date: d,
        dansLeMois: d.getMonth() === m.getMonth(),
        aujourdhui: memeJour(d, aujourdhui),
        publications: pubs.filter(p => memeJour(new Date(p.prevue_le), d)),
      });
    }
    return semaines;
  });

  constructor() {
    this.offre.charger().then(() => this.compterSemaine());
    this.charger();
    if (this.droits.validerPublications()) {
      this.api.get<ValidationUrgente[]>('/publications/validations-urgentes').then(v => this.urgentes.set(v)).catch(() => undefined);
    }
  }

  async charger() {
    this.chargement.set(true);
    this.erreur.set('');
    const m = this.mois();
    const du = m.toISOString();
    const au = new Date(m.getFullYear(), m.getMonth() + 1, 1).toISOString();
    try {
      this.publications.set(await this.api.get<Publication[]>(`/publications?du=${encodeURIComponent(du)}&au=${encodeURIComponent(au)}`));
    } catch (e) {
      this.erreur.set(lireErreur(e).message);
    } finally {
      this.chargement.set(false);
    }
  }

  /** Offre limitée : publications validées de la semaine en cours, comptées par l'écran. */
  private async compterSemaine() {
    if (this.limiteSemaine() === null) return;
    const debut = lundi(new Date());
    const fin = new Date(debut.getTime() + 7 * JOUR);
    try {
      const pubs = await this.api.get<Publication[]>(
        `/publications?du=${encodeURIComponent(debut.toISOString())}&au=${encodeURIComponent(fin.toISOString())}`);
      this.semaine.set(pubs.filter(p => COMPTEES.includes(p.etat)).length);
    } catch { /* le compteur reste caché ; le serveur refusera au moment de valider */ }
  }

  changerMois(sens: number) {
    const m = this.mois();
    this.mois.set(new Date(m.getFullYear(), m.getMonth() + sens, 1));
    this.charger();
  }

  // ---------- Libellés ----------

  nomReseau(r: string) {
    return RESEAUX[r] ?? r;
  }
  heure(p: Publication) {
    return heure(p.prevue_le);
  }
  teinte(p: Publication) {
    return motEtat('publications', p.etat).teinte || 'neutre';
  }
  mot(p: Publication) {
    return motEtat('publications', p.etat).mot;
  }
  media(p: Publication) {
    return p.media_type === 'video' ? (p.duree_s != null ? `Vidéo, ${duree(p.duree_s)}` : 'Vidéo') : 'Photo';
  }
  note(p: Publication) {
    if (p.erreur && p.etat === 'echouee') return p.erreur;
    if (p.motif_refus) return 'Motif du refus : ' + p.motif_refus;
    return '';
  }
  infos(p: Publication) {
    const c = p.controle_marque;
    const controle = c ? 'Contrôle de marque : ' + motEtat('controleMarque', c.resultat).mot.toLowerCase() : 'Pas encore contrôlée';
    return [majuscule(jourHeure(p.prevue_le)), ORIGINES_PUBLICATION[p.origine] ?? 'Équipe', controle].join(' · ');
  }
  extrait(texte: string, n = 60) {
    return texte.length > n ? texte.slice(0, n).trimEnd() + '…' : texte;
  }
  /** « expire aujourd'hui à 18:00 » ou « expire le 24 déc. à 18:00 ». */
  expiration(v: ValidationUrgente) {
    const d = new Date(v.expire_le);
    const jour = memeJour(d, new Date()) ? 'aujourd’hui' : 'le ' + d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
    return `expire ${jour} à ${heure(d)}`;
  }
  libelleSemaine() {
    const n = this.semaine() ?? 0;
    return `${n} publication${n > 1 ? 's' : ''} sur ${this.limiteSemaine()} cette semaine.`;
  }
}
