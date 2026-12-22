import { Component, HostListener, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Api, lireErreur } from '../../../core/api/api';
import { CompteReseau, CreateurTikTok, Reseau } from '../../../core/api/modeles';
import { ADRESSE_OFFRES, Droits } from '../../../core/droits';
import { dateJour, initiale, RESEAUX } from '../../../core/libelles';
import { OffreService } from '../../../core/services/offre.service';
import { BadgeEtatComponent } from '../../../shared/badge-etat/badge-etat.component';
import { EtatListeComponent } from '../../../shared/etat-liste/etat-liste.component';
import { IconeComponent } from '../../../shared/icone/icone.component';

/** Retour du site du réseau (/reseaux?facebook=…) : motifs d'échec écrits par le serveur. */
const ECHECS: Record<string, (nom: string) => string> = {
  refuse: nom => `La connexion a été annulée sur ${nom} : rien n'a été enregistré.`,
  erreur: nom => `${nom} a refusé la connexion. Recommencez ; si l'erreur revient, contactez-nous.`,
  lien_expire: () => 'La demande de connexion a expiré : recommencez.',
  aucune_page: () => 'Aucune Page n’a été autorisée : recommencez et cochez au moins une Page Facebook.',
};

export type EtatCarte = 'hors_offre' | 'non_disponible' | 'connecte' | 'expire' | 'non_connecte';

/**
 * Réseaux connectés : état de la Page Facebook et du compte TikTok, choix de la Page,
 * connexion (sur le site du réseau, retour ici) et déconnexion. Gestion réservée à
 * `entreprise:modifier` ; les autres voient l'état.
 */
@Component({
  selector: 'app-reseaux',
  imports: [BadgeEtatComponent, EtatListeComponent, IconeComponent],
  templateUrl: './reseaux.component.html',
  styleUrl: './reseaux.component.scss',
})
export class ReseauxComponent {
  private api = inject(Api);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private offre = inject(OffreService);
  readonly droits = inject(Droits);
  readonly adresseOffres = ADRESSE_OFFRES;
  readonly reseaux: Reseau[] = ['facebook', 'tiktok'];
  readonly date = dateJour;
  readonly initiale = initiale;

  chargement = signal(true);
  erreur = signal('');
  comptes = signal<Partial<Record<Reseau, CompteReseau>>>({});
  createur = signal<CreateurTikTok | null>(null);
  message = signal('');
  echec = signal('');
  envoi = signal(false);
  deconnexion = signal<Reseau | null>(null);

  constructor() {
    this.lireRetour();
    this.offre.charger();
    this.charger();
  }

  /** Message du retour, puis l'adresse est nettoyée (un rechargement ne le remontre pas). */
  private lireRetour() {
    const q = this.route.snapshot.queryParamMap;
    let vu = false;
    for (const r of this.reseaux) {
      const retour = q.get(r);
      if (!retour) continue;
      vu = true;
      if (retour === 'connecte') this.message.set(r === 'facebook' ? 'La Page Facebook est connectée.' : 'Le compte TikTok est connecté.');
      else this.echec.set('Le compte n’a pas été connecté. ' + (ECHECS[retour] ?? ECHECS['erreur'])(RESEAUX[r]));
    }
    if (vu) this.router.navigate([], { relativeTo: this.route, queryParams: {}, replaceUrl: true });
  }

  async charger() {
    this.chargement.set(true);
    this.erreur.set('');
    try {
      const [facebook, tiktok] = await Promise.all([
        this.api.get<CompteReseau>('/connecteurs/facebook'),
        this.api.get<CompteReseau>('/connecteurs/tiktok'),
      ]);
      this.comptes.set({ facebook, tiktok });
      if (tiktok.connecte) {
        this.api.get<CreateurTikTok>('/connecteurs/tiktok/createur').then(c => this.createur.set(c)).catch(() => undefined);
      }
    } catch (e) {
      this.erreur.set(lireErreur(e).message);
    } finally {
      this.chargement.set(false);
    }
  }

  nom(r: string) {
    return RESEAUX[r] ?? r;
  }

  etat(r: Reseau): EtatCarte {
    const c = this.comptes()[r];
    if (!this.offre.reseauInclus(r)) return 'hors_offre';
    if (!c?.application_configuree) return 'non_disponible';
    if (c.connecte) return 'connecte';
    if (c.statut === 'expire') return 'expire';
    return 'non_connecte';
  }

  pageSansDroit() {
    const f = this.comptes().facebook;
    return !!f?.connecte && !!f.pages?.some(p => p.id === f.page_id && !p.peut_publier);
  }

  async connecter(r: Reseau) {
    this.envoi.set(true);
    this.echec.set('');
    try {
      const { url } = await this.api.post<{ url: string }>(`/connecteurs/${r}/connexion`);
      window.location.assign(url);  // page d'accord du réseau, qui renvoie sur /reseaux
    } catch (e) {
      this.echec.set('Le compte n’a pas été connecté. ' + lireErreur(e).message);
      this.envoi.set(false);
    }
  }

  async choisirPage(id: string) {
    this.envoi.set(true);
    this.echec.set('');
    this.message.set('');
    try {
      const f = await this.api.put<CompteReseau>('/connecteurs/facebook/page', { page_id: id });
      this.comptes.update(c => ({ ...c, facebook: f }));
      this.message.set('Page choisie : les publications Facebook partiront sur celle-ci.');
    } catch (e) {
      this.echec.set(lireErreur(e).message);
    } finally {
      this.envoi.set(false);
    }
  }

  @HostListener('document:keydown.escape') fermer() {
    if (!this.envoi()) this.deconnexion.set(null);
  }

  async deconnecter() {
    const r = this.deconnexion();
    if (!r) return;
    this.envoi.set(true);
    this.echec.set('');
    this.message.set('');
    try {
      await this.api.supprimer(`/connecteurs/${r}`);
      this.deconnexion.set(null);
      this.message.set(r === 'facebook' ? 'Facebook est déconnecté.' : 'TikTok est déconnecté.');
      if (r === 'tiktok') this.createur.set(null);
      await this.charger();
    } catch (e) {
      this.echec.set(lireErreur(e).message);
      this.deconnexion.set(null);
    } finally {
      this.envoi.set(false);
    }
  }
}
