import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Api, lireErreur } from '../../../core/api/api';
import { CharteLogo, FicheEntreprise } from '../../../core/api/modeles';
import { Session } from '../../../core/api/session';
import { Droits } from '../../../core/droits';
import { EMAIL, Erreurs, SANS_ERREUR, TELEPHONE_SERVEUR, URL_WEB, erreursDe } from '../../../core/erreurs';
import { CodeConfirmation } from '../../../core/services/code-confirmation.service';
import { ConversationService } from '../../../core/services/conversation.service';
import { ToastService } from '../../../core/services/toast.service';
import { EntetePageComponent } from '../../../shared/entete-page/entete-page.component';
import { EtatListeComponent } from '../../../shared/etat-liste/etat-liste.component';
import { IconeComponent } from '../../../shared/icone/icone.component';
import { DEVISES, FUSEAUX, PAYS_ORGANISATION, SECTEURS, TAILLES } from '../../organisation/organisation-page.component';

/** Formes juridiques proposées ; le serveur accepte un texte libre. */
export const FORMES_JURIDIQUES = ['Entreprise individuelle', 'SARL', 'SARLU', 'SA', 'SAS', 'SASU', 'Association', 'Autre'];

interface Formulaire {
  nom: string; raison_sociale: string; matricule: string; forme_juridique: string; secteur: string; taille: string;
  description: string;
  adresse: string; complement_adresse: string; code_postal: string; ville: string; pays: string;
  fuseau_horaire: string; devise: string;
  telephone: string; email: string; site_web: string; page_facebook: string; linkedin: string; instagram: string;
  autres: { nom: string; url: string }[];
  vision: string; valeurs: string; objectifs: string; mots_interdits: string;
}

/** Fichier de l'entreprise : lien local vers le fichier lu, ou la raison de son absence. */
type EtatFichier =
  | { etat: 'chargement' } | { etat: 'absent' } | { etat: 'erreur'; message: string }
  | { etat: 'present'; lien: string; type: string }
  /** Charte créée sur la plateforme, en Free : elle se lit à l'écran, pas en fichier. */
  | { etat: 'ecran' };

const vide = (v: string) => (v.trim() ? v.trim() : null);
const texte = (v: string | null | undefined) => v ?? '';

/** Choix d'une liste, complétés par la valeur enregistrée si elle n'y figure pas. */
function avec<T extends { code: string }>(liste: T[], valeur: string, faire: (code: string) => T): T[] {
  return !valeur || liste.some(x => x.code === valeur) ? liste : [...liste, faire(valeur)];
}

/**
 * Identité de marque (GET /entreprise/fiche) : entreprise, adresse, contact et repères de la
 * marque, avec le logo et la charte. Seul `entreprise:modifier` modifie ; nom, raison sociale et
 * matricule demandent le code reçu par e-mail. Chaque section n'est envoyée que si elle a changé.
 */
@Component({
  selector: 'app-identite-page',
  imports: [FormsModule, RouterLink, EntetePageComponent, EtatListeComponent, IconeComponent],
  templateUrl: './identite-page.component.html',
  styleUrl: './identite-page.component.scss',
})
export class IdentitePageComponent implements OnDestroy {
  private api = inject(Api);
  private session = inject(Session);
  private codes = inject(CodeConfirmation);
  private toast = inject(ToastService);
  private router = inject(Router);
  private conv = inject(ConversationService);
  readonly droits = inject(Droits);

  readonly modifiable = this.droits.modifierEntreprise;
  readonly secteurs = SECTEURS;
  readonly tailles = TAILLES;
  readonly formes = FORMES_JURIDIQUES;

  etat = signal<'chargement' | 'erreur' | 'pret'>('chargement');
  erreurChargement = signal('');
  f: Formulaire = this.formulaire(null);
  /** Valeurs enregistrées de chaque section, pour n'envoyer que ce qui a changé. */
  private enregistre = { organisation: '', coordonnees: '', identite: '' };

