/**
 * Types des réponses de l'API (backend myMarketerTeam, /v1).
 * Repris de l'ancienne interface : `myMarketerTeam-backend/frontend/src/app/coeur/modeles.ts`.
 */

export type Offre = 'free' | 'standard' | 'premium';
export type Titre = 'responsable_marketing' | 'analyste' | 'commercial' | 'lecteur';
export type Langue = 'fr' | 'ar' | 'en' | 'es';

export interface JetonAcces {
  jeton_acces: string;
  type: 'Bearer';
  expire_dans: number;
}

export interface Profil {
  id: string;
  email: string;
  nom: string;
  prenom: string;
  telephone: string;
  offre_choisie: Offre;
  role_systeme: string | null;
  organisation_id: string | null;
  statut: string;
  nom_organisation: string | null;
  pays_organisation: string | null;
  titre: Titre | null;
  permissions: string[];
}

export interface LimitesOffre {
  offre: Offre;
  agents: string[] | null;
  jetons_par_mois: number | null;
  jetons_utilises: number;
  publications_par_semaine: number | null;
  plateformes_sociales: string[];
}

// ---------- Discussion ----------

export interface Conversation {
  id: string;
  titre: string;
  cree_le: string;
  modifie_le: string;
}

export interface PieceJointe {
  id: string;
  nom: string;
  type: string;
  taille: number;
  url?: string;
  famille?: string;
  cree_le?: string;
  duree_s?: number;
  agent?: string;
  texte_id?: string;
}

/** Fichier déposé dans la conversation, contrôlé et rangé (avec les fichiers d'une archive). */
export interface FichierDepose {
  piece: PieceJointe;
  contenus: PieceJointe[];
  refuses: { nom: string; motif: string }[];
  analyse: 'bi_en_attente' | null;
  indexation: string | null;
}

/** Page à ouvrir, écrite par la plateforme (jamais par le modèle). */
export interface NavigationAgent {
  page_id: string;
  titre: string;
  mode: 'direct' | 'bouton';
  ancre: string | null;
  contexte_id: string | null;
  pour: string | null;
}

/** Source web citée : l'appel de note [numero] renvoie à cette page. */
export interface SourceWeb {
  numero: number;
  titre: string;
  url: string;
}

/** Couverture réelle d'une veille : ce qui a été lu, et ce qui ne l'a pas été. */
export interface CouvertureVeille {
  requetes?: string[];
  sources?: number;
  pages_lues?: number;
  inaccessibles?: { domaine: string; raison: string }[];
  erreurs_moteur?: string[];
  indisponible?: string;
}

/** Délégation, consultation, difficulté ou action, sous la réponse. */
export interface ActiviteAgent {
  type: 'sous_tache' | 'consultation' | 'difficulte' | 'action';
  demandeur: string;
  executant: string | null;
  capacite: string | null;
  objectif: string;
  statut: 'acceptee' | 'refusee' | 'terminee' | 'echec' | 'signalee';
  motif: string | null;
  resultat: string | null;
  sources: string[];
  navigation?: NavigationAgent;
}

/** Sortie d'un sous-agent de l'étude de marché (SA1 à SA8). */
export interface SortieEtude {
  statut: 'termine' | 'termine_avec_lacunes' | 'bloque' | 'hors_perimetre' | string;
  resultat: Record<string, unknown> | null;
  lacunes?: { champ?: string; description: string; impact?: string }[];
  questions_client?: { question: string; raison?: string; bloquante?: boolean }[];
}

/** État complet d'une étude de marché, joint à la réponse de Tom. Que des données. */
export interface EtudeMarche {
  marche: string;
  monnaie: string;
  offre: string;
  niveau: 'pret' | 'a_diffuser_avec_reserves' | 'a_revoir' | null;
  arret: string | null;
  sorties: Record<string, SortieEtude>;
  questions_client?: { question: string; raison?: string; bloquante?: boolean }[];
  difficultes?: unknown[];
}

