/**
 * Mots affichés pour les valeurs du serveur, et format des dates. Un seul fichier : les
 * valeurs techniques (`a_valider`, `echouee`…) ne s'affichent jamais telles quelles.
 * Source : « myMarketerTeam : pages et champs », tableau « Mots affichés pour les états ».
 */

/** Teinte du badge : neutre, succès, alerte, erreur. */
export type Teinte = '' | 'ok' | 'al' | 'er';

export interface MotEtat {
  mot: string;
  teinte: Teinte;
}

type Catalogue = Record<string, MotEtat>;

const m = (mot: string, teinte: Teinte = ''): MotEtat => ({ mot, teinte });

export const ETATS = {
  documents: {
    brouillon: m('Brouillon'),
    en_revue: m('À valider', 'al'),
    valide: m('Validé', 'ok'),
    refuse: m('Refusé', 'er'),
    en_preparation: m('En préparation'),
    erreur: m('En erreur', 'er'),
  },
  publications: {
    brouillon: m('Brouillon'),
    a_valider: m('À valider', 'al'),
    planifiee: m('Programmée', 'ok'),
    en_cours: m('En cours', 'al'),
    publiee: m('Publiée', 'ok'),
    echouee: m('Échec', 'er'),
    annulee: m('Annulée'),
  },
  controleMarque: {
    conforme: m('Conforme', 'ok'),
    alerte: m('Alerte', 'al'),
    bloquant: m('Bloquant', 'er'),
  },
  creneaux: {
    propose: m('Proposée', 'al'),
    valide: m('Acceptée', 'ok'),
    remplace: m('Remplacée'),
    refuse: m('Refusée', 'er'),
  },
  reseaux: {
    connecte: m('Connecté', 'ok'),
    expire: m('Connexion expirée', 'al'),
    non_connecte: m('Non connecté'),
    non_disponible: m('Non disponible'),
  },
  collaborateurs: {
    invitation: m('Invitation envoyée', 'al'),
    en_attente_confirmation: m('Invitation envoyée', 'al'),
    actif: m('Actif', 'ok'),
    desactive: m('Désactivé', 'er'),
  },
  versionsCharte: {
    brouillon: m('Brouillon'),
    en_revue: m('À valider', 'al'),
    validee: m('Validée', 'ok'),
  },
  controleLogo: {
    en_attente_controle: m('Contrôle en cours', 'al'),
    conforme: m('Conforme', 'ok'),
    faux: m('Nom mal écrit', 'er'),
    non_requis: m('Votre fichier'),
  },
  agents: {
    actif: m('Actif', 'ok'),
    hors_offre: m('Non inclus dans votre offre'),
    bientot: m('Bientôt disponible'),
  },
  restaurationMode: {
    libre_service: m('En libre-service', 'ok'),
    sur_demande: m('Sur demande'),
    non_prevue: m('Non incluse dans votre offre'),
  },
  restaurations: {
    demandee: m('En attente', 'al'),
    lancee: m('En cours', 'al'),
    terminee: m('Terminée', 'ok'),
    refusee: m('Refusée', 'er'),
    echec: m('Échec', 'er'),
  },
  plans: {
    propose: m('Proposé', 'al'),
    actif: m('Actif', 'ok'),
    termine: m('Terminé', 'ok'),
    abandonne: m('Abandonné'),
  },
  actionsPlan: {
    a_faire: m('À faire'),
    en_cours: m('En cours', 'al'),
    faite: m('Faite', 'ok'),
    bloquee: m('Bloquée', 'er'),
    abandonnee: m('Abandonnée'),
  },
  connaissances: {
    validee: m('Validée', 'ok'),
    incomplete: m('Incomplète', 'al'),
    inconnue: m('Inconnue'),
    proposee: m('Proposée', 'al'),
  },
  photosAccueil: {
    en_attente_controle: m('En attente'),
    acceptee: m('Acceptée', 'ok'),
    douteuse: m('À vérifier', 'al'),
    confirmee: m('Confirmée', 'ok'),
    refusee: m('Refusée', 'er'),
  },
} satisfies Record<string, Catalogue>;

export type DomaineEtat = keyof typeof ETATS;

/** Valeurs à ne jamais afficher (base de connaissances : `ecartee`, `remplacee`). */
export const ETATS_MASQUES: Partial<Record<DomaineEtat, string[]>> = {
  connaissances: ['ecartee', 'remplacee'],
};

