import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Api, lireErreur } from '../../core/api/api';
import { ArticleCatalogue, EtatAccueil, ImageAccueil, QuestionAccueil } from '../../core/api/modeles';
import { Session } from '../../core/api/session';

const RESULTATS: Record<string, string> = {
  en_attente_controle: 'En attente de contrôle',
  acceptee: 'Acceptée',
  refusee: 'Refusée',
  douteuse: 'À confirmer',
  confirmee: 'Confirmée par vous',
};

/**
 * Questionnaire d'accueil (GET /v1/accueil) : certification, ce que la plateforme sait déjà,
 * questions fixes puis adaptées à l'activité, liste des articles ou services, photos
 * contrôlées, résumé à valider ou à corriger.
 *
 * Le serveur décide de tout (questions bloquantes, essais, passage d'une étape à l'autre) ;
 * cette page affiche son état et envoie les réponses. Chaque action renvoie le nouvel état.
 * Repris de l'ancienne interface (pages/questionnaire.ts, branche main).
 */
@Component({
  selector: 'app-questionnaire-page',
  imports: [FormsModule, RouterLink],
  templateUrl: './questionnaire-page.component.html',
  styleUrl: './questionnaire-page.component.scss'
})
export class QuestionnairePageComponent implements OnInit, OnDestroy {
  private api = inject(Api);
  private session = inject(Session);
  private router = inject(Router);
  private minuterie: ReturnType<typeof setTimeout> | null = null;

  etat = signal<EtatAccueil | null>(null);
  busy = signal(false);
  error = signal('');
  enEdition = signal<string | null>(null);
  typesCoches = signal<string[]>([]);
  aCorriger = signal<string[]>([]);
  lignes = signal<ArticleCatalogue[]>([]);
  certifie = false;
  texte = '';
  principal = '';
  valeurEditee = '';
  texteCorrection = '';

  /** Seul l'administrateur de l'entreprise répond. */
  modifiable = computed(() => this.session.profil()?.permissions?.includes('entreprise:modifier') ?? false);

  /** Pourcentage d'avancement affiché, d'après l'étape du serveur. */
  progression = computed(() => {
    const ordre = ['certification', 'lecture_existant', 'questions_statiques', 'questions_dynamiques', 'images', 'synthese', 'valide'];
    const e = this.etat();
    if (!e) return 0;
    const i = ordre.indexOf(e.etat);
    return i < 0 ? 0 : Math.round((i / (ordre.length - 1)) * 100);
  });

  async ngOnInit() {
    await this.charger();
  }

  ngOnDestroy() {
    if (this.minuterie) clearTimeout(this.minuterie);
  }

  private appliquer(etat: EtatAccueil) {
    const precedente = this.etat()?.question?.cle;
    this.etat.set(etat);
    if (etat.question?.cle !== precedente) {
      this.texte = '';
      this.principal = etat.type_principal ?? '';
      this.typesCoches.set([...etat.types]);
      if (etat.question?.type_reponse === 'catalogue' && !this.lignes().length) {
        this.lignes.set(etat.catalogue.length ? etat.catalogue.map(a => ({ ...a })) : [this.ligneVide(etat)]);
      }
    }
    // Le modèle prépare les questions, lit une réponse ou contrôle une photo : on revient voir.
    if (this.minuterie) clearTimeout(this.minuterie);
    const attente = etat.en_attente_modele
      || etat.question?.statut === 'jugement'
      || etat.images.some(i => i.resultat === 'en_attente_controle');
    if (attente) this.minuterie = setTimeout(() => void this.charger(), 3000);
  }

  async charger() {
    try {
      this.appliquer(await this.api.get<EtatAccueil>('/accueil'));
    } catch (e) {
      this.error.set(lireErreur(e).message);
    }
  }

  private async action(appel: () => Promise<EtatAccueil>) {
    this.busy.set(true);
    this.error.set('');
    try {
      this.appliquer(await appel());
    } catch (e) {
      this.error.set(lireErreur(e).message);
    } finally {
      this.busy.set(false);
    }
  }

  commencer(e: EtatAccueil) {
    return this.action(() => this.api.post<EtatAccueil>('/accueil/certification', { accepte: true, version: e.certification.version }));
  }

  envoyer(q: QuestionAccueil, reponse: unknown) {
    const valeur = typeof reponse === 'string' ? reponse.trim() : reponse;
    return this.action(() => this.api.post<EtatAccueil>(`/accueil/reponses/${q.cle}`, { reponse: valeur }));
  }