  envoi = signal(false);
  erreurs = signal<Erreurs>(SANS_ERREUR);
  message = signal('');

  logo = signal<EtatFichier>({ etat: 'chargement' });
  charte = signal<EtatFichier>({ etat: 'chargement' });
  depot = signal<'logo' | 'charte' | null>(null);
  erreurDepot = signal('');
  creation = signal<CharteLogo | null>(null);
  lancement = signal(false);

  /** Prénom du superviseur (« Léo »), sinon « votre équipe ». */
  readonly superviseur = computed(() => this.conv.agent('superviseur')?.prenom || 'votre équipe');

  /** Ce que la carte « Créer avec l'équipe » propose. */
  readonly offreCreation = computed<'lancer' | 'continuer' | 'voir' | null>(() => {
    const c = this.creation();
    if (!c) return null;
    if (c.creation && c.creation.etape !== 'validee' && c.creation.etat !== 'abandonnee') return 'continuer';
    if (c.creation?.etape === 'validee') return 'voir';
    return c.possible && c.peut_agir && this.modifiable() ? 'lancer' : null;
  });

  private liens: string[] = [];

  constructor() {
    void this.charger();
  }

  ngOnDestroy() {
    this.liens.forEach(l => URL.revokeObjectURL(l));
  }

  /** Listes de choix : la valeur enregistrée reste choisie même si elle n'est pas proposée. */
  pays() {
    return avec(PAYS_ORGANISATION, this.f.pays, code => ({ code, nom: this.nomPays(code), fuseau: '', devise: '' }));
  }
  fuseaux() {
    return avec(FUSEAUX, this.f.fuseau_horaire, code => ({ code, nom: code }));
  }
  devises() {
    return avec(DEVISES.map(code => ({ code })), this.f.devise, code => ({ code })).map(d => ({ code: d.code, nom: this.nomDevise(d.code) }));
  }
  secteursProposes() {
    return this.f.secteur && !SECTEURS.includes(this.f.secteur) ? [...SECTEURS, this.f.secteur] : SECTEURS;
  }
  taillesProposees() {
    return this.f.taille && !TAILLES.includes(this.f.taille) ? [...TAILLES, this.f.taille] : TAILLES;
  }

  private nomPays(code: string) {
    try { return new Intl.DisplayNames(['fr'], { type: 'region' }).of(code) ?? code; } catch { return code; }
  }
  nomDevise(code: string) {
    try {
      const nom = new Intl.DisplayNames(['fr'], { type: 'currency' }).of(code);
      return nom && nom !== code ? `${nom.charAt(0).toUpperCase()}${nom.slice(1)} (${code})` : code;
    } catch { return code; }
  }

  /** Un autre pays propose son fuseau et sa devise, comme à l'inscription. */
  changerPays(code: string) {
    this.f.pays = code;
    const p = PAYS_ORGANISATION.find(x => x.code === code);
    if (p) { this.f.fuseau_horaire = p.fuseau; this.f.devise = p.devise; }
  }

  ajouterReseau() {
    if (this.f.autres.length < 10) this.f.autres = [...this.f.autres, { nom: '', url: '' }];
  }
  retirerReseau(i: number) {
    this.f.autres = this.f.autres.filter((_, k) => k !== i);
  }

  async charger() {
    this.etat.set('chargement');
    try {
      this.remplir(await this.api.get<FicheEntreprise>('/entreprise/fiche'));
      this.etat.set('pret');
    } catch (e) {
      this.erreurChargement.set(lireErreur(e).message);
      this.etat.set('erreur');
      return;
    }
    void this.lireFichier('logo');
    void this.lireFichier('charte');
    this.api.get<CharteLogo>('/charte-logo').then(c => this.creation.set(c)).catch(() => this.creation.set(null));
  }

