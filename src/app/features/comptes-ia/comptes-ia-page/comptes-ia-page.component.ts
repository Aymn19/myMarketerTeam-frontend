import { Component, HostListener, OnDestroy, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api, lireErreur } from '../../../core/api/api';
import { CompteIA, ComptesIA, Geste, SessionConnexion } from '../../../core/api/modeles';
import { Droits } from '../../../core/droits';
import { CodeConfirmation } from '../../../core/services/code-confirmation.service';
import { ToastService } from '../../../core/services/toast.service';
import { BadgeEtatComponent } from '../../../shared/badge-etat/badge-etat.component';
import { EntetePageComponent } from '../../../shared/entete-page/entete-page.component';
import { EtatListeComponent } from '../../../shared/etat-liste/etat-liste.component';
import { IconeComponent } from '../../../shared/icone/icone.component';

/** Rafraîchissement de l'écran du site pendant la connexion. */
export const ECRAN_MS = 1000;
/** Regroupement des lettres tapées et des coups de molette avant envoi. */
const REGROUPEMENT_MS = 150;
/** Coordonnées et texte : limites du serveur. */
const COORD_MAX = 2000;
const TEXTE_MAX = 2000;
const TOUCHES = new Set(['Enter', 'Tab', 'Backspace', 'Escape']);

const NOMS_SITES: Record<string, string> = { chatgpt: 'ChatGPT', gemini: 'Gemini', essai: 'Site d’essai' };

export function nomSite(site: string): string {
  return NOMS_SITES[site] ?? site;
}

/** Point cliqué sur l'image, ramené à la taille de l'écran du site (bornes du serveur). */
export function pointSite(px: number, py: number, affichage: { l: number; h: number }, site: { l: number; h: number }): { x: number; y: number } {
  const borne = (v: number, max: number) => Math.max(0, Math.min(Math.round(v), max, COORD_MAX));
  return {
    x: borne((px / affichage.l) * site.l, site.l),
    y: borne((py / affichage.h) * site.h, site.h),
  };
}

interface Session extends SessionConnexion {
  site: string;
}

/**
 * Comptes IA (Paramètres) : la personne se connecte elle-même à ChatGPT ou Gemini, dans un
 * navigateur de la plateforme dont elle voit l'écran ici. Ni le mot de passe ni l'écran ne
 * sont gardés dans cette interface. Réservé à `entreprise:modifier`.
 * GET /comptes-ia, POST /comptes-ia/{site}/connexion, GET …/connexions/{id}/ecran,
 * POST …/connexions/{id}/actions, POST …/connexions/{id}/fin, DELETE /comptes-ia/{site} (code).
 */
@Component({
  selector: 'app-comptes-ia-page',
  imports: [FormsModule, RouterLink, BadgeEtatComponent, EntetePageComponent, EtatListeComponent, IconeComponent],
  templateUrl: './comptes-ia-page.component.html',
  styleUrl: './comptes-ia-page.component.scss',
})
export class ComptesIaPageComponent implements OnDestroy {
  private api = inject(Api);
  private codes = inject(CodeConfirmation);
  private toast = inject(ToastService);
  readonly droits = inject(Droits);

  etat = signal<'chargement' | 'erreur' | 'pret'>('chargement');
  erreur = signal('');
  donnees = signal<ComptesIA | null>(null);
  message = signal('');
  erreurEnvoi = signal('');
  envoi = signal(false);
  /** Site dont la connexion s'ouvre. */
  ouverture = signal<string | null>(null);

  session = signal<Session | null>(null);
  ecran = signal<string | null>(null);
  erreurEcran = signal('');
  saisie = '';

  oubli = signal<string | null>(null);

  readonly nomSite = nomSite;
  readonly sites = computed(() => {
    const d = this.donnees();
    if (!d) return [];
    return d.sites.map(site => ({ site, statut: d.comptes.find(c => c.site === site)?.statut ?? 'non_connecte' }));
  });

