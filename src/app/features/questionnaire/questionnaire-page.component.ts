import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Api, lireErreur } from '../../core/api/api';
import {
  ArticleCatalogue, BilanExigence, ElementConnu, EtatAccueil, ImageAccueil, LectureQuestion, QuestionAccueil,
} from '../../core/api/modeles';
import { Session } from '../../core/api/session';
import { motEtat } from '../../core/libelles';
import { EntetePageComponent } from '../../shared/entete-page/entete-page.component';
import { IconeComponent } from '../../shared/icone/icone.component';
import { LosangeComponent } from '../../shared/losange/losange.component';

/** Écran affiché, déduit de l'état renvoyé par le serveur. */
export type EcranAccueil =
  | 'certification' | 'preparation' | 'question' | 'images' | 'redaction' | 'resume' | 'corrections'
  | 'suspendu' | 'fin';

/** Ligne du catalogue en cours de saisie : les champs facultatifs restent des textes. */
export interface LigneCatalogue {
  nature: 'produit' | 'service';
  nom: string;
  categorie: string;
  description: string;
  prix: string;
  unite: string;
  disponible: boolean;
}

/** Noms courts des 10 questions de base (doc. backend 2, § 5.1), pour le choix des points à corriger. */
const NOMS_QUESTIONS: Record<string, string> = {
  types_activite: "Type d'activité", description: 'Description', local: 'Local', catalogue: 'Articles et services',
  cible: 'Clients', zone_geographique: 'Zone géographique', vision: 'Vision', valeurs: 'Valeurs',
  objectifs: 'Objectifs', ton: 'Ton',
};
const NOMS_EXIGENCE: Record<string, string> = { produit: 'Vos produits', local: 'Votre local' };
const FORMATS_PHOTO = ['image/jpeg', 'image/png'];
const POIDS_MAX_PHOTO = 10 * 1024 * 1024;
const SUIVI_MS = 3000;
const SUIVI_COLLABORATEUR_MS = 30000;
const SUIVI_LECTURE_MS = 1500;
const ESSAIS_LECTURE = 60;
/** Ces éléments ne se corrigent pas dans l'encadré (logo et charte ont leur page, les types leur question). */
const NON_CORRIGEABLES = ['logo', 'charte', 'types_activite'];
/** Au-delà, l'encadré « Ce que nous savons déjà » se replie (un bouton déplie le reste). */
export const CONNU_VISIBLES = 5;

/**
 * Questionnaire d'accueil (GET /v1/accueil), dans le cadre de l'application : certification, questions
 * de base puis adaptées, photos contrôlées, résumé à valider ou à corriger.
 *
 * Le serveur décide de tout (questions indispensables, essais, passage d'une étape à l'autre) ;
 * la page affiche son état et envoie les réponses. Chaque action renvoie le nouvel état.
 * Seul l'administrateur (entreprise:modifier) répond : le collaborateur voit un écran d'attente.
 */
@Component({
  selector: 'app-questionnaire-page',
  imports: [FormsModule, NgTemplateOutlet, RouterLink, EntetePageComponent, IconeComponent, LosangeComponent],
  templateUrl: './questionnaire-page.component.html',
  styleUrl: './questionnaire-page.component.scss'
})
export class QuestionnairePageComponent implements OnInit, OnDestroy {
  private api = inject(Api);
  private session = inject(Session);
  private router = inject(Router);
  private minuterie: ReturnType<typeof setTimeout> | null = null;
  private detruit = false;

  etat = signal<EtatAccueil | null>(null);
  busy = signal(false);
  error = signal('');
  erreurChargement = signal('');
  /** Le texte de la certification a changé depuis l'affichage. */
  certificationPerimee = signal(false);
  /** Le serveur a refusé une action faute de droit : écran d'attente du collaborateur. */
  refuse = signal(false);
  /** Choix des points à corriger, ouvert depuis le résumé. */
  choixCorrections = signal(false);

  // Saisie de la question en cours
  certifie = false;
  texte = '';
  autre = '';
  choixFait = signal('');
  typesCoches = signal<string[]>([]);
  principal = signal('');
  lignes = signal<LigneCatalogue[]>([]);
  erreursLignes = signal<Record<number, string>>({});

  // « Ce que nous savons déjà »
  enEdition = signal<string | null>(null);
  valeurEditee = '';
  connuDeplie = signal(false);
  readonly connuVisibles = CONNU_VISIBLES;
  erreurConnu = signal('');