/** Mot à afficher ; une valeur inconnue donne un mot neutre plutôt que la valeur brute. */
export function motEtat(domaine: DomaineEtat, valeur: string | null | undefined): MotEtat {
  const cat: Catalogue = ETATS[domaine];
  return (valeur && cat[valeur]) || m('Inconnu');
}

export const FORMATS_DOCUMENT: Record<string, string> = { pdf: 'PDF', md: 'Texte', ecran: 'À l’écran' };
export const NATURES_DOCUMENT: Record<string, string> = { document: 'Document', charte: 'Charte' };
export const RESEAUX: Record<string, string> = { facebook: 'Facebook', tiktok: 'TikTok' };
/** Qui a préparé la publication. */
export const ORIGINES_PUBLICATION: Record<string, string> = {
  agent: 'Équipe', utilisateur: 'Saisie manuelle', import_test: 'Plateforme',
};
/** Qui peut voir la publication (valeurs de TikTok, et Page Facebook publique). */
export const CONFIDENTIALITES: Record<string, string> = {
  PUBLIC_TO_EVERYONE: 'Tout le monde',
  MUTUAL_FOLLOW_FRIENDS: 'Amis',
  FOLLOWER_OF_CREATOR: 'Abonnés',
  SELF_ONLY: 'Moi uniquement',
  PUBLIC_PAGE: 'Publique (Page Facebook)',
};
/** 0 = lundi … 6 = dimanche, comme les créneaux du serveur. */
export const JOURS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

/** 0:32 ; 10 min */
export function duree(secondes: number | null | undefined): string {
  if (secondes == null) return '';
  const s = Math.round(secondes);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** « Jeudi et dimanche, 18:00 » ; « Chaque jour, 10:00 ». */
export function libelleCreneau(c: { jours: number[]; heure: string }): string {
  const jours = [...c.jours].sort((a, b) => a - b);
  let mots: string;
  if (jours.length === 7) mots = 'Chaque jour';
  else {
    const noms = jours.map(j => (JOURS[j] ?? '').toLowerCase());
    mots = noms.length > 1 ? noms.slice(0, -1).join(', ') + ' et ' + noms[noms.length - 1] : noms[0] ?? '';
    mots = mots.charAt(0).toUpperCase() + mots.slice(1);
  }
  return `${mots}, ${c.heure}`;
}

// ---------- Dates : toujours au format de l'utilisateur, jamais en ISO ----------

const LOCALE = 'fr-FR';

function lire(date: string | Date | null | undefined): Date | null {
  if (!date) return null;
  const d = date instanceof Date ? date : new Date(date);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** « 1 déc. » devient « 1er déc. », comme on l'écrit en français. */
function premier(d: Date, texte: string): string {
  return d.getDate() === 1 ? texte.replace(/^1(?=\s)/, '1er') : texte;
}

/** 22 déc. (année affichée si ce n'est pas l'année en cours) ; 1er déc. */
export function dateCourte(date: string | Date | null | undefined): string {
  const d = lire(date);
  if (!d) return '';
  const memeAnnee = d.getFullYear() === new Date().getFullYear();
  return premier(d, d.toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', ...(memeAnnee ? {} : { year: 'numeric' }) }));
}

/** samedi 26 décembre 2026 */
export function dateLongue(date: string | Date | null | undefined): string {
  const d = lire(date);
  return d ? d.toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : '';
}

/** 21 décembre 2026 */
export function dateJour(date: string | Date | null | undefined): string {
  const d = lire(date);
  return d ? d.toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' }) : '';
}

/** samedi 5 décembre, 10:00 (sans l'année) */
export function jourHeure(date: string | Date | null | undefined): string {
  const d = lire(date);
  return d ? `${d.toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' })}, ${heure(d)}` : '';
}

/** 16:14 */
export function heure(date: string | Date | null | undefined): string {
  const d = lire(date);
  return d ? d.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' }) : '';
}

/** 22 déc., 16:14 */
export function dateHeure(date: string | Date | null | undefined): string {
  const d = lire(date);
  return d ? `${dateCourte(d)}, ${heure(d)}` : '';
}

/** Première lettre ou chiffre d'un nom, en majuscule (« ? » s'il n'y en a pas) : sert d'avatar de secours. */
export function initiale(nom: string | null | undefined): string {
  const lettre = (nom ?? '').match(/[\p{L}\p{N}]/u);
  return lettre ? lettre[0].toUpperCase() : '?';
}
