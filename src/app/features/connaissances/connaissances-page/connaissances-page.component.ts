import { NgTemplateOutlet } from '@angular/common';
import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api, lireErreur } from '../../../core/api/api';
import { BaseConnaissance, ConnaissanceAjoutee, ElementBase, ResumeBase } from '../../../core/api/modeles';
import { Droits } from '../../../core/droits';
import { ETATS_MASQUES, dateCourte, dateJour } from '../../../core/libelles';
import { CodeConfirmation } from '../../../core/services/code-confirmation.service';
import { ToastService } from '../../../core/services/toast.service';
import { BadgeEtatComponent } from '../../../shared/badge-etat/badge-etat.component';
import { EntetePageComponent } from '../../../shared/entete-page/entete-page.component';
import { EtatListeComponent } from '../../../shared/etat-liste/etat-liste.component';
import { IconeComponent } from '../../../shared/icone/icone.component';

export type Onglet = 'resume' | 'elements' | 'performances' | 'propositions' | 'ajouts';

/** Limites du serveur pour une connaissance ajoutée. */
export const TITRE_MAX = 200;
export const TEXTE_MAX = 50_000;

/** D'où vient une information : jamais la valeur technique. */
const SOURCES: Record<string, string> = {
  inscription: 'Fiche de l’entreprise',
  fiche: 'Fiche de l’entreprise',
  questionnaire: 'Questionnaire d’accueil',
  discussion: 'Conversation',
  campagne: 'Résultats de campagne',
  depot: 'Saisie manuelle',
};

export function nomSource(source: string | null | undefined): string {
  return (source && SOURCES[source]) || 'Votre équipe';
}

const DOMAINES: Record<string, string> = { entreprise: 'Entreprise', performances: 'Performances' };

export function nomDomaine(domaine: string): string {
  if (DOMAINES[domaine]) return DOMAINES[domaine];
  const t = domaine.replace(/_/g, ' ').trim();
  return t ? t[0].toUpperCase() + t.slice(1) : 'Autre';
}

/** « Preuve : … » : l'extrait du message d'origine, ou ce qui a mené à la proposition. */
export function preuve(e: Pick<ElementBase, 'preuve'>): string {
  const p = e.preuve;
  if (!p) return '';
  const extrait = typeof p['extrait'] === 'string' ? p['extrait'].trim() : '';
  if (extrait) return `« ${extrait} »`;
  if (p['origine'] === 'creation_charte') return 'Échanges de la création de la charte';
  return '';
}

/** « Entreprise · Questionnaire d'accueil · 1er déc. » (rien pour une information inconnue). */
export function infosElement(e: ElementBase): string {
  const parties = [nomDomaine(e.domaine)];
  if (e.statut !== 'inconnue') parties.push(nomSource(e.source), dateCourte(e.date));
  return parties.filter(Boolean).join(' · ');
}

/**
 * Valeur à envoyer, de la même forme que l'actuelle : une liste reste une liste (virgules),
 * un texte libre `{texte}` reste un texte libre, un nombre reste un nombre.
 */
export function valeurSaisie(actuelle: unknown, saisie: string): unknown {
  const t = saisie.trim();
  if (Array.isArray(actuelle)) return t.split(',').map(x => x.trim()).filter(Boolean);
  if (actuelle && typeof actuelle === 'object' && 'texte' in actuelle) return { texte: t };
  if (typeof actuelle === 'number') {
    const n = Number(t.replace(',', '.').replace(/\s/g, ''));
    return Number.isFinite(n) ? n : t;
  }
  return t;
}

/** Texte du résumé sans structure : paragraphes et listes « - … ». */
export function blocsResume(texte: string): { liste: boolean; lignes: string[] }[] {
  const blocs: { liste: boolean; lignes: string[] }[] = [];
  for (const brut of texte.split('\n')) {
    const ligne = brut.trim();
    if (!ligne) { blocs.push({ liste: false, lignes: [] }); continue; }
    const liste = /^[-*•]\s+/.test(ligne);
    const propre = ligne.replace(/^[-*•]\s+/, '');
    const dernier = blocs[blocs.length - 1];
    if (dernier && dernier.liste === liste && (liste || dernier.lignes.length)) dernier.lignes.push(propre);
    else blocs.push({ liste, lignes: [propre] });
  }
  return blocs.filter(b => b.lignes.length);
}

/**
 * Base de connaissances (Paramètres) : ce que l'équipe sait de l'entreprise.
 * GET /connaissances/base (résumé versionné, éléments, performances, propositions),
 * PUT /connaissances/elements/{cle}, POST /connaissances/propositions/{id}/decision,
 * GET/POST /connaissances, POST /connaissances/{id}/validation, DELETE /connaissances/{id} (code).
 * Écriture réservée à `connaissances:modifier` ; sinon lecture seule.
 */