  jeNeSaisPas(q: QuestionAccueil) {
    return this.action(() => this.api.post<EtatAccueil>(`/accueil/reponses/${q.cle}`, { je_ne_sais_pas: true }));
  }

  choixDe(q: QuestionAccueil): string[] {
    return q.relance?.choix?.length ? q.relance.choix : q.choix;
  }

  libelleType(e: EtatAccueil, code: string) {
    return e.types_disponibles.find(t => t.code === code)?.libelle ?? code;
  }

  basculerType(code: string) {
    this.typesCoches.update(t => (t.includes(code) ? t.filter(x => x !== code) : [...t, code]));
    if (!this.typesCoches().includes(this.principal)) this.principal = this.typesCoches()[0] ?? '';
  }

  confirmerTypes(ajouter: boolean) {
    return this.action(() => this.api.post<EtatAccueil>('/accueil/types/confirmation', { ajouter }));
  }

  reprendre() {
    return this.action(() => this.api.post<EtatAccueil>('/accueil/reprise'));
  }

  editer(cle: string, texte: string) {
    this.enEdition.set(cle);
    this.valeurEditee = texte;
  }

  async corrigerConnu(cle: string) {
    await this.action(() => this.api.put<EtatAccueil>(`/accueil/connu/${cle}`, { valeur: this.valeurEditee.trim() }));
    if (!this.error()) this.enEdition.set(null);
  }

  /** Logo, charte et types d'activité ne se corrigent pas ici. */
  corrigeable(cle: string) {
    return !['logo', 'charte', 'types_activite'].includes(cle);
  }

  private ligneVide(e: EtatAccueil): ArticleCatalogue {
    const nature = e.types.includes('produit_physique') ? 'produit' : 'service';
    return { nature, nom: '', categorie: null, prix: null, unite: null, disponible: true };
  }

  ajouterLigne(e: EtatAccueil) {
    this.lignes.update(l => [...l, this.ligneVide(e)]);
  }

  retirerLigne(i: number) {
    this.lignes.update(l => l.filter((_, j) => j !== i));
  }

  lignesValides() {
    return this.lignes().some(a => a.nom.trim());
  }

  envoyerCatalogue(q: QuestionAccueil) {
    const liste = this.lignes()
      .filter(a => a.nom.trim())
      .map(a => ({ ...a, prix: a.prix === '' ? null : a.prix }));
    return this.envoyer(q, liste);
  }

  exigences(e: EtatAccueil) {
    return Object.entries(e.exigences_images).map(([code, bilan]) => ({ code, bilan }));
  }

  imagesDe(e: EtatAccueil, code: string): ImageAccueil[] {
    return e.images.filter(i => i.exigence === code);
  }

  resultat(code: string) {
    return RESULTATS[code] ?? code;
  }

  /** La photo part brute dans le corps de la requête (PUT), comme dans l'ancienne interface. */
  async deposer(exigence: string, evenement: Event) {
    const champ = evenement.target as HTMLInputElement;
    const fichier = champ.files?.[0];
    if (!fichier) return;
    await this.action(() => this.api.put<EtatAccueil>(`/accueil/images/${exigence}`, fichier));
    champ.value = '';
  }

  confirmerImage(i: ImageAccueil) {
    return this.action(() => this.api.post<EtatAccueil>(`/accueil/images/${i.id}/confirmation`));
  }

  retirerImage(i: ImageAccueil) {
    return this.action(() => this.api.supprimer<EtatAccueil>(`/accueil/images/${i.id}`));
  }

  dejaQuestion(e: EtatAccueil, cle: string) {
    return e.questions.some(q => q.cle === cle);
  }

  basculerCorrection(cle: string) {
    this.aCorriger.update(c => (c.includes(cle) ? c.filter(x => x !== cle) : [...c, cle]));
  }

  /** Les points choisis sont repris par l'agent dans une conversation. */
  async corriger() {
    await this.action(() =>
      this.api.post<EtatAccueil>('/accueil/corrections', { cles: this.aCorriger(), texte: this.texteCorrection.trim() || null }),
    );
    if (!this.error()) await this.router.navigateByUrl('/conversation');
  }

  valider() {
    return this.action(() => this.api.post<EtatAccueil>('/accueil/validation'));
  }
}