export interface MessageDiscussion {
  id: string;
  conversation_id: string;
  auteur: 'utilisateur' | 'agent' | 'systeme';
  agent: string | null;
  contenu: {
    texte?: string;
    /** Version courte (mode de dialogue synthétique). */
    texte_court?: string;
    /** Question à choix proposée par un agent ; la réponse part avec repond_a. */
    qcm?: { question: string; choix: string[]; autre: boolean };
    pieces?: PieceJointe[];
    photos?: PieceJointe[];
    fichiers?: PieceJointe[];
    sources?: string[];
    sources_web?: SourceWeb[];
    couverture?: CouvertureVeille;
    lecture?: PieceJointe;
    refus?: { code: string; message: string; navigation?: NavigationAgent };
    activite?: ActiviteAgent[];
    /** Étape de la création guidée de la charte : ses boutons s'affichent tant que le tour est courant. */
    carte?: { creation_id: string; tour: number };
    etude_marche?: EtudeMarche;
  };
  traitement: {
    etape?: string;
    agent?: string;
    demandeur?: string;
    tache_id?: string;
    routage?: string;
    limite_offre?: string;
    /** Étape en cours, rédigée par la plateforme : à afficher telle quelle. */
    /** `avis` : après 3 minutes d'attente, le travail continue et un e-mail suivra. */
    progression?: { message: string; pourcentage?: number; etat?: string; avis?: string };
  } | null;
  repond_a: string | null;
  cree_le: string;
}

export interface AgentCatalogue {
  code: string;
  libelle: string;
  disponible: boolean;
  modele: string | null;
  prenom: string | null;
  titre: string | null;
  couleur: string | null;
  inclus_offre: boolean;
}

export interface Preferences {
  lecture_auto: boolean;
  vitesse_voix: number;
  langue_voix: Langue;
  /** Longueur des réponses à l'écran ; la voix lit toujours la réponse complète. */
  mode_dialogue?: 'standard' | 'synthetique';
}

/** Photo jointe au prochain message (POST /conversations/{id}/photos). */
export interface PhotoJointe {
  id: string;
  url: string;
  basse_resolution: boolean;
}

/** GET /images/limites : créations et retouches d'images permises par personne et par jour. */
export interface LimitesImages {
  creations: { utilisees: number; limite: number };
  modifications: { utilisees: number; limite: number };
}

/** Création guidée de la charte et du logo. Les gestes permis (`actions`) viennent du serveur. */
export type ActionCharte =
  | 'repondre' | 'continuer' | 'choisir_logo' | 'garder_logo' | 'corriger_charte' | 'corriger_logo'
  | 'deposer_logo' | 'valider' | 'reessayer' | 'ignorer' | 'abandonner' | 'reprendre' | 'produire_pdf';

export interface ContenuCharte {
  nom_exact: string;
  couleurs: { role: string; nom: string; hexa: string; usage: string }[];
  typographies: Record<'titres' | 'texte', { famille: string; graisses: number[]; usage: string }>;
  ton: { adjectifs: string[]; a_faire: string[]; a_eviter: string[]; exemples: string[] };
  regles_usage: { couleurs: string[]; typographies: string[]; images: string[] };
  justification: string;
  logo: { zone_protection: string; taille_minimale: string; fonds_autorises: string[]; usages_interdits: string[] } | null;
}

export interface VersionCharte {
  numero: number;
  etape: 'v1' | 'finale';
  statut: 'brouillon' | 'en_revue' | 'validee';
  contenu: ContenuCharte;
  url: string | null;
}

export interface LogoCree {
  id: string;
  direction: 'A' | 'B' | 'C' | 'depose';
  statut: 'propose' | 'retenu' | 'archive';
  controle: 'en_attente_controle' | 'conforme' | 'faux' | 'non_requis';
  selectionnable: boolean;
  url: string;
}

