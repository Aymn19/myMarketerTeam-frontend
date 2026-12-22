import { Injectable, inject, signal } from '@angular/core';
import { Api, Entetes, avecCode, lireErreur } from '../api/api';

/** État de la fenêtre « code de confirmation ». */
export interface DemandeCode {
  action: string;
  /** Adresse masquée renvoyée par le serveur (i…a@gmail.com). */
  destinataire: string;
  /** Instant d'expiration du code, en millisecondes. */
  expireLe: number;
  /** Message du serveur sous le champ (code refusé, code expiré, envoi trop rapproché). */
  erreur: string | null;
  /** Code expiré ou épuisé : seul le renvoi est possible. */
  perime: boolean;
  enCours: boolean;
}

/**
 * Actions critiques (décision 83) : la route répond 403 `code_requis` avec le nom de
 * l'action. On demande alors un code (POST /moi/codes), la fenêtre s'ouvre, puis l'appel
 * est rejoué avec l'en-tête X-Code-Confirmation. Un appel qui n'exige pas de code (par
 * exemple une fiche modifiée sans toucher au nom) passe directement.
 */
@Injectable({ providedIn: 'root' })
export class CodeConfirmation {
  private readonly api = inject(Api);
  readonly demande = signal<DemandeCode | null>(null);
  private reponse: ((code: string | null) => void) | null = null;

  /** Résultat de l'appel, ou `null` si la personne a annulé. Les autres erreurs remontent. */
  async executer<T>(appel: (entetes: Entetes) => Promise<T>): Promise<T | null> {
    try {
      return await appel({});
    } catch (e) {
      const err = lireErreur(e);
      if (err.code !== 'code_requis' || !err.action) throw e;
      return this.confirmer(err.action, appel);
    }
  }

  /** Bouton « Confirmer » de la fenêtre. */
  valider(code: string): void {
    this.reponse?.(code.trim());
  }

  /** Bouton « Annuler », touche Échap. */
  annuler(): void {
    this.reponse?.(null);
  }

  /** Bouton « Renvoyer le code ». */
  async renvoyer(): Promise<void> {
    const d = this.demande();
    if (d) await this.envoyer(d.action);
  }

  private async confirmer<T>(action: string, appel: (entetes: Entetes) => Promise<T>): Promise<T | null> {
    await this.envoyer(action);
    try {
      for (;;) {
        const code = await new Promise<string | null>(r => (this.reponse = r));
        if (code === null) return null;
        this.maj({ enCours: true, erreur: null });
        try {
          return await appel(avecCode(code));
        } catch (e) {
          const err = lireErreur(e);
          if (err.code === 'code_invalide') this.maj({ enCours: false, erreur: err.message });
          else if (err.code === 'code_requis') this.maj({ enCours: false, erreur: err.message, perime: true });
          else throw e;
        }
      }
    } finally {
      this.reponse = null;
      this.demande.set(null);
    }
  }

  private async envoyer(action: string): Promise<void> {
    const avant = this.demande();
    this.demande.set({
      action,
      destinataire: avant?.destinataire ?? '',
      expireLe: avant?.expireLe ?? 0,
      erreur: null,
      perime: avant?.perime ?? false,
      enCours: true,
    });
    try {
      const r = await this.api.post<{ destinataire: string; expire_dans?: number }>('/moi/codes', { action });
      this.demande.set({
        action,
        destinataire: r.destinataire,
        expireLe: Date.now() + (r.expire_dans ?? 120) * 1000,
        erreur: null,
        perime: false,
        enCours: false,
      });
    } catch (e) {
      this.maj({ enCours: false, erreur: lireErreur(e).message });
    }
  }

  private maj(champs: Partial<DemandeCode>): void {
    const d = this.demande();
    if (d) this.demande.set({ ...d, ...champs });
  }
}
