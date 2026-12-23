import { Offre } from './api/modeles';

/**
 * Pages de la refonte livrées lot par lot : une entrée de menu, ou une page proposée par
 * l'équipe dans la conversation, n'apparaît que lorsque sa page existe.
 * Ajouter le chemin ici quand la page arrive.
 */
export const PAGES_LIVREES = new Set([
  'dashboard', 'conversation', 'questionnaire', 'veille', 'identite', 'collaborateurs', 'consommation',
  'restauration', 'contact', 'compte', 'preferences', 'documents', 'publications', 'reseaux', 'agents',
  'plans-terrain', 'connaissances',
]);

/** Ce qu'une page exige : une offre, un droit (`permissions`), ou le rôle d'administrateur. */
export interface PageAgent {
  chemin: string;
  offres?: Offre[];
  droit?: string;
  administrateur?: boolean;
}

/**
 * Pages que le superviseur peut proposer d'ouvrir (outil `ouvrir_page`) : `page_id` du serveur
 * → route de cette interface (document backend 1, section 4). `consommation` n'est jamais envoyé
 * par le serveur ; il reste traduit, sans effet.
 */
export const PAGES_AGENT: Record<string, PageAgent> = {
  accueil: { chemin: 'conversation' },
  discussion: { chemin: 'conversation' },
  profil: { chemin: 'compte' },
  parametres: { chemin: 'preferences' },
  identite_marque: { chemin: 'identite' },
  questionnaire: { chemin: 'questionnaire' },
  collaborateurs: { chemin: 'collaborateurs', administrateur: true },
  contact: { chemin: 'contact' },
  sauvegardes: { chemin: 'restauration', offres: ['standard', 'premium'], droit: 'sauvegardes:restaurer' },
  suivi_terrain: { chemin: 'plans-terrain', offres: ['premium'] },
  equipe: { chemin: 'agents' },
  connaissances: { chemin: 'connaissances' },
  documents: { chemin: 'documents', droit: 'agents:lire' },
  // comptes_ia : page retirée de l'interface (remplacée par Réseaux sociaux) ; proposée, elle est « absente ».
  reseaux_sociaux: { chemin: 'reseaux', droit: 'entreprise:modifier' },
  publications: { chemin: 'publications' },
  consommation: { chemin: 'consommation' },
};

/** La page existe-t-elle déjà dans cette interface ? (premier segment du chemin) */
export function pageLivree(chemin: string): boolean {
  return PAGES_LIVREES.has(chemin.split('/')[0]);
}