export interface CreationCharte {
  id: string;
  conversation_id: string;
  etat: string;
  etape: string;
  tour: number;
  /** Un agent prépare l'étape suivante. */
  au_travail?: boolean;
  /** Service qui ne répond pas (« Le service qui crée les images »), relance prévue. */
  attente?: string | null;
  /** Raison d'un échec, à reprendre avec « Réessayer ». */
  erreur?: string | null;
  /** Questions de l'étape « collecte ». */
  questions?: string[] | null;
  logo_id: string | null;
  revisions_restantes: number;
  corrections_restantes: number;
  actions: ActionCharte[];
  versions: VersionCharte[];
  logos: LogoCree[];
}

export interface CharteLogo {
  possible: boolean;
  raison: string | null;
  peut_agir: boolean;
  creation: CreationCharte | null;
}

export interface SuiviTache {
  id: string;
  etat: string;
  progression: { pourcentage: number; message: string } | null;
}

/** Étapes de traitement pendant lesquelles une réponse est attendue. */
export const ETAPES_EN_COURS = ['recu', 'routage', 'agent', 'collaboration', 'mission', 'document', 'charte'];

// ---------- Questionnaire d'accueil (GET /v1/accueil) ----------
// Repris de l'ancienne interface, branche main : coeur/modeles.ts.

export interface RelanceAccueil {
  tentative: number;
  manque: string | null;
  reformulation?: string;
  exemple?: string | null;
  choix?: string[];
  autre?: boolean;
}

export interface QuestionAccueil {
  cle: string;
  intitule: string;
  aide: string | null;
  /** « À quoi ça sert » : pourquoi la question est posée. */
  utilite: string;
  type_reponse: 'texte' | 'choix' | 'nombre' | 'liste' | 'types' | 'local' | 'catalogue';
  choix: string[];
  bloquante: boolean;
  je_ne_sais_pas: boolean;
  tentatives: number;
  statut: 'ouverte' | 'jugement' | 'repondue' | 'incomplete' | 'inconnue';
  relance: RelanceAccueil | null;
  reponse: unknown;
  origine: 'statique' | 'dynamique';
}

export interface ElementConnu {
  cle: string;
  libelle: string;
  valeur: unknown;
  /** La valeur mise en phrase, à afficher. */
  texte: string;
  source: 'inscription' | 'questionnaire' | string;
  statut: string;
  date: string | null;
}

/** Résumé structuré de l'entreprise, rédigé par Léo (étape « synthese »). */
export interface StructureResume {
  synthese: string[];
  fiche: { element: string; valeur: string | null; statut: 'validee' | 'incomplete' | 'inconnue' }[];
  a_confirmer: string[];
}

export interface BilanExigence {
  minimum: number;
  retenues: number;
  en_attente: number;
  manquantes: number;
}

/** Lecture à voix haute d'une question (GET /accueil/lectures/{tache_id}). */
export interface LectureQuestion {
  etat: 'en_cours' | 'prete' | 'echec';
  url: string | null;
}

export interface ImageAccueil {
  id: string;
  exigence: 'produit' | 'local';
  resultat: 'en_attente_controle' | 'acceptee' | 'refusee' | 'douteuse' | 'confirmee';
  motif: string | null;
  ce_que_montre: string | null;
  url: string;
}

export interface ArticleCatalogue {
  nature: 'produit' | 'service';
  nom: string;
  categorie: string | null;
  description?: string | null;
  prix: string | null;
  unite: string | null;
  disponible: boolean;
}

export interface EtatAccueil {
  etat: 'certification' | 'lecture_existant' | 'questions_statiques' | 'questions_dynamiques' | 'images' | 'synthese' | 'valide' | 'suspendu';
  intervenant: { prenom: string; titre: string; couleur: string };
  avertissement: string;
  certification: { texte: string; version: string; certifiee: boolean };
  types_disponibles: { code: string; libelle: string; exemples: string }[];
  types: string[];
  type_principal: string | null;
  local: boolean | null;
  coherence: { message: string; type_suggere: string } | null;
  connu: ElementConnu[];
  question: QuestionAccueil | null;
  questions: QuestionAccueil[];
  maximum_questions: number;
  en_attente_modele: boolean;
  exigences_images: Record<string, BilanExigence>;
  images: ImageAccueil[];
  catalogue: ArticleCatalogue[];
  /** `modele` est technique : jamais affiché. */
  resume: { texte: string; structure?: StructureResume | null; modele?: string | null } | null;
  corrections: string[];
  raisons_blocage: string[];
  valide: boolean;
}

