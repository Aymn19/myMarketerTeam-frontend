import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { Api, lireErreur } from '../../../core/api/api';
import { Creneau, EtatCreneaux, PropositionCreneaux, Reseau } from '../../../core/api/modeles';
import { Droits } from '../../../core/droits';
import { dateCourte, heure, JOURS, libelleCreneau, RESEAUX } from '../../../core/libelles';
import { ConversationService } from '../../../core/services/conversation.service';
import { OffreService } from '../../../core/services/offre.service';
import { BadgeEtatComponent } from '../../../shared/badge-etat/badge-etat.component';
import { EtatListeComponent } from '../../../shared/etat-liste/etat-liste.component';
import { IconeComponent } from '../../../shared/icone/icone.component';
import { memeJour } from '../calendrier/calendrier.component';

/** Ordre d'affichage des réseaux, comme dans le reste de l'écran. */
const ORDRE: string[] = ['facebook', 'tiktok'];

interface Ligne {
  jours: boolean[];
  heure: string;
}

/**
 * Créneaux de publication : ceux en vigueur par réseau, les propositions de l'équipe
 * (Accepter, Refuser avec `publications:valider`) et la saisie manuelle.
 */
@Component({
  selector: 'app-creneaux',
  imports: [BadgeEtatComponent, EtatListeComponent, IconeComponent],
  templateUrl: './creneaux.component.html',
  styleUrl: './creneaux.component.scss',
})
export class CreneauxComponent {
  private api = inject(Api);
  private conv = inject(ConversationService);
  private offre = inject(OffreService);
  readonly droits = inject(Droits);
  readonly jours = JOURS;
  readonly libelle = libelleCreneau;

  chargement = signal(true);
  erreur = signal('');
  etat = signal<EtatCreneaux | null>(null);
  /** Décisions prises sur cette page : la liste du serveur ne garde que les propositions en attente. */
  decidees = signal<PropositionCreneaux[]>([]);
  message = signal('');
  erreurAction = signal('');
  envoi = signal(false);

  saisie = signal<Reseau | null>(null);
  lignes = signal<Ligne[]>([]);

  readonly reseaux = computed(() => (this.etat()?.en_vigueur ?? []).filter(r => this.offre.reseauInclus(r.reseau))
    .sort((a, b) => ORDRE.indexOf(a.reseau) - ORDRE.indexOf(b.reseau)));
  readonly propositions = computed(() => {
    const decidees = this.decidees();
    const enAttente = (this.etat()?.propositions ?? []).filter(p => !decidees.some(d => d.id === p.id));
    return [...enAttente, ...decidees].filter(p => this.offre.reseauInclus(p.reseau));
  });

  constructor() {
    this.offre.charger();
    this.charger();
  }

  async charger() {
    this.chargement.set(true);
    this.erreur.set('');
    try {
      this.etat.set(await this.api.get<EtatCreneaux>('/publications/creneaux'));
    } catch (e) {
      this.erreur.set(lireErreur(e).message);
    } finally {
      this.chargement.set(false);
    }
  }

  nomReseau(r: string) {
    return RESEAUX[r] ?? r;
  }
  /** « aujourd'hui, 18:30 » ou « jeudi 24 décembre, 18:00 ». */
  prochain(d: string) {
    const date = new Date(d);
    const jour = memeJour(date, new Date()) ? 'aujourd’hui' : date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
    return `${jour}, ${heure(date)}`;
  }
  auteur(p: PropositionCreneaux) {
    const qui = p.source === 'utilisateur' ? 'vous' : (this.conv.agent(p.propose_par)?.libelle ?? 'l’équipe');
    return `Proposé par ${qui}${p.cree_le ? ', le ' + dateCourte(p.cree_le) : ''}`;
  }
  resume(creneaux: Creneau[]) {
    return creneaux.map(c => libelleCreneau(c)).join(' ; ');
  }

  async decider(p: PropositionCreneaux, decision: 'valider' | 'refuser') {
    this.envoi.set(true);
    this.erreurAction.set('');
    this.message.set('');
    try {
      const r = await this.api.post<PropositionCreneaux>(`/publications/creneaux/${p.id}/decision`, { decision });
      this.decidees.update(d => [...d, r]);
      this.message.set(decision === 'valider' ? 'Les créneaux sont enregistrés.' : 'La proposition est refusée.');
      // Les créneaux en vigueur changent quand une proposition est acceptée.
      if (decision === 'valider') {
        const e = await this.api.get<EtatCreneaux>('/publications/creneaux').catch(() => null);
        if (e) this.etat.set(e);
      }
    } catch (e) {
      this.erreurAction.set(lireErreur(e).message);
    } finally {
      this.envoi.set(false);
    }
  }

  // ---------- Saisie manuelle ----------

  ouvrir(r: Reseau) {
    const actuels = this.etat()?.en_vigueur.find(e => e.reseau === r)?.creneaux ?? [];
    this.lignes.set((actuels.length ? actuels : [{ jours: [], heure: '10:00' }])
      .map(c => ({ jours: JOURS.map((_, i) => c.jours.includes(i)), heure: c.heure })));
    this.erreurAction.set('');
    this.saisie.set(r);
  }

  @HostListener('document:keydown.escape') fermer() {
    if (!this.envoi()) this.saisie.set(null);
  }

  basculerJour(l: number, j: number) {
    this.lignes.update(ls => ls.map((x, i) => i === l ? { ...x, jours: x.jours.map((v, k) => k === j ? !v : v) } : x));
  }
  regler(l: number, h: string) {
    this.lignes.update(ls => ls.map((x, i) => i === l ? { ...x, heure: h } : x));
  }
  ajouter() {
    this.lignes.update(ls => [...ls, { jours: JOURS.map(() => false), heure: '10:00' }]);
  }
  retirer(l: number) {
    this.lignes.update(ls => ls.filter((_, i) => i !== l));
  }

  async enregistrer() {
    const r = this.saisie();
    if (!r) return;
    const creneaux = this.lignes().map(l => ({ jours: l.jours.flatMap((v, i) => (v ? [i] : [])), heure: l.heure }));
    if (creneaux.some(c => !c.jours.length || !/^\d{2}:\d{2}$/.test(c.heure))) {
      this.erreurAction.set('Choisissez au moins un jour et une heure pour chaque créneau.');
      return;
    }
    this.envoi.set(true);
    this.erreurAction.set('');
    this.message.set('');
    try {
      await this.api.post('/publications/creneaux', { reseau: r, creneaux });
      this.saisie.set(null);
      this.message.set('Les créneaux sont enregistrés.');
      await this.charger();
    } catch (e) {
      this.erreurAction.set(lireErreur(e).message);
    } finally {
      this.envoi.set(false);
    }
  }
}
