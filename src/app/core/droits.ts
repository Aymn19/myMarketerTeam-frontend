import { Injectable, computed, inject } from '@angular/core';
import { Offre } from './api/modeles';
import { Session } from './api/session';

/** Codes de permission envoyés par GET /moi (`permissions`). */
export const PERMISSIONS = {
  lire: 'agents:lire',
  ecrire: 'agents:utiliser',
  validerPublications: 'publications:valider',
  validerDocuments: 'documents:valider',
  modifierConnaissances: 'connaissances:modifier',
  modifierEntreprise: 'entreprise:modifier',
  restaurer: 'sauvegardes:restaurer',
} as const;

export const LIBELLES_OFFRE: Record<Offre, string> = { free: 'Free', standard: 'Standard', premium: 'Premium' };

const LIBELLES_TITRE: Record<string, string> = {
  responsable_marketing: 'Responsable marketing',
  analyste: 'Analyste',
  commercial: 'Commercial',
  lecteur: 'Lecteur',
};

/**
 * Adresse de la page des offres (« Voir les offres », « Comparer les offres »).
 * Pas encore décidée : tant qu'elle est vide, les boutons qui y mènent sont masqués.
 */
export const ADRESSE_OFFRES = '';

/**
 * Règles communes de droit et d'offre, écrites une seule fois.
 * Les gestes se décident sur `permissions`, jamais sur le titre ; masquer un bouton ne
 * protège rien : chaque écran gère aussi le refus du serveur.
 */
@Injectable({ providedIn: 'root' })
export class Droits {
  private readonly session = inject(Session);

  readonly profil = this.session.profil;
  readonly offre = computed<Offre>(() => this.session.profil()?.offre_choisie ?? 'free');
  readonly libelleOffre = computed(() => LIBELLES_OFFRE[this.offre()]);
  readonly premium = computed(() => this.offre() === 'premium');
  readonly free = computed(() => this.offre() === 'free');

  private readonly permissions = computed(() => new Set(this.session.profil()?.permissions ?? []));

  readonly ecrire = computed(() => this.permissions().has(PERMISSIONS.ecrire));
  readonly validerPublications = computed(() => this.permissions().has(PERMISSIONS.validerPublications));
  readonly validerDocuments = computed(() => this.permissions().has(PERMISSIONS.validerDocuments));
  readonly modifierConnaissances = computed(() => this.permissions().has(PERMISSIONS.modifierConnaissances));
  readonly modifierEntreprise = computed(() => this.permissions().has(PERMISSIONS.modifierEntreprise));
  readonly restaurer = computed(() => this.permissions().has(PERMISSIONS.restaurer));

  /** Gérer les collaborateurs : réservé à l'administrateur de l'entreprise. */
  readonly administrateur = computed(() => this.session.profil()?.role_systeme === 'administrateur_entreprise');

  /** Administrateur : son rôle ; collaborateur : son titre. */
  readonly libelleRole = computed(() => {
    const p = this.session.profil();
    if (!p) return '';
    if (p.role_systeme === 'administrateur_entreprise') return 'Administrateur';
    if (p.titre) return LIBELLES_TITRE[p.titre] ?? p.titre;
    return 'Collaborateur';
  });

  peut(permission: string): boolean {
    return this.permissions().has(permission);
  }
}

export function libelleTitre(titre: string | null | undefined): string {
  return titre ? (LIBELLES_TITRE[titre] ?? titre) : '';
}