// ---------- Documents (UT-05) ----------

export type EtatDocument = 'brouillon' | 'en_revue' | 'valide' | 'refuse';

export interface DocumentVue {
  id: string;
  nature: 'document' | 'charte';
  titre: string;
  /** Code de l'agent auteur (libellé dans le catalogue /agents). */
  agent: string;
  conversation_id: string;
  etat: EtatDocument;
  version: number | null;
  format: 'pdf' | 'md' | 'ecran';
  en_preparation: boolean;
  /** Pourquoi la dernière version n'a pas été produite. */
  erreur: string | null;
  motif_refus: string | null;
  cree_le: string;
  modifie_le: string;
}

/** PDF du mois : limite null = sans limite ; 0 = documents en texte (.md). */
export interface QuotaDocuments {
  offre: string;
  limite: number | null;
  utilises: number;
  /** Offre à proposer quand le quota est épuisé. */
  offre_superieure: string | null;
}

export interface ListeDocuments {
  documents: DocumentVue[];
  quota: QuotaDocuments;
}

/** Bloc du contenu d'un document (format_document.py). */
export type BlocDocument =
  | { type: 'texte'; texte: string }
  | { type: 'tableau'; titre?: string | null; colonnes: string[]; lignes: string[][] }
  | { type: 'schema'; titre: string; forme: string; noeuds: { id: string; libelle: string }[];
      liens: { de: string; vers: string; libelle?: string | null }[] }
  | { type: 'graphique'; titre: string; forme: string; donnees: string };

export interface ContenuDocument {
  titre?: string;
  sous_titre?: string | null;
  sections?: { titre: string; blocs: BlocDocument[] }[];
}

export interface DocumentComplet extends DocumentVue {
  contenu: ContenuDocument;
  url: string | null;
  telechargeable: boolean;
  revisions_restantes: number;
}

// ---------- Publications (UT-06) ----------

export type Reseau = 'facebook' | 'tiktok';
export type EtatPublication = 'brouillon' | 'a_valider' | 'planifiee' | 'en_cours' | 'publiee' | 'echouee' | 'annulee';
export type Confidentialite = 'PUBLIC_TO_EVERYONE' | 'MUTUAL_FOLLOW_FRIENDS' | 'FOLLOWER_OF_CREATOR' | 'SELF_ONLY';

export interface ReglagesPublication {
  /** Vide tant que la personne n'a pas choisi (TikTok) ; PUBLIC_PAGE pour une Page Facebook. */
  confidentialite: string;
  commentaires_fermes: boolean;
  duo_ferme: boolean;
  collage_ferme: boolean;
  contenu_de_marque: boolean;
  promotion_propre: boolean;
  genere_par_ia: boolean;
  couverture_ms: number | null;
}

export interface ControleMarque {
  resultat: 'conforme' | 'alerte' | 'bloquant';
  motifs: string[];
  texte_image: string | null;
}

export interface Publication {
  id: string;
  reseau: Reseau;
  texte: string;
  media_id: string;
  media_type: 'photo' | 'video';
  media_lien: string;
  duree_s: number | null;
  reglages: ReglagesPublication;
  etat: EtatPublication;
  /** agent, utilisateur ou import_test. */
  origine: string;
  prevue_le: string;
  reprogrammee: boolean;
  consentement: boolean;
  valide_le: string | null;
  motif_refus: string | null;
  ids_publics: string[];
  publiee_le: string | null;
  erreur: string | null;
  urgente?: boolean;
  controle_marque?: ControleMarque | null;
}

export interface ValidationUrgente {
  id: string;
  publication: Publication;
  motif_urgence: string;
  /** Publication immédiate demandée : la validation publie tout de suite. */
  forcer: boolean;
  expire_le: string;
}