  // Photos
  erreursPhotos = signal<Record<string, string>>({});
  survol = signal<string | null>(null);

  // Corrections
  aCorriger = signal<string[]>([]);
  texteCorrection = '';

  // Lecture à voix haute
  lecture = signal<'pret' | 'preparation' | 'prete' | 'lecture'>('pret');
  messageLecture = signal('');
  private audio: HTMLAudioElement | null = null;
  private tacheLecture: string | null = null;
  private lectureDe: string | null = null;

  /** Seul l'administrateur de l'entreprise répond. */
  modifiable = computed(() => this.session.profil()?.permissions?.includes('entreprise:modifier') ?? false);

  ecran = computed<EcranAccueil>(() => {
    const e = this.etat();
    if (!e) return 'preparation';
    if (e.valide) return 'fin';
    if (e.etat === 'certification') return 'certification';
    if (e.etat === 'suspendu') return 'suspendu';
    if (e.question || e.coherence) return 'question';
    if (e.etat === 'synthese') {
      if (!e.resume) return 'redaction';
      return this.choixCorrections() ? 'corrections' : 'resume';
    }
    if (e.etat === 'images') return 'images';
    return 'preparation';
  });

  /** Écran d'attente du collaborateur, tant que le questionnaire n'est pas validé. */
  attenteCollaborateur = computed(() => (!this.modifiable() || this.refuse()) && !this.etat()?.valide);

  maximum = computed(() => this.etat()?.maximum_questions || 15);

  /** « Question N sur 15 au plus » : rang de la question en cours parmi celles posées ou à poser. */
  numero = computed(() => {
    const e = this.etat();
    if (!e?.question) return 0;
    const rang = e.questions.findIndex(q => q.cle === e.question!.cle);
    const n = rang >= 0 ? rang + 1 : e.questions.filter(q => !['ouverte', 'jugement'].includes(q.statut)).length + 1;
    return Math.min(n, this.maximum());
  });

  pourcentage = computed(() => Math.round((this.numero() / this.maximum()) * 100));

  /** Points proposés à la correction : les questions posées, puis les autres informations connues. */
  points = computed(() => {
    const e = this.etat();
    if (!e) return [];
    const vus = new Set<string>();
    const liste: { cle: string; libelle: string }[] = [];
    for (const q of e.questions) {
      if (vus.has(q.cle)) continue;
      vus.add(q.cle);
      liste.push({ cle: q.cle, libelle: e.connu.find(c => c.cle === q.cle)?.libelle ?? NOMS_QUESTIONS[q.cle] ?? q.intitule });
    }
    for (const c of e.connu) {
      if (vus.has(c.cle) || ['logo', 'charte'].includes(c.cle)) continue;
      vus.add(c.cle);
      liste.push({ cle: c.cle, libelle: c.libelle });
    }
    return liste;
  });

  photosRetenues = computed(() =>
    (this.etat()?.images ?? []).filter(i => i.resultat === 'acceptee' || i.resultat === 'confirmee'));

  async ngOnInit() {
    await this.charger();
  }

  ngOnDestroy() {
    this.detruit = true;
    if (this.minuterie) clearTimeout(this.minuterie);
    this.arreterLecture();
  }

  private appliquer(etat: EtatAccueil) {
    const precedente = this.etat()?.question;
    this.etat.set(etat);
    if (etat.valide) this.session.accueilValide.set(true);
    if (etat.etat !== 'synthese') this.choixCorrections.set(false);
    const q = etat.question;
    // Nouvelle question, ou même question relancée : la saisie repart de zéro.
    if (q?.cle !== precedente?.cle || q?.tentatives !== precedente?.tentatives) {
      if (q?.cle !== precedente?.cle) this.arreterLecture();
      this.texte = '';
      this.autre = '';
      this.choixFait.set('');
      this.erreursLignes.set({});
      this.typesCoches.set([...etat.types]);
      this.principal.set(etat.type_principal ?? '');
      if (q?.type_reponse === 'catalogue' && (q.cle !== precedente?.cle || !this.lignes().length)) {
        this.lignes.set(etat.catalogue.length ? etat.catalogue.map(a => this.versLigne(a)) : [this.ligneVide(etat)]);
      }
    }
    this.suivre(etat);
  }