@Component({
  selector: 'app-connaissances-page',
  imports: [FormsModule, NgTemplateOutlet, RouterLink, BadgeEtatComponent, EntetePageComponent, EtatListeComponent, IconeComponent],
  templateUrl: './connaissances-page.component.html',
  styleUrl: './connaissances-page.component.scss',
})
export class ConnaissancesPageComponent {
  private api = inject(Api);
  private codes = inject(CodeConfirmation);
  private toast = inject(ToastService);
  readonly droits = inject(Droits);

  etat = signal<'chargement' | 'erreur' | 'pret'>('chargement');
  erreur = signal('');
  base = signal<BaseConnaissance | null>(null);
  onglet = signal<Onglet>('resume');
  version = signal<number | null>(null);
  domaine = signal('');

  etatAjouts = signal<'chargement' | 'erreur' | 'pret'>('chargement');
  erreurAjouts = signal('');
  ajouts = signal<ConnaissanceAjoutee[]>([]);

  envoi = signal(false);
  /** Proposition en cours de décision (boutons désactivés sur sa ligne). */
  enDecision = signal<string | null>(null);
  erreurEnvoi = signal('');
  message = signal('');

  /** Fenêtres : modifier un élément, ajouter, supprimer une connaissance ajoutée. */
  modif = signal<ElementBase | null>(null);
  ajout = signal(false);
  suppression = signal<ConnaissanceAjoutee | null>(null);
  valeur = '';
  titre = '';
  texte = '';

  readonly titreMax = TITRE_MAX;
  readonly texteMax = TEXTE_MAX;
  readonly dateJour = dateJour;
  readonly dateCourte = dateCourte;
  readonly nomSource = nomSource;
  readonly nomDomaine = nomDomaine;
  readonly preuve = preuve;
  readonly infosElement = infosElement;
  readonly blocsResume = blocsResume;

  private readonly masques = new Set(ETATS_MASQUES.connaissances ?? []);
  private readonly visibles = (l: ElementBase[] | undefined) => (l ?? []).filter(e => !this.masques.has(e.statut));

  readonly elements = computed(() => this.visibles(this.base()?.elements));
  readonly performances = computed(() => this.visibles(this.base()?.performances));
  readonly propositions = computed(() => (this.base()?.propositions ?? []).filter(e => e.statut === 'proposee'));
  readonly domaines = computed(() => [...new Set(this.elements().map(e => e.domaine))]);
  readonly elementsFiltres = computed(() => {
    const d = this.domaine();
    return d ? this.elements().filter(e => e.domaine === d) : this.elements();
  });
  readonly resume = computed<ResumeBase | null>(() => {
    const b = this.base();
    if (!b) return null;
    return b.versions.find(v => v.version === this.version()) ?? b.resume;
  });
  /** Rien du tout à montrer : le questionnaire d'accueil n'a encore rien laissé. */
  readonly vide = computed(() => {
    const b = this.base();
    return !!b && !b.resume && !this.elements().length && !this.performances().length && !this.propositions().length;
  });
  readonly onglets = computed<{ id: Onglet; nom: string }[]>(() => [
    { id: 'resume', nom: 'Résumé' },
    { id: 'elements', nom: 'Éléments connus' },
    { id: 'performances', nom: 'Performances' },
    { id: 'propositions', nom: this.propositions().length ? `Propositions (${this.propositions().length})` : 'Propositions' },
    { id: 'ajouts', nom: 'Ajoutées' },
  ]);

  constructor() {
    void this.charger();
  }

  async charger() {
    this.etat.set('chargement');
    void this.chargerAjouts();
    try {
      const b = await this.api.get<BaseConnaissance>('/connaissances/base');
      this.base.set(b);
      if (!b.versions.some(v => v.version === this.version())) this.version.set(b.resume?.version ?? null);
      this.etat.set('pret');
    } catch (e) {
      this.erreur.set(lireErreur(e).message);
      this.etat.set('erreur');
    }
  }

  async chargerAjouts() {
    this.etatAjouts.set('chargement');
    try {
      this.ajouts.set(await this.api.get<ConnaissanceAjoutee[]>('/connaissances'));
      this.etatAjouts.set('pret');
    } catch (e) {
      this.erreurAjouts.set(lireErreur(e).message);
      this.etatAjouts.set('erreur');
    }
  }

  choisirOnglet(o: Onglet) {
    this.onglet.set(o);
    this.message.set('');
  }

  /** Flèches gauche et droite entre les onglets (motif « tablist »). */
  clavierOnglets(ev: KeyboardEvent) {
    if (ev.key !== 'ArrowRight' && ev.key !== 'ArrowLeft') return;
    const ids = this.onglets().map(o => o.id);
    const i = ids.indexOf(this.onglet());
    const suivant = ids[(i + (ev.key === 'ArrowRight' ? 1 : ids.length - 1)) % ids.length];
    this.choisirOnglet(suivant);
    ev.preventDefault();
    (ev.currentTarget as HTMLElement).querySelector<HTMLElement>(`#o-${suivant}`)?.focus();
  }

  // ---------- Éléments ----------