export interface Tentative {
  version: number;
  etape: string;
  reussie: boolean;
  code: string | null;
  message: string | null;
  log_id: string | null;
  details: Record<string, unknown>;
  le: string;
}

export interface MediaDepose {
  media_id: string;
  famille: 'photo' | 'video';
  type: string;
  taille: number;
  duree_s: number | null;
  lien: string;
}

/** Choix permis par le compte TikTok connecté. */
export interface CreateurTikTok {
  pseudo: string;
  nom_affiche: string;
  avatar: string | null;
  confidentialites: string[];
  commentaires_fermes: boolean;
  duo_ferme: boolean;
  collage_ferme: boolean;
  duree_video_max_s: number;
}

/** jours : 0 = lundi … 6 = dimanche (OpenAPI) ; heure HH:MM. */
export interface Creneau {
  jours: number[];
  heure: string;
}

export interface CreneauxReseau {
  reseau: Reseau;
  creneaux: Creneau[];
  origine: 'strategie' | 'defaut';
  prochain: string | null;
}

export interface PropositionCreneaux {
  id: string;
  reseau: Reseau;
  creneaux: Creneau[];
  statut: 'propose' | 'valide' | 'remplace' | 'refuse';
  source: 'agent' | 'utilisateur';
  /** Code de l'agent qui propose. */
  propose_par: string | null;
  valide_le: string | null;
  cree_le: string | null;
}

export interface EtatCreneaux {
  en_vigueur: CreneauxReseau[];
  propositions: PropositionCreneaux[];
}

export interface CompteReseau {
  reseau: Reseau;
  application_configuree: boolean;
  connecte: boolean;
  statut: 'connecte' | 'expire' | null;
  nom_affiche: string | null;
  connecte_le: string | null;
  page_id?: string | null;
  pages?: { id: string; nom: string; peut_publier: boolean }[];
}

/** GET /entreprise/fiche : fiche de l'entreprise, lue par l'écran Identité de marque. */
export interface ReseauSocial {
  nom: string;
  url: string;
}

export interface FicheEntreprise {
  nom: string;
  raison_sociale: string | null;
  forme_juridique: string | null;
  secteur: string;
  taille: string | null;
  matricule: string | null;
  description: string;
  fuseau_horaire: string;
  devise: string;
  adresse: string | null;
  complement_adresse: string | null;
  code_postal: string | null;
  ville: string | null;
  pays: string;
  telephone: string | null;
  email: string | null;
  site_web: string | null;
  page_facebook: string | null;
  linkedin: string | null;
  instagram: string | null;
  autres_reseaux: ReseauSocial[];
  vision: string | null;
  valeurs: string | null;
  objectifs: string | null;
  mots_interdits: string | null;
}

export type TitreCode = 'responsable_marketing' | 'analyste' | 'commercial' | 'lecteur';

/** GET /entreprise/collaborateurs */
export interface Collaborateur {
  id: string;
  nom: string;
  prenom: string;
  email: string;
  role_systeme: string | null;
  titre: TitreCode | null;
  /** invitation, en_attente_confirmation, actif ou desactive */
  statut: string;
  cree_le: string;
}

/** GET /entreprise/collaborateurs/titres */
export interface TitreCollaborateur {
  code: TitreCode;
  libelle: string;
  permissions: { code: string; libelle: string }[];
}

/** GET /equipe : un agent de l'équipe et sa disponibilité pour l'offre de l'entreprise. */
export interface MembreEquipe {
  agent: string;
  role: string;
  disponible: boolean;
  /** « hors offre free », « pas encore disponible »… : jamais affichée telle quelle. */
  raison: string | null;
  prenom: string | null;
  couleur: string | null;
}

export interface VueEquipe {
  agents: MembreEquipe[];
}

// ---------- Sauvegardes et restauration ----------

export type ModeRestauration = 'libre_service' | 'sur_demande' | 'non_prevue';

export interface PointRestauration {
  id: string;
  date: string;
  lignes: number;
  fichiers: number;
  octets: number;
}

