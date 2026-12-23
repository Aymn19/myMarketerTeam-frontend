import { HttpClient, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { CanActivateChildFn, CanActivateFn, Router } from '@angular/router';
import { catchError, firstValueFrom, from, switchMap, throwError } from 'rxjs';
import { JetonAcces, Profil } from './modeles';

/**
 * Session de l'utilisateur. Le jeton d'accès (15 min) reste en mémoire, jamais dans le
 * stockage du navigateur ; le jeton de rafraîchissement est un cookie HttpOnly que le
 * JavaScript ne voit pas (chemin /v1/auth).
 */
@Injectable({ providedIn: 'root' })
export class Session {
  private readonly http = inject(HttpClient);
  readonly jeton = signal<string | null>(null);
  readonly profil = signal<Profil | null>(null);
  readonly connecte = computed(() => this.jeton() !== null);
  /** Questionnaire d'accueil validé : retenu pour ne plus le redemander à chaque page. */
  readonly accueilValide = signal(false);
  private enCours: Promise<boolean> | null = null;

  /** Permission de la personne connectée (administrateur : toutes ; collaborateur : celles de son titre). */
  peut(permission: string): boolean {
    return this.profil()?.permissions?.includes(permission) ?? false;
  }

  async ouvrir(jeton: JetonAcces): Promise<void> {
    this.jeton.set(jeton.jeton_acces);
    await this.chargerProfil();
  }

  async chargerProfil(): Promise<Profil | null> {
    try {
      const profil = await firstValueFrom(this.http.get<Profil>('/v1/moi'));
      this.profil.set(profil);
      return profil;
    } catch {
      return null;
    }
  }

  /** Nouveau jeton d'accès à partir du cookie ; un seul appel à la fois. */
  rafraichir(): Promise<boolean> {
    this.enCours ??= firstValueFrom(this.http.post<JetonAcces>('/v1/auth/rafraichissement', {}))
      .then(j => {
        this.jeton.set(j.jeton_acces);
        return true;
      })
      .catch(() => {
        this.jeton.set(null);
        this.profil.set(null);
        this.accueilValide.set(false);
        return false;
      })
      .finally(() => (this.enCours = null));
    return this.enCours;
  }

  /** Au démarrage : reprend la session si le cookie est encore valable. */
  async reprendre(): Promise<void> {
    if (await this.rafraichir()) await this.chargerProfil();
  }

  async fermer(): Promise<void> {
    try {
      await firstValueFrom(this.http.post('/v1/auth/deconnexion', {}));
    } catch {
      /* la session locale est fermée quoi qu'il arrive */
    } finally {
      this.jeton.set(null);
      this.profil.set(null);
      this.accueilValide.set(false);
    }
  }
}

/** Routes appelées sans jeton (connexion, inscription, liens reçus par e-mail). */
const SANS_JETON = [
  '/v1/auth/',
  '/v1/inscription/accord',
  '/v1/inscription/confirmation',
  '/v1/inscription/renvoi',
  '/v1/inscription/activation',
];

/**
 * Essais par un tunnel ngrok (offre gratuite) : sans cet en-tête, ngrok peut répondre à un
 * appel de l'API par sa page d'avertissement HTML au lieu de la réponse. Sans effet ailleurs.
 */
export const intercepteurTunnel: HttpInterceptorFn = (requete, suivant) =>
  suivant(requete.clone({ setHeaders: { 'ngrok-skip-browser-warning': '1' } }));

/** Ajoute le jeton ; sur 401, rafraîchit une fois puis rejoue la requête. */
export const intercepteurJeton: HttpInterceptorFn = (requete, suivant) => {
  const session = inject(Session);
  if (SANS_JETON.some(c => requete.url.startsWith(c))) return suivant(requete);
  const avecJeton = () => {
    const jeton = session.jeton();
    return jeton ? requete.clone({ setHeaders: { Authorization: `Bearer ${jeton}` } }) : requete;
  };
  return suivant(avecJeton()).pipe(
    catchError((e: unknown) => {
      if (!(e instanceof HttpErrorResponse) || e.status !== 401 || !session.jeton()) return throwError(() => e);
      return from(session.rafraichir()).pipe(switchMap(ok => (ok ? suivant(avecJeton()) : throwError(() => e))));
    }),
  );
};

/** Pages réservées aux personnes connectées. */
export const connexionRequise: CanActivateFn = () =>
  inject(Session).connecte() ? true : inject(Router).createUrlTree(['/connexion']);

/** Espace de travail : l'administrateur qui n'a pas encore créé son organisation va d'abord la remplir. */
export const organisationRequise: CanActivateFn = () => {
  const p = inject(Session).profil();
  return p && !p.organisation_id ? inject(Router).createUrlTree(['/organisation']) : true;
};

/**
 * Espace de travail : le questionnaire d'accueil (dans le cadre, avec le menu) est imposé tant
 * qu'il n'est pas validé. Exception : pendant des corrections, la conversation reste ouverte.
 * Le collaborateur y voit l'écran d'attente. En cas d'erreur, on laisse passer : la page
 * affichera le problème, et le serveur refuse de toute façon les missions (accueil_requis).
 */
export const accueilRequis: CanActivateChildFn = async (_route, etatRoute) => {
  const session = inject(Session);
  if (/^\/questionnaire(\/|\?|#|$)/.test(etatRoute.url)) return true;
  if (session.accueilValide()) return true;
  const http = inject(HttpClient);
  const router = inject(Router);
  try {
    const etat = await firstValueFrom(http.get<{ valide: boolean; corrections: string[] }>('/v1/accueil'));
    if (etat.valide) {
      session.accueilValide.set(true);
      return true;
    }
    const conversation = etatRoute.url === '/conversation' || etatRoute.url.startsWith('/conversation/')
      || etatRoute.url.startsWith('/conversation?');
    return etat.corrections.length && conversation ? true : router.createUrlTree(['/questionnaire']);
  } catch {
    return true;
  }
};

/** Étape 2 de l'inscription : seulement tant que l'organisation n'existe pas. */
export const organisationAbsente: CanActivateFn = () => {
  const p = inject(Session).profil();
  return p && !p.organisation_id ? true : inject(Router).createUrlTree(['/conversation']);
};

/** Pages de connexion : inutile d'y rester quand on est déjà connecté. */
export const deconnexionRequise: CanActivateFn = () =>
  inject(Session).connecte() ? inject(Router).createUrlTree(['/conversation']) : true;