  private minuterie: ReturnType<typeof setTimeout> | null = null;
  private lettres = '';
  private envoiLettres: ReturnType<typeof setTimeout> | null = null;
  private molette = 0;
  private envoiMolette: ReturnType<typeof setTimeout> | null = null;
  /** Gestes envoyés dans l'ordre, un à la fois. */
  private file: Promise<unknown> = Promise.resolve();

  constructor() {
    if (this.droits.modifierEntreprise()) void this.charger();
  }

  ngOnDestroy() {
    this.arreter();
  }

  async charger() {
    this.etat.set('chargement');
    try {
      this.donnees.set(await this.api.get<ComptesIA>('/comptes-ia'));
      this.etat.set('pret');
    } catch (e) {
      this.erreur.set(lireErreur(e).message);
      this.etat.set('erreur');
    }
  }

  // ---------- Connexion ----------

  async connecter(site: string) {
    if (this.ouverture()) return;
    this.ouverture.set(site);
    this.message.set('');
    this.erreurEnvoi.set('');
    try {
      const s = await this.api.post<SessionConnexion>(`/comptes-ia/${site}/connexion`);
      this.erreurEcran.set('');
      this.saisie = '';
      this.session.set({ ...s, site });
      void this.rafraichir();
    } catch (e) {
      this.erreurEnvoi.set(lireErreur(e).message);
    } finally {
      this.ouverture.set(null);
    }
  }

  async terminer() {
    const s = this.session();
    if (!s || this.envoi()) return;
    this.envoi.set(true);
    this.erreurEcran.set('');
    await this.viderTampons();
    try {
      const c = await this.api.post<CompteIA>(`/comptes-ia/connexions/${s.session_id}/fin`);
      this.arreter();
      this.donnees.update(d => d && { ...d, comptes: [...d.comptes.filter(x => x.site !== c.site), c] });
      this.message.set(`Le compte ${nomSite(c.site)} est connecté. Votre équipe peut l’utiliser.`);
      this.toast.show('Le compte est connecté.');
    } catch (e) {
      // Le serveur ferme la session même quand la connexion n'a pas abouti : on revient à la liste.
      this.arreter();
      this.erreurEnvoi.set(lireErreur(e).message);
    } finally {
      this.envoi.set(false);
    }
  }

  /** Pas de route d'abandon : la session se ferme d'elle-même (15 minutes) ou à la prochaine connexion. */
  annuler() {
    this.arreter();
  }

  // ---------- Écran et gestes ----------

  private async rafraichir() {
    const s = this.session();
    if (!s) return;
    try {
      const image = await this.api.fichier(`/comptes-ia/connexions/${s.session_id}/ecran`);
      if (this.session()?.session_id !== s.session_id) return;
      const precedent = this.ecran();
      this.ecran.set(URL.createObjectURL(image));
      if (precedent) URL.revokeObjectURL(precedent);
    } catch (e) {
      if (this.session()?.session_id !== s.session_id) return;
      const err = lireErreur(e);
      if (err.code === 'session_introuvable') {
        this.arreter();
        this.erreurEnvoi.set('La connexion a expiré. Recommencez : vous aurez 15 minutes pour vous connecter.');
        return;
      }
      this.erreurEcran.set(err.message);
    }
    this.minuterie = setTimeout(() => void this.rafraichir(), ECRAN_MS);
  }

  cliquer(ev: MouseEvent) {
    const s = this.session();
    const img = ev.currentTarget as HTMLElement;
    if (!s || !img.clientWidth || !img.clientHeight) return;
    const p = pointSite(ev.offsetX, ev.offsetY, { l: img.clientWidth, h: img.clientHeight }, { l: s.largeur, h: s.hauteur });
    void this.geste({ type: 'clic', ...p });
  }

