import { Injectable, computed, inject } from '@angular/core';
import { Api } from '../api/api';
import { JetonAcces, Titre } from '../api/modeles';
import { Session } from '../api/session';

const TITRES: Record<Titre, string> = {
  responsable_marketing: 'Responsable marketing',
  analyste: 'Analyste',
  commercial: 'Commercial',
  lecteur: 'Lecteur',
};

/** Personne connectée, lue dans la session (GET /v1/moi). */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private api = inject(Api);
  private session = inject(Session);

  profil = this.session.profil;
  isLoggedIn = this.session.connecte;

  displayName = computed(() => {
    const p = this.profil();
    return p ? `${p.prenom} ${p.nom}`.trim() : '';
  });
  firstName = computed(() => this.profil()?.prenom ?? '');
  organisation = computed(() => this.profil()?.nom_organisation ?? '');

  /** Administrateur de l'entreprise, ou titre du collaborateur. */
  roleLabel = computed(() => {
    const p = this.profil();
    if (!p) return '';
    if (p.role_systeme === 'administrateur_entreprise') return 'Administrateur';
    if (p.titre) return TITRES[p.titre] ?? p.titre;
    return 'Collaborateur';
  });

  can(permission: string) {
    return this.session.peut(permission);
  }

  /** Lève l'erreur de l'API en cas d'échec (à lire avec lireErreur). */
  async login(email: string, motDePasse: string) {
    const jeton = await this.api.post<JetonAcces>('/auth/connexion', { email: email.trim(), mot_de_passe: motDePasse });
    await this.session.ouvrir(jeton);
    return this.profil();
  }

  logout() {
    return this.session.fermer();
  }
}