  /** Léo prépare les questions, lit une réponse ou contrôle une photo : on revient voir. */
  private suivre(etat: EtatAccueil) {
    if (this.minuterie) clearTimeout(this.minuterie);
    this.minuterie = null;
    if (this.detruit || etat.valide) return;
    let delai = 0;
    if (this.attenteCollaborateur()) delai = SUIVI_COLLABORATEUR_MS;
    else if (
      etat.en_attente_modele
      || etat.etat === 'lecture_existant'
      || etat.question?.statut === 'jugement'
      || etat.images.some(i => i.resultat === 'en_attente_controle')
      || (etat.etat === 'synthese' && !etat.resume)
      || (etat.etat === 'questions_dynamiques' && !etat.question && !etat.coherence)
    ) delai = SUIVI_MS;
    if (delai) this.minuterie = setTimeout(() => void this.charger(), delai);
  }

  async charger() {
    try {
      this.appliquer(await this.api.get<EtatAccueil>('/accueil'));
      this.erreurChargement.set('');
    } catch (e) {
      const message = lireErreur(e).message;
      if (this.etat()) this.error.set(message);
      else this.erreurChargement.set(message);
    }
  }

  private async action(appel: () => Promise<EtatAccueil>): Promise<boolean> {
    this.busy.set(true);
    this.error.set('');
    try {
      this.appliquer(await appel());
      return true;
    } catch (e) {
      const err = lireErreur(e);
      if (err.code === 'permission_manquante') this.refuse.set(true);
      else if (err.code === 'certification_perimee') {
        this.certificationPerimee.set(true);
        this.certifie = false;
        await this.charger();
      } else if (err.code === 'accueil_suspendu') {
        await this.charger();
      } else {
        this.error.set(err.message);
      }
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  // ---------- Certification ----------

  async commencer(e: EtatAccueil) {
    if (!this.certifie) return;
    const ok = await this.action(() =>
      this.api.post<EtatAccueil>('/accueil/certification', { accepte: true, version: e.certification.version }));
    if (ok) this.certificationPerimee.set(false);
  }

  // ---------- Questions ----------

  /** Choix proposés : ceux de la relance (3e essai) d'abord, sinon ceux de la question. */
  choixDe(q: QuestionAccueil): string[] {
    if (q.relance?.choix?.length) return q.relance.choix;
    if (q.type_reponse === 'local') return q.choix.length ? q.choix : ['Oui', 'Non'];
    return q.choix;
  }

  /** Au 3e essai, une question en texte devient un choix, avec « Autre » en texte libre. */
  enChoix(q: QuestionAccueil): boolean {
    return q.type_reponse === 'choix' || (q.type_reponse === 'texte' && !!q.relance?.choix?.length);
  }

  /** Réponse précédente, réaffichée au-dessus de la relance de Léo. */
  reponsePrecedente(q: QuestionAccueil): string {
    return typeof q.reponse === 'string' ? q.reponse : '';
  }

  choisir(valeur: string) {
    this.choixFait.set(this.choixFait() === valeur ? '' : valeur);
    if (this.choixFait()) this.autre = '';
  }

  /** Valeur envoyée pour la question, ou null tant qu'elle est incomplète. */
  valeurDe(q: QuestionAccueil): unknown {
    switch (q.type_reponse) {
      case 'types': {
        const types = this.typesCoches();
        return types.length && types.includes(this.principal()) ? { types, principal: this.principal() } : null;
      }
      case 'local':
        return this.choixFait() || null;
      case 'catalogue':
        return this.lignes().length ? this.lignes() : null;
      default:
        if (this.enChoix(q)) return this.choixFait() || this.autre.trim() || null;
        return this.texte.trim() || null;
    }
  }

  async envoyerQuestion(q: QuestionAccueil) {
    if (q.type_reponse === 'catalogue') return this.envoyerCatalogue(q);
    const valeur = this.valeurDe(q);
    if (valeur === null) {
      this.error.set(q.type_reponse === 'types'
        ? 'Cochez au moins un type, puis choisissez le principal parmi les types cochés.'
        : 'Écrivez ou choisissez une réponse.');
      return;
    }
    await this.envoyer(q, valeur);
  }

  envoyer(q: QuestionAccueil, reponse: unknown) {
    const valeur = typeof reponse === 'string' ? reponse.trim() : reponse;
    return this.action(() => this.api.post<EtatAccueil>(`/accueil/reponses/${q.cle}`, { reponse: valeur }));
  }

  jeNeSaisPas(q: QuestionAccueil) {
    return this.action(() => this.api.post<EtatAccueil>(`/accueil/reponses/${q.cle}`, { je_ne_sais_pas: true }));
  }

  libelleType(e: EtatAccueil, code: string) {
    return e.types_disponibles.find(t => t.code === code)?.libelle ?? code;
  }

  basculerType(code: string) {
    this.typesCoches.update(t => (t.includes(code) ? t.filter(x => x !== code) : [...t, code]));
    const coches = this.typesCoches();
    if (!coches.includes(this.principal())) this.principal.set(coches.length === 1 ? coches[0] : '');
    else if (coches.length === 1) this.principal.set(coches[0]);
  }

  confirmerTypes(ajouter: boolean) {
    return this.action(() => this.api.post<EtatAccueil>('/accueil/types/confirmation', { ajouter }));
  }

  reprendre() {
    return this.action(() => this.api.post<EtatAccueil>('/accueil/reprise'));
  }

  // ---------- Catalogue ----------

  private versLigne(a: ArticleCatalogue): LigneCatalogue {
    return {
      nature: a.nature, nom: a.nom, categorie: a.categorie ?? '', description: a.description ?? '',
      prix: a.prix == null ? '' : String(a.prix), unite: a.unite ?? '', disponible: a.disponible,
    };
  }

  private ligneVide(e: EtatAccueil): LigneCatalogue {
    const nature = e.types.includes('produit_physique') ? 'produit' : 'service';
    return { nature, nom: '', categorie: '', description: '', prix: '', unite: '', disponible: true };
  }

  ajouterLigne(e: EtatAccueil) {
    this.lignes.update(l => [...l, this.ligneVide(e)]);
  }

  retirerLigne(i: number) {
    this.lignes.update(l => l.filter((_, j) => j !== i));
    this.erreursLignes.set({});
  }

  majLigne(i: number, champ: Partial<LigneCatalogue>) {
    this.lignes.update(l => l.map((a, j) => (j === i ? { ...a, ...champ } : a)));
    if (this.erreursLignes()[i]) this.erreursLignes.update(({ [i]: _, ...reste }) => reste);
  }

  async envoyerCatalogue(q: QuestionAccueil) {
    const lignes = this.lignes();
    const manquants: Record<number, string> = {};
    lignes.forEach((a, i) => {
      if (!a.nom.trim()) manquants[i] = `Ligne ${i + 1} : le nom est obligatoire`;
    });
    this.erreursLignes.set(manquants);
    if (!lignes.length) {
      this.error.set('La liste est obligatoire : ajoutez au moins une ligne avec un nom.');
      return;
    }
    if (Object.keys(manquants).length) return;
    const liste = lignes.map(a => ({
      nature: a.nature,
      nom: a.nom.trim(),
      categorie: a.categorie.trim() || null,
      description: a.description.trim() || null,
      prix: a.prix.trim() || null,
      unite: a.unite.trim() || null,
      disponible: a.disponible,
    }));
    this.busy.set(true);
    this.error.set('');
    try {
      this.appliquer(await this.api.post<EtatAccueil>(`/accueil/reponses/${q.cle}`, { reponse: liste }));
    } catch (e) {
      const err = lireErreur(e);
      // « Ligne 3 : le nom est obligatoire » : l'erreur va sur la ligne concernée.
      const ligne = /Ligne\s+(\d+)/i.exec(err.message);
      if (err.code === 'ligne_invalide' && ligne) this.erreursLignes.set({ [Number(ligne[1]) - 1]: err.message });
      else if (err.code === 'permission_manquante') this.refuse.set(true);
      else this.error.set(err.message);
    } finally {
      this.busy.set(false);
    }
  }

  // ---------- « Ce que nous savons déjà » ----------

  /** Éléments affichés : les premiers, tout si l'encadré est déplié ou si l'un des suivants est en cours de correction. */
  connuAffiches(e: EtatAccueil) {
    const edite = e.connu.findIndex(c => c.cle === this.enEdition());
    return this.connuDeplie() || edite >= CONNU_VISIBLES ? e.connu : e.connu.slice(0, CONNU_VISIBLES);
  }

  /** Valeur lisible : les types d'activité par leur libellé (jamais leur code), et une majuscule initiale. */
  texteConnu(e: EtatAccueil, c: ElementConnu) {
    if (c.cle === 'types_activite' && e.types.length) {
      return e.types
        .map(t => this.libelleType(e, t) + (e.types.length > 1 && t === e.type_principal ? ' (principal)' : ''))
        .join(', ');
    }
    const t = (c.texte ?? '').trim();
    if (!t) return 'Non renseigné';
    // Une adresse e-mail ou web garde sa casse.
    return /@|:\/\/|^www\./i.test(t) ? t : t.charAt(0).toLocaleUpperCase('fr') + t.slice(1);
  }

  corrigeable(cle: string) {
    return !NON_CORRIGEABLES.includes(cle);
  }

  editer(c: ElementConnu) {
    this.enEdition.set(c.cle);
    this.erreurConnu.set('');
    this.valeurEditee = typeof c.valeur === 'string' ? c.valeur : c.texte;
  }

  annulerEdition() {
    this.enEdition.set(null);
    this.erreurConnu.set('');
  }

  async corrigerConnu(cle: string) {
    const valeur = this.valeurEditee.trim();
    if (!valeur) {
      this.erreurConnu.set('La valeur ne peut pas être vide.');
      return;
    }
    this.busy.set(true);
    this.erreurConnu.set('');
    try {
      this.appliquer(await this.api.put<EtatAccueil>(`/accueil/connu/${cle}`, { valeur }));
      this.enEdition.set(null);
    } catch (e) {
      const err = lireErreur(e);
      if (err.code === 'permission_manquante') this.refuse.set(true);
      else this.erreurConnu.set(err.message);
    } finally {
      this.busy.set(false);
    }
  }

  // ---------- Photos ----------

  exigences(e: EtatAccueil): { code: string; nom: string; bilan: BilanExigence; complete: boolean }[] {
    return Object.entries(e.exigences_images).map(([code, bilan]) => ({
      code, nom: NOMS_EXIGENCE[code] ?? code, bilan, complete: bilan.manquantes === 0 && bilan.retenues >= bilan.minimum,
    }));
  }

  compte(b: BilanExigence): string {
    const retenues = b.retenues > 1 ? `${b.retenues} retenues` : `${b.retenues} retenue`;
    const demandees = b.minimum > 1 ? `${b.minimum} demandées` : `${b.minimum} demandée`;
    return `${retenues} sur ${demandees}`;
  }

  imagesDe(e: EtatAccueil, code: string): ImageAccueil[] {
    return e.images.filter(i => i.exigence === code);
  }

  motPhoto(i: ImageAccueil) {
    return motEtat('photosAccueil', i.resultat);
  }

  textePhoto(i: ImageAccueil): string {
    switch (i.resultat) {
      case 'en_attente_controle': return 'Léo vérifie la photo.';
      case 'douteuse':
      case 'refusee': return i.motif || i.ce_que_montre || '';
      case 'confirmee': return i.ce_que_montre || 'Vous avez confirmé cette photo.';
      default: return i.ce_que_montre || '';
    }
  }

  choisirFichier(exigence: string, evenement: Event) {
    const champ = evenement.target as HTMLInputElement;
    const fichier = champ.files?.[0];
    champ.value = '';
    if (fichier) void this.deposer(exigence, fichier);
  }

  survoler(exigence: string, evenement: DragEvent) {
    evenement.preventDefault();
    this.survol.set(exigence);
  }

  lacher(exigence: string, evenement: DragEvent) {
    evenement.preventDefault();
    this.survol.set(null);
    const fichier = evenement.dataTransfer?.files?.[0];
    if (fichier) void this.deposer(exigence, fichier);
  }

  private erreurPhoto(exigence: string, message: string) {
    this.erreursPhotos.update(e => ({ ...e, [exigence]: message }));
  }

  /** Contrôle immédiat (format, poids), puis la photo part brute dans le corps de la requête. */
  async deposer(exigence: string, fichier: File) {
    this.erreurPhoto(exigence, '');
    if (!FORMATS_PHOTO.includes(fichier.type)) {
      this.erreurPhoto(exigence, 'Choisissez une photo JPG ou PNG.');
      return;
    }
    if (fichier.size > POIDS_MAX_PHOTO) {
      this.erreurPhoto(exigence, 'Photo trop lourde : 10 Mo au plus.');
      return;
    }
    this.busy.set(true);
    try {
      this.appliquer(await this.api.put<EtatAccueil>(`/accueil/images/${exigence}`, fichier));
    } catch (e) {
      const err = lireErreur(e);
      if (err.code === 'permission_manquante') this.refuse.set(true);
      else this.erreurPhoto(exigence, err.message);
    } finally {
      this.busy.set(false);
    }
  }

  confirmerImage(i: ImageAccueil) {
    return this.action(() => this.api.post<EtatAccueil>(`/accueil/images/${i.id}/confirmation`));
  }

  retirerImage(i: ImageAccueil) {
    return this.action(() => this.api.supprimer<EtatAccueil>(`/accueil/images/${i.id}`));
  }

  // ---------- Résumé et corrections ----------

  ouvrirCorrections() {
    this.aCorriger.set([]);
    this.texteCorrection = '';
    this.error.set('');
    this.choixCorrections.set(true);
  }

  fermerCorrections() {
    this.error.set('');
    this.choixCorrections.set(false);
  }

  basculerCorrection(cle: string) {
    this.aCorriger.update(c => (c.includes(cle) ? c.filter(x => x !== cle) : [...c, cle]));
  }

  /** Les points choisis sont rouverts ; Léo les repose, puis refait le résumé. */
  async corriger() {
    if (!this.aCorriger().length && !this.texteCorrection.trim()) {
      this.error.set('Choisissez les points à corriger, ou écrivez ce qui est faux.');
      return;
    }
    const ok = await this.action(() =>
      this.api.post<EtatAccueil>('/accueil/corrections', { cles: this.aCorriger(), texte: this.texteCorrection.trim() || null }),
    );
    if (ok) this.choixCorrections.set(false);
  }

  valider() {
    return this.action(() => this.api.post<EtatAccueil>('/accueil/validation'));
  }

  commencerAvecEquipe() {
    void this.router.navigateByUrl('/conversation');
  }

  async deconnecter() {
    await this.session.fermer();
    await this.router.navigateByUrl('/connexion');
  }

  // ---------- Lecture à voix haute (« Écouter ») ----------

  libelleLecture(): string {
    switch (this.lecture()) {
      case 'preparation': return 'Préparation…';
      case 'lecture': return 'Arrêter';
      default: return 'Écouter';
    }
  }

  /** La voix est préparée par la plateforme, puis jouée ; le son est effacé après l'écoute. */
  async ecouter(q: QuestionAccueil) {
    const etat = this.lecture();
    if (etat === 'lecture') return this.arreterLecture();
    if (etat === 'prete' && this.audio && this.lectureDe === q.cle) return this.jouer();
    if (etat === 'preparation') return;
    this.messageLecture.set('');
    this.lecture.set('preparation');
    this.lectureDe = q.cle;
    try {
      const { tache_id } = await this.api.post<{ tache_id: string }>(`/accueil/questions/${q.cle}/lecture`);
      this.tacheLecture = tache_id;
      const url = await this.attendreLecture(tache_id);
      if (this.lectureDe !== q.cle || this.detruit) return;
      if (!url) {
        this.arreterLecture();
        this.messageLecture.set('Lecture indisponible');
        return;
      }
      this.audio = new Audio(url);
      this.audio.onended = () => this.arreterLecture();
      this.audio.onerror = () => {
        this.arreterLecture();
        this.messageLecture.set('Lecture indisponible');
      };
      await this.jouer();
    } catch (e) {
      this.arreterLecture();
      const err = lireErreur(e);
      this.messageLecture.set(err.code.startsWith('http_') || err.code === 'inconnue' ? 'Lecture indisponible' : err.message);
    }
  }

  private async jouer() {
    if (!this.audio) return;
    try {
      this.lecture.set('lecture');
      await this.audio.play();
    } catch (e) {
      // Lecture refusée par le navigateur (le clic est trop ancien) : la voix reste prête.
      if (e instanceof DOMException && e.name === 'NotAllowedError') this.lecture.set('prete');
      else {
        this.arreterLecture();
        this.messageLecture.set('Lecture indisponible');
      }
    }
  }

  private async attendreLecture(tache: string): Promise<string | null> {
    for (let i = 0; i < ESSAIS_LECTURE && !this.detruit && this.tacheLecture === tache; i++) {
      const r = await this.api.get<LectureQuestion>(`/accueil/lectures/${tache}`);
      if (r.etat === 'prete') return r.url;
      if (r.etat === 'echec') return null;
      await new Promise(fin => setTimeout(fin, SUIVI_LECTURE_MS));
    }
    return null;
  }

  arreterLecture() {
    if (this.audio) {
      this.audio.onended = null;
      this.audio.onerror = null;
      this.audio.pause();
      this.audio = null;
    }
    if (this.tacheLecture) {
      void this.api.supprimer(`/accueil/lectures/${this.tacheLecture}`).catch(() => undefined);
      this.tacheLecture = null;
    }
    this.lectureDe = null;
    this.lecture.set('pret');
  }
}