  private formulaire(x: FicheEntreprise | null): Formulaire {
    return {
      nom: texte(x?.nom), raison_sociale: texte(x?.raison_sociale), matricule: texte(x?.matricule),
      forme_juridique: texte(x?.forme_juridique), secteur: texte(x?.secteur), taille: texte(x?.taille),
      description: texte(x?.description),
      adresse: texte(x?.adresse), complement_adresse: texte(x?.complement_adresse), code_postal: texte(x?.code_postal),
      ville: texte(x?.ville), pays: texte(x?.pays), fuseau_horaire: texte(x?.fuseau_horaire), devise: texte(x?.devise),
      telephone: texte(x?.telephone), email: texte(x?.email), site_web: texte(x?.site_web),
      page_facebook: texte(x?.page_facebook), linkedin: texte(x?.linkedin), instagram: texte(x?.instagram),
      autres: (x?.autres_reseaux ?? []).map(r => ({ ...r })),
      vision: texte(x?.vision), valeurs: texte(x?.valeurs), objectifs: texte(x?.objectifs), mots_interdits: texte(x?.mots_interdits),
    };
  }

  private remplir(x: FicheEntreprise) {
    this.f = this.formulaire(x);
    if (!this.f.autres.length) this.f.autres = [{ nom: '', url: '' }];
    this.enregistre = {
      organisation: JSON.stringify(this.organisation()),
      coordonnees: JSON.stringify(this.coordonnees()),
      identite: JSON.stringify(this.identite()),
    };
  }

  private organisation() {
    const f = this.f;
    return {
      nom: f.nom.trim(), raison_sociale: f.raison_sociale.trim(), forme_juridique: vide(f.forme_juridique),
      secteur: f.secteur.trim(), taille: vide(f.taille), matricule: vide(f.matricule), description: f.description.trim(),
      fuseau_horaire: f.fuseau_horaire, devise: f.devise,
    };
  }

  private coordonnees() {
    const f = this.f;
    return {
      adresse: f.adresse.trim(), complement_adresse: vide(f.complement_adresse), code_postal: vide(f.code_postal),
      ville: f.ville.trim(), pays: f.pays, telephone: f.telephone.trim(), email: f.email.trim(),
      site_web: vide(f.site_web), page_facebook: vide(f.page_facebook), linkedin: vide(f.linkedin), instagram: vide(f.instagram),
      autres_reseaux: f.autres.filter(r => r.nom.trim() || r.url.trim()).map(r => ({ nom: r.nom.trim(), url: r.url.trim() })),
    };
  }

  private identite() {
    const f = this.f;
    return { vision: vide(f.vision), valeurs: vide(f.valeurs), objectifs: vide(f.objectifs), mots_interdits: vide(f.mots_interdits) };
  }

  /** Contrôles avant envoi, avec les noms de champ du serveur (`erreur.champs`). */
  private verifier(): Record<string, string> {
    const f = this.f;
    const e: Record<string, string> = {};
    const requis: [keyof Formulaire, string][] = [
      ['nom', 'Le nom est obligatoire.'], ['raison_sociale', 'La raison sociale est obligatoire.'],
      ['secteur', 'Choisissez un secteur.'], ['description', 'Décrivez votre activité en quelques mots.'],
      ['adresse', "L'adresse est obligatoire."], ['ville', 'La ville est obligatoire.'],
    ];
    for (const [champ, message] of requis) if (!String(f[champ]).trim()) e[champ] = message;
    if (!TELEPHONE_SERVEUR.test(f.telephone.trim())) e['telephone'] = 'Indiquez un numéro de téléphone valide.';
    if (!EMAIL.test(f.email.trim())) e['email'] = 'Indiquez une adresse e-mail valide.';
    for (const champ of ['site_web', 'page_facebook', 'linkedin', 'instagram'] as const) {
      if (f[champ].trim() && !URL_WEB.test(f[champ].trim())) e[champ] = 'Indiquez une adresse complète, commençant par https://';
    }
    f.autres.forEach((r, i) => {
      if (!r.nom.trim() && !r.url.trim()) return;
      if (!r.nom.trim()) e[`autres_reseaux.${i}.nom`] = 'Donnez le nom du réseau.';
      if (!URL_WEB.test(r.url.trim())) e[`autres_reseaux.${i}.url`] = 'Indiquez une adresse complète, commençant par https://';
    });
    return e;
  }