  /** Cadre de l'écran : les touches vont au site (lettres regroupées, touches spéciales). */
  clavier(ev: KeyboardEvent) {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (TOUCHES.has(ev.key)) {
      ev.preventDefault();
      ev.stopPropagation();
      void this.viderLettres().then(() => this.geste({ type: 'touche', touche: ev.key as Geste['touche'] }));
    } else if (ev.key.length === 1) {
      ev.preventDefault();
      this.lettres += ev.key;
      if (this.envoiLettres) clearTimeout(this.envoiLettres);
      this.envoiLettres = setTimeout(() => void this.viderLettres(), REGROUPEMENT_MS);
    }
  }

  coller(ev: ClipboardEvent) {
    const texte = ev.clipboardData?.getData('text') ?? '';
    if (!texte) return;
    ev.preventDefault();
    this.lettres += texte;
    void this.viderLettres();
  }

  defiler(ev: WheelEvent) {
    ev.preventDefault();
    this.molette += ev.deltaY;
    if (this.envoiMolette) return;
    this.envoiMolette = setTimeout(() => {
      this.envoiMolette = null;
      const delta = Math.round(this.molette);
      this.molette = 0;
      if (delta) void this.geste({ type: 'defiler', delta });
    }, REGROUPEMENT_MS);
  }

  /** Mobile : le champ « Texte à saisir dans le site » ouvre le clavier du téléphone. */
  async saisir() {
    const texte = this.saisie;
    if (!texte) return;
    this.saisie = '';
    await this.geste({ type: 'texte', texte: texte.slice(0, TEXTE_MAX) });
  }

  private viderLettres(): Promise<unknown> {
    if (this.envoiLettres) { clearTimeout(this.envoiLettres); this.envoiLettres = null; }
    const texte = this.lettres;
    this.lettres = '';
    if (!texte) return this.file;
    return this.geste({ type: 'texte', texte: texte.slice(0, TEXTE_MAX) });
  }

  private async viderTampons() {
    await this.viderLettres();
    await this.file;
  }

  private geste(g: Geste): Promise<unknown> {
    const s = this.session();
    if (!s) return this.file;
    this.file = this.file.then(async () => {
      if (this.session()?.session_id !== s.session_id) return;
      try {
        await this.api.post(`/comptes-ia/connexions/${s.session_id}/actions`, g);
        this.erreurEcran.set('');
      } catch (e) {
        this.erreurEcran.set(lireErreur(e).message);
      }
    });
    return this.file;
  }

  private arreter() {
    if (this.minuterie) { clearTimeout(this.minuterie); this.minuterie = null; }
    if (this.envoiLettres) { clearTimeout(this.envoiLettres); this.envoiLettres = null; }
    if (this.envoiMolette) { clearTimeout(this.envoiMolette); this.envoiMolette = null; }
    this.lettres = '';
    this.molette = 0;
    this.saisie = '';
    const url = this.ecran();
    if (url) URL.revokeObjectURL(url);
    this.ecran.set(null);
    this.session.set(null);
  }

  // ---------- Oublier un compte ----------

  demanderOubli(site: string) {
    this.message.set('');
    this.erreurEnvoi.set('');
    this.oubli.set(site);
  }

  async oublier() {
    const site = this.oubli();
    if (!site || this.envoi()) return;
    this.envoi.set(true);
    this.erreurEnvoi.set('');
    try {
      const fait = await this.codes.executer(h => this.api.supprimer(`/comptes-ia/${site}`, h).then(() => true));
      if (!fait) return;
      this.oubli.set(null);
      this.donnees.update(d => d && { ...d, comptes: d.comptes.filter(c => c.site !== site) });
      this.message.set(`Le compte ${nomSite(site)} est oublié.`);
      this.toast.show('Le compte est oublié.');
    } catch (e) {
      this.erreurEnvoi.set(lireErreur(e).message);
    } finally {
      this.envoi.set(false);
    }
  }

  @HostListener('document:keydown.escape')
  fermer() {
    if (this.envoi() || this.codes.demande()) return;
    this.oubli.set(null);
  }
}
