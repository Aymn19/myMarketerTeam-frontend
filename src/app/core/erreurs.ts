import { lireErreur } from './api/api';

/** Erreurs d'un formulaire : message général et messages par champ (`erreur.champs`). */
export interface Erreurs {
  message: string;
  champs: Record<string, string>;
}

export const SANS_ERREUR: Erreurs = { message: '', champs: {} };

/** Erreur du serveur rangée par champ ; le message général reste affiché au-dessus du bouton. */
export function erreursDe(e: unknown): Erreurs {
  const err = lireErreur(e);
  const champs: Record<string, string> = {};
  for (const c of err.champs ?? []) champs[c.champ] = c.message;
  return { message: err.message, champs };
}

/** Adresse web complète, comme l'exige le serveur (HttpUrl). */
export const URL_WEB = /^https?:\/\/\S+\.\S+$/;
/** Adresse e-mail, contrôle simple : le serveur vérifie le reste. */
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Téléphone, même motif que le serveur (MOTIF_TELEPHONE). */
export const TELEPHONE_SERVEUR = /^\+?[0-9][0-9 ().-]{5,24}$/;