  erreur(champ: string) {
    return this.erreurs().champs[champ] ?? '';
  }

  async enregistrer() {
    this.message.set('');
    const champs = this.verifier();
    if (Object.keys(champs).length) {
      this.erreurs.set({ message: 'Vérifiez les champs signalés.', champs });
      return;
    }
    this.erreurs.set(SANS_ERREUR);
    const sections = [
      { cle: 'organisation', chemin: '/entreprise/fiche/organisation', corps: this.organisation() },
      { cle: 'coordonnees', chemin: '/entreprise/fiche/coordonnees', corps: this.coordonnees() },
      { cle: 'identite', chemin: '/entreprise/fiche/identite', corps: this.identite() },
    ] as const;
    const aEnvoyer = sections.filter(s => JSON.stringify(s.corps) !== this.enregistre[s.cle]);
    if (!aEnvoyer.length) {
      this.message.set('Aucune modification à enregistrer.');
      return;
    }
    this.envoi.set(true);
    try {
      let fiche: FicheEntreprise | null = null;
      for (const s of aEnvoyer) {
        // Seule la section Organisation peut demander un code (nom, raison sociale, matricule).
        const r = await this.codes.executer(entetes => this.api.put<FicheEntreprise>(s.chemin, s.corps, entetes));
        if (r === null) return; // code demandé, puis fenêtre fermée : rien d'autre n'est envoyé
        fiche = r;
        this.enregistre[s.cle] = JSON.stringify(s.corps);
      }
      if (fiche) {
        this.remplir(fiche);
        this.session.profil.update(p => (p ? { ...p, nom_organisation: fiche.nom } : p));
      }
      this.message.set('Les informations sont enregistrées. Votre équipe les utilise dès maintenant.');
      this.toast.show('Les informations sont enregistrées.');
    } catch (e) {
      this.erreurs.set(erreursDe(e));
    } finally {
      this.envoi.set(false);
    }
  }

  private async lireFichier(nature: 'logo' | 'charte') {
    const cible = nature === 'logo' ? this.logo : this.charte;
    cible.set({ etat: 'chargement' });
    try {
      const blob = await this.api.fichier('/entreprise/' + nature);
      const lien = URL.createObjectURL(blob);
      this.liens.push(lien);
      cible.set({ etat: 'present', lien, type: blob.type });
    } catch (e) {
      const err = lireErreur(e);
      if (err.code === 'charte_non_telechargeable') cible.set({ etat: 'ecran' });
      else if (err.code === 'fichier_introuvable' || (e instanceof HttpErrorResponse && e.status === 404)) cible.set({ etat: 'absent' });
      else cible.set({ etat: 'erreur', message: err.message });
    }
  }

  async deposer(nature: 'logo' | 'charte', champ: HTMLInputElement) {
    const fichier = champ.files?.[0];
    champ.value = '';
    if (!fichier) return;
    this.depot.set(nature);
    this.erreurDepot.set('');
    try {
      await this.api.deposerFichier('/entreprise/' + nature, fichier);
      await this.lireFichier(nature);
      this.toast.show(nature === 'logo' ? 'Le logo est enregistré.' : 'La charte est enregistrée.');
    } catch (e) {
      this.erreurDepot.set(lireErreur(e).message);
    } finally {
      this.depot.set(null);
    }
  }

  /** « Créer avec l'équipe » : lance la création guidée, puis ouvre son écran. */
  async creer() {
    this.lancement.set(true);
    this.erreurDepot.set('');
    try {
      await this.api.post('/charte-logo');
      void this.router.navigate(['/identite/charte-logo']);
    } catch (e) {
      this.erreurDepot.set(lireErreur(e).message);
    } finally {
      this.lancement.set(false);
    }
  }
}
