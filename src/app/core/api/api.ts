import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

/** Format d'erreur unique de l'API : {"erreur": {"code", "message", "champs"?}}. */
export interface ErreurApi {
  code: string;
  message: string;
  champs?: { champ: string; message: string }[];
}

/** Le message du serveur est en français et peut être montré tel quel. */
export function lireErreur(e: unknown): ErreurApi {
  if (e instanceof HttpErrorResponse) {
    const corps = e.error?.erreur;
    if (corps?.code) return corps as ErreurApi;
    if (e.status === 0) return { code: 'reseau', message: 'Le serveur ne répond pas. Vérifiez votre connexion.' };
    return { code: 'http_' + e.status, message: 'Une erreur est survenue (' + e.status + ').' };
  }
  return { code: 'inconnue', message: 'Une erreur inattendue est survenue.' };
}

/** Appels à l'API, toujours à la même origine sous /v1. Le jeton est ajouté par l'intercepteur. */
@Injectable({ providedIn: 'root' })
export class Api {
  private readonly http = inject(HttpClient);

  get<T>(chemin: string): Promise<T> {
    return firstValueFrom(this.http.get<T>('/v1' + chemin));
  }
  post<T>(chemin: string, corps: unknown = {}): Promise<T> {
    return firstValueFrom(this.http.post<T>('/v1' + chemin, corps));
  }
  put<T>(chemin: string, corps: unknown): Promise<T> {
    return firstValueFrom(this.http.put<T>('/v1' + chemin, corps));
  }
  patch<T>(chemin: string, corps: unknown): Promise<T> {
    return firstValueFrom(this.http.patch<T>('/v1' + chemin, corps));
  }
  supprimer<T>(chemin: string): Promise<T> {
    return firstValueFrom(this.http.delete<T>('/v1' + chemin));
  }
  /** Envoi d'un fichier brut en corps de requête POST (message vocal, photo). */
  posterFichier<T>(chemin: string, fichier: Blob): Promise<T> {
    return firstValueFrom(this.http.post<T>('/v1' + chemin, fichier));
  }
}