/** `bilan` d'une restauration terminée : `lignes` et `fichiers` restaurés, entre autres. */
export interface SuiviRestauration {
  id: string;
  lot_id: string;
  lot_du: string;
  statut: 'demandee' | 'lancee' | 'terminee' | 'refusee' | 'echec' | string;
  demandee_le: string;
  motif: string | null;
  lancee_le: string | null;
  terminee_le: string | null;
  bilan: Record<string, unknown> | null;
  erreur: string | null;
}

/** GET /sauvegardes : réservé à `sauvegardes:restaurer`. */
export interface EtatSauvegardes {
  offre: string;
  mode: ModeRestauration;
  periode_heures: number;
  points: PointRestauration[];
  restaurations: SuiviRestauration[];
}

// ---------- Contact de la plateforme ----------

export interface MessageContact {
  objet: string;
  message: string;
  piece?: { nom: string; contenu_base64: string } | null;
}

export interface AccuseContact {
  id: string;
  message: string;
}

// ---------- Plans terrain (Premium) ----------

export type StatutPlan = 'propose' | 'actif' | 'termine' | 'abandonne';
export type StatutAction = 'a_faire' | 'en_cours' | 'faite' | 'bloquee' | 'abandonnee';

export interface RetourAction {
  le: string;
  auteur: 'utilisateur' | 'coordinateur';
  texte: string;
  statut: StatutAction | null;
  avancement: number | null;
}

export interface ActionTerrain {
  id: string;
  rang: number;
  titre: string;
  description: string | null;
  canal: string | null;
  responsable: string | null;
  echeance: string | null;
  statut: StatutAction;
  avancement: number;
  en_retard: boolean;
  relances: number;
  retours: RetourAction[];
}

export interface PlanTerrain {
  id: string;
  titre: string;
  objectif: string | null;
  statut: StatutPlan;
  cree_le: string;
  lance_le: string | null;
  actions: ActionTerrain[];
}

/** Retour sur une action (POST /terrain/actions/{id}/retour). */
export interface RetourEnvoye {
  statut?: Exclude<StatutAction, 'abandonnee'>;
  avancement?: number;
  texte: string;
}

// ---------- Base de connaissances ----------

export interface ElementBase {
  id: string;
  cle: string;
  libelle: string;
  domaine: string;
  valeur: unknown;
  texte: string;
  source: string;
  statut: string;
  date: string;
  preuve: Record<string, unknown> | null;
}

export interface ResumeBase {
  version: number;
  texte: string;
  structure: StructureResume | null;
  date: string;
  valide: boolean;
}

export interface BaseConnaissance {
  resume: ResumeBase | null;
  versions: ResumeBase[];
  elements: ElementBase[];
  performances: ElementBase[];
  propositions: ElementBase[];
  phrase_fiabilite: string;
}

/** Connaissance ajoutée (GET /connaissances). */
export interface ConnaissanceAjoutee {
  document_id: string;
  titre: string;
  source: string;
  statut: 'propose' | 'valide';
  modifie_le: string;
}

// ---------- Ventes (tableau de bord) ----------

/**
 * PROPOSITION : aucune route du serveur ne donne encore ces chiffres (module BI, M04, « en
 * attente » au cahier des charges). Forme à valider avec le backend avant de brancher la section.
 */
export interface ResumeVentes {
  /** Code ISO 4217 : TND, EUR… */
  devise: string;
  /** Mois en cours, ou en partie. */
  periode: { debut: string; fin: string };
  chiffre_affaires: number;
  /** Même période du mois précédent ; null si inconnue. */
  chiffre_affaires_precedent: number | null;
  /** Cinq au plus, du plus vendu au moins vendu. */
  meilleurs_produits: { nom: string; montant: number; quantite: number }[];
  /** Ventes par jour de la semaine, 0 = lundi … 6 = dimanche. */
  jours: { jour: number; montant: number }[];
  /** Ventes des jours qui précèdent et qui suivent chaque publication. */
  publications: { titre: string; reseau: string; date: string; ventes_avant: number; ventes_apres: number }[];
}
