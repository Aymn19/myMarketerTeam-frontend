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

export interface MessageDiscussion {
  id: string;
  conversation_id: string;
  auteur: 'utilisateur' | 'agent' | 'systeme';
  agent: string | null;
  contenu: {
    texte?: string;
    /** Question à choix proposée par un agent ; la réponse part avec repond_a. */
    qcm?: { question: string; choix: string[]; autre: boolean };
    pieces?: PieceJointe[];
    photos?: PieceJointe[];
    fichiers?: PieceJointe[];
    sources?: string[];
    lecture?: PieceJointe;
    refus?: { code: string; message: string };
  };
  traitement: {
    etape?: string;
    agent?: string;
    tache_id?: string;
    limite_offre?: string;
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
}

export interface SuiviTache {
  id: string;
  etat: string;
  progression: { pourcentage: number; message: string } | null;
}

/** Étapes de traitement pendant lesquelles une réponse est attendue. */
export const ETAPES_EN_COURS = ['recu', 'routage', 'agent', 'collaboration', 'mission'];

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
  texte: string;
  source: string;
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
  en_attente_modele: boolean;
  exigences_images: Record<string, { minimum: number; retenues: number; en_attente: number; manquantes: number }>;
  images: ImageAccueil[];
  catalogue: ArticleCatalogue[];
  resume: { texte: string; modele: string | null } | null;
  corrections: string[];
  raisons_blocage: string[];
  valide: boolean;
}
