import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

/** Format d'erreur unique de l'API : {"erreur": {"code", "message", "champs"?}}. */
export interface ErreurApi {
  code: string;
  message: string;
  champs?: { champ: string; message: string }[];
  /** Action critique à confirmer par code (erreur `code_requis`). */
  action?: string;
}

/** Le message du serveur est en français et peut être montré tel quel. */
export function lireErreur(e: unknown): ErreurApi {
  if (e instanceof HttpErrorResponse) {
    const corps = e.error?.erreur;
    if (corps?.code) return corps as ErreurApi;
    if (e.status === 0) return { code: 'reseau', message: 'Le serveur ne répond pas. Vérifiez votre connexion.' };
    // Le backend joint toujours son bloc `erreur`, même quand il plante : une 500 à 504 sans ce
    // bloc vient d'un intermédiaire (proxy de `ng serve`, Caddy) qui n'a pas pu le joindre.
    if (e.status >= 500 && e.status <= 504) {
      return { code: 'serveur_injoignable', message: 'Le serveur ne répond pas pour le moment. Réessayez dans un instant.' };
    }
    return { code: 'http_' + e.status, message: 'Une erreur est survenue (' + e.status + ').' };
  }
  return { code: 'inconnue', message: 'Une erreur inattendue est survenue.' };
}

/** En-têtes facultatifs d'un appel (code de confirmation d'une action critique). */
export type Entetes = Record<string, string>;

/** En-tête du code de confirmation, lu par le serveur sur les actions critiques. */
export function avecCode(code: string | undefined): Entetes {
  return code ? { 'X-Code-Confirmation': code } : {};
}

/** Appels à l'API, toujours à la même origine sous /v1. Le jeton est ajouté par l'intercepteur. */
@Injectable({ providedIn: 'root' })
export class Api {
  private readonly http = inject(HttpClient);

  get<T>(chemin: string): Promise<T> {
    return firstValueFrom(this.http.get<T>('/v1' + chemin));
  }
  post<T>(chemin: string, corps: unknown = {}, entetes: Entetes = {}): Promise<T> {
    return firstValueFrom(this.http.post<T>('/v1' + chemin, corps, { headers: entetes }));
  }
  put<T>(chemin: string, corps: unknown, entetes: Entetes = {}): Promise<T> {
    return firstValueFrom(this.http.put<T>('/v1' + chemin, corps, { headers: entetes }));
  }
  patch<T>(chemin: string, corps: unknown, entetes: Entetes = {}): Promise<T> {
    return firstValueFrom(this.http.patch<T>('/v1' + chemin, corps, { headers: entetes }));
  }
  supprimer<T>(chemin: string, entetes: Entetes = {}): Promise<T> {
    return firstValueFrom(this.http.delete<T>('/v1' + chemin, { headers: entetes }));
  }
  /** Fichier renvoyé tel quel par le serveur (logo, charte), lu avec le jeton de la session. */
  async fichier(chemin: string): Promise<Blob> {
    try {
      return await firstValueFrom(this.http.get('/v1' + chemin, { responseType: 'blob' }));
    } catch (e) {
      // En mode fichier, l'erreur du serveur arrive elle aussi en fichier : on relit son JSON
      // pour que `lireErreur` retrouve le code (charte_non_telechargeable, fichier_introuvable…).
      if (e instanceof HttpErrorResponse && e.error instanceof Blob) {
        let corps: unknown = null;
        try { corps = JSON.parse(await e.error.text()); } catch { /* pas du JSON */ }
        throw new HttpErrorResponse({ error: corps, status: e.status, statusText: e.statusText, url: e.url ?? undefined });
      }
      throw e;
    }
  }
  /** Dépôt d'un fichier brut en corps de requête PUT (média d'une publication, logo, charte). */
  deposerFichier<T>(chemin: string, fichier: Blob): Promise<T> {
    return firstValueFrom(this.http.put<T>('/v1' + chemin, fichier));
  }
  /** Envoi d'un fichier brut en corps de requête POST (message vocal, photo). */
  posterFichier<T>(chemin: string, fichier: Blob): Promise<T> {
    return firstValueFrom(this.http.post<T>('/v1' + chemin, fichier));
  }
}
