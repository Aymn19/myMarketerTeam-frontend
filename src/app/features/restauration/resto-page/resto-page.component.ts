import { Component, HostListener, OnDestroy, computed, inject, signal } from '@angular/core';
import { Api, lireErreur } from '../../../core/api/api';
import { EtatSauvegardes, PointRestauration, SuiviRestauration } from '../../../core/api/modeles';
import { ADRESSE_OFFRES, Droits, LIBELLES_OFFRE } from '../../../core/droits';
import { dateCourte, heure, motEtat } from '../../../core/libelles';
import { CodeConfirmation } from '../../../core/services/code-confirmation.service';
import { ToastService } from '../../../core/services/toast.service';
import { BadgeEtatComponent } from '../../../shared/badge-etat/badge-etat.component';
import { EntetePageComponent } from '../../../shared/entete-page/entete-page.component';
import { EtatListeComponent } from '../../../shared/etat-liste/etat-liste.component';
import { IconeComponent } from '../../../shared/icone/icone.component';

const LOCALE = 'fr-FR';
const nombre = new Intl.NumberFormat(LOCALE);
/** Relecture du suivi tant qu'une restauration est en attente ou en cours. */
const RELECTURE_MS = 10_000;

/** 22 déc. 2026, 02:00 : l'année toujours, pour un point de restauration. */
export function datePoint(date: string): string {
  const d = new Date(date);
  return `${d.toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' })}, ${heure(d)}`;
}

/** 2 déc. 2026 : jour d'un point, dans le suivi des demandes. */
export function jourPoint(date: string): string {
  const d = new Date(date);
  const t = d.toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' });
  return d.getDate() === 1 ? t.replace(/^1(?=\s)/, '1er') : t;
}

/** Taille en Mo (« 1 430 Mo », « moins de 1 Mo »). */
export function taille(octets: number): string {
  const mo = Math.round(octets / 1_000_000);
  return mo < 1 ? 'moins de 1 Mo' : `${nombre.format(mo)} Mo`;
}

/** « Toutes les 24 heures », « Toutes les heures ». */
export function frequence(heures: number): string {
  return heures === 1 ? 'Toutes les heures' : `Toutes les ${nombre.format(heures)} heures`;
}

/** Ligne de dates d'une demande : « Demandée le 3 déc., appliquée le 3 déc. » */
export function datesSuivi(r: SuiviRestauration): string {
  const parties = [`Demandée le ${dateCourte(r.demandee_le)}`];
  if (r.statut === 'terminee' && r.terminee_le) parties.push(`appliquée le ${dateCourte(r.terminee_le)}`);
  else if (r.statut === 'refusee' && r.terminee_le) parties.push(`refusée le ${dateCourte(r.terminee_le)}`);
  else if (r.lancee_le) parties.push(`lancée le ${dateCourte(r.lancee_le)}`);
  return parties.join(', ');
}

/** Note sous une demande : bilan, erreur, motif du refus, ou ce qui se passe. */
export function noteSuivi(r: SuiviRestauration): string {
  switch (r.statut) {
    case 'terminee': {
      const lignes = Number(r.bilan?.['lignes']);
      const fichiers = Number(r.bilan?.['fichiers']);
      if (!Number.isFinite(lignes) || !Number.isFinite(fichiers)) return 'Vos données sont revenues à cette date.';
      return `Bilan : ${nombre.format(lignes)} lignes et ${nombre.format(fichiers)} fichiers restaurés.`;
    }
    case 'echec': return r.erreur || 'La restauration n’a pas pu aboutir.';
    case 'refusee': return r.motif ? `Motif : ${r.motif}` : 'La plateforme a refusé cette demande.';
    case 'demandee': return 'La plateforme vérifie votre demande avant de l’appliquer.';
    case 'lancee': return 'Toutes les tâches de votre équipe sont suspendues jusqu’à la fin.';
    default: return '';
  }
}

/**
 * Restauration (Paramètres), réservée à `sauvegardes:restaurer` (GET /sauvegardes) :
 * Premium choisit un point et le restaure lui-même, avec le code reçu par e-mail ;
 * Standard le demande, la plateforme l'applique ou le refuse ; Free n'a pas de restauration.
 */