  ouvrirModif(e: ElementBase) {
    this.valeur = e.statut === 'inconnue' ? '' : e.texte;
    this.erreurEnvoi.set('');
    this.message.set('');
    this.modif.set(e);
  }

  async enregistrerValeur() {
    const e = this.modif();
    if (!e || !this.valeur.trim() || this.envoi()) return;
    this.envoi.set(true);
    this.erreurEnvoi.set('');
    try {
      const mis = await this.api.put<ElementBase>(`/connaissances/elements/${encodeURIComponent(e.cle)}`,
        { valeur: valeurSaisie(e.valeur, this.valeur) });
      this.base.update(b => b && { ...b, elements: b.elements.map(x => (x.cle === mis.cle ? mis : x)) });
      this.modif.set(null);
      this.dire('La valeur est enregistrée. Le résumé sera mis à jour par votre équipe.', 'La valeur est enregistrée.');
    } catch (err) {
      this.erreurEnvoi.set(lireErreur(err).message);
    } finally {
      this.envoi.set(false);
    }
  }

  // ---------- Propositions ----------

  async decider(e: ElementBase, decision: 'valider' | 'refuser') {
    if (this.enDecision()) return;
    this.enDecision.set(e.id);
    this.erreurEnvoi.set('');
    this.message.set('');
    try {
      const mis = await this.api.post<ElementBase>(`/connaissances/propositions/${e.id}/decision`, { decision });
      this.base.update(b => {
        if (!b) return b;
        const propositions = b.propositions.filter(x => x.id !== e.id);
        // Acceptée : elle devient la valeur courante de son information.
        const elements = decision === 'valider' && mis.statut === 'validee'
          ? [...b.elements.filter(x => x.cle !== mis.cle), mis]
          : b.elements;
        return { ...b, propositions, elements };
      });
      this.dire(decision === 'valider' ? 'La proposition est acceptée. Le résumé sera mis à jour.' : 'La proposition est refusée. Elle ne sera plus proposée.',
        decision === 'valider' ? 'Proposition acceptée.' : 'Proposition refusée.');
    } catch (err) {
      this.erreurEnvoi.set(lireErreur(err).message);
    } finally {
      this.enDecision.set(null);
    }
  }

  // ---------- Connaissances ajoutées ----------

  ouvrirAjout() {
    this.titre = '';
    this.texte = '';
    this.erreurEnvoi.set('');
    this.message.set('');
    this.ajout.set(true);
  }

  async ajouter() {
    const titre = this.titre.trim();
    const texte = this.texte.trim();
    if (!titre || !texte || this.envoi()) return;
    this.envoi.set(true);
    this.erreurEnvoi.set('');
    try {
      await this.api.post('/connaissances', { titre, texte });
      this.ajout.set(false);
      this.dire('La connaissance est ajoutée. Votre équipe l’utilisera une fois validée.', 'La connaissance est ajoutée.');
      await this.chargerAjouts();
    } catch (err) {
      this.erreurEnvoi.set(lireErreur(err).message);
    } finally {
      this.envoi.set(false);
    }
  }

  async valider(k: ConnaissanceAjoutee) {
    if (this.envoi()) return;
    this.envoi.set(true);
    this.erreurEnvoi.set('');
    this.message.set('');
    try {
      await this.api.post(`/connaissances/${k.document_id}/validation`);
      this.ajouts.update(l => l.map(x => (x.document_id === k.document_id ? { ...x, statut: 'valide' as const } : x)));
      this.dire('La connaissance est validée : votre équipe peut s’en servir.', 'La connaissance est validée.');
    } catch (err) {
      this.erreurEnvoi.set(lireErreur(err).message);
    } finally {
      this.envoi.set(false);
    }
  }

  demanderSuppression(k: ConnaissanceAjoutee) {
    this.erreurEnvoi.set('');
    this.message.set('');
    this.suppression.set(k);
  }

  async supprimer() {
    const k = this.suppression();
    if (!k || this.envoi()) return;
    this.envoi.set(true);
    this.erreurEnvoi.set('');
    try {
      const fait = await this.codes.executer(h => this.api.supprimer(`/connaissances/${k.document_id}`, h).then(() => true));
      if (!fait) return;
      this.suppression.set(null);
      this.ajouts.update(l => l.filter(x => x.document_id !== k.document_id));
      this.dire('La connaissance est supprimée.', 'La connaissance est supprimée.');
    } catch (err) {
      this.erreurEnvoi.set(lireErreur(err).message);
    } finally {
      this.envoi.set(false);
    }
  }

  @HostListener('document:keydown.escape')
  fermer() {
    // La fenêtre du code se ferme d'abord (elle gère sa propre touche Échap).
    if (this.envoi() || this.codes.demande()) return;
    this.modif.set(null);
    this.ajout.set(false);
    this.suppression.set(null);
  }

  private dire(message: string, toast: string) {
    this.message.set(message);
    this.toast.show(toast);
  }
}