@Component({
  selector: 'app-resto-page',
  imports: [BadgeEtatComponent, EntetePageComponent, EtatListeComponent, IconeComponent],
  templateUrl: './resto-page.component.html',
  styleUrl: './resto-page.component.scss',
})
export class RestoPageComponent implements OnDestroy {
  private api = inject(Api);
  private codes = inject(CodeConfirmation);
  private toast = inject(ToastService);
  readonly droits = inject(Droits);
  readonly adresseOffres = ADRESSE_OFFRES;

  etat = signal<'chargement' | 'erreur' | 'pret'>('chargement');
  erreur = signal('');
  donnees = signal<EtatSauvegardes | null>(null);
  choisi = signal<PointRestauration | null>(null);
  envoi = signal(false);
  erreurEnvoi = signal('');
  message = signal('');
  private minuterie: ReturnType<typeof setTimeout> | null = null;

  readonly datePoint = datePoint;
  readonly jourPoint = jourPoint;
  readonly taille = taille;
  readonly datesSuivi = datesSuivi;
  readonly noteSuivi = noteSuivi;
  readonly nombre = (n: number) => nombre.format(n);

  readonly libreService = computed(() => this.donnees()?.mode === 'libre_service');
  readonly geste = computed(() => this.libreService() ? 'Restaurer' : 'Demander la restauration');
  readonly regle = computed(() => this.libreService()
    ? 'La restauration commence dès que vous confirmez avec le code.'
    : 'La plateforme vérifie votre demande avant de l’appliquer.');
  readonly modeLibelle = computed(() => motEtat('restaurationMode', this.donnees()?.mode).mot);
  readonly offreLibelle = computed(() => {
    const o = this.donnees()?.offre;
    return o ? (LIBELLES_OFFRE[o as keyof typeof LIBELLES_OFFRE] ?? o) : '';
  });
  readonly frequence = computed(() => frequence(this.donnees()?.periode_heures ?? 24));
  readonly enCours = computed(() => (this.donnees()?.restaurations ?? []).some(r => r.statut === 'lancee'));
  /** Une seule restauration à la fois : le serveur refuse une seconde demande. */
  readonly occupe = computed(() => (this.donnees()?.restaurations ?? []).some(r => r.statut === 'lancee' || r.statut === 'demandee'));

  constructor() {
    if (this.droits.restaurer()) void this.charger();
  }

  ngOnDestroy() {
    if (this.minuterie) clearTimeout(this.minuterie);
  }

  async charger(silencieux = false) {
    if (!silencieux) this.etat.set('chargement');
    try {
      this.donnees.set(await this.api.get<EtatSauvegardes>('/sauvegardes'));
      this.etat.set('pret');
    } catch (e) {
      if (!silencieux) {
        this.erreur.set(lireErreur(e).message);
        this.etat.set('erreur');
      }
    }
    if (this.minuterie) clearTimeout(this.minuterie);
    if (this.occupe()) this.minuterie = setTimeout(() => void this.charger(true), RELECTURE_MS);
  }

  ouvrir(p: PointRestauration) {
    this.erreurEnvoi.set('');
    this.message.set('');
    this.choisi.set(p);
  }

  @HostListener('document:keydown.escape')
  fermer() {
    if (!this.envoi()) this.choisi.set(null);
  }

  async confirmer() {
    const p = this.choisi();
    if (!p || this.envoi()) return;
    this.envoi.set(true);
    this.erreurEnvoi.set('');
    try {
      const r = await this.codes.executer(h => this.api.post<SuiviRestauration>('/sauvegardes/restaurations', { lot_id: p.id }, h));
      if (!r) return;
      const texte = this.libreService()
        ? 'La restauration est lancée. Toutes les tâches de votre équipe sont suspendues jusqu’à la fin.'
        : 'Votre demande est envoyée. La plateforme la vérifie avant de l’appliquer.';
      this.choisi.set(null);
      this.message.set(texte);
      this.toast.show(this.libreService() ? 'La restauration est lancée.' : 'Votre demande est envoyée.');
      await this.charger(true);
    } catch (e) {
      this.erreurEnvoi.set(lireErreur(e).message);
    } finally {
      this.envoi.set(false);
    }
  }
}
