import { Component, OnDestroy, inject, signal } from '@angular/core';
import { FormArray, FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { Api, lireErreur } from '../../core/api/api';
import { Session } from '../../core/api/session';
import { TELEPHONE } from '../auth/register/register.component';

/** Pays des coordonnées, avec le fuseau et la devise que le serveur leur associe (REGIONS). */
export const PAYS_ORGANISATION = [
  { code: 'TN', nom: 'Tunisie', fuseau: 'Africa/Tunis', devise: 'TND' },
  { code: 'CG', nom: 'Congo (Brazzaville)', fuseau: 'Africa/Brazzaville', devise: 'XAF' },
  { code: 'CD', nom: 'RD Congo', fuseau: 'Africa/Kinshasa', devise: 'CDF' },
  { code: 'FR', nom: 'France', fuseau: 'Europe/Paris', devise: 'EUR' },
];
/** L'identifiant IANA est la valeur envoyée ; le nom n'est qu'affiché. */
export const FUSEAUX = [
  { code: 'Africa/Tunis', nom: 'Tunis (UTC+1)' },
  { code: 'Africa/Brazzaville', nom: 'Brazzaville (UTC+1)' },
  { code: 'Africa/Kinshasa', nom: 'Kinshasa (UTC+1)' },
  { code: 'Europe/Paris', nom: 'Paris (UTC+1, heure d’été UTC+2)' },
];
export const DEVISES = ['TND', 'XAF', 'CDF', 'EUR'];
export const TAILLES = ['1 à 9 salariés', '10 à 49 salariés', '50 à 249 salariés', '250 salariés et plus'];
export const SECTEURS = [
  'Restauration et alimentation', 'Commerce de détail', 'Beauté et bien-être', 'Santé',
  'Conseil et services aux entreprises', 'Artisanat et bâtiment', 'Tourisme et hôtellerie',
  'Formation et enseignement', 'Numérique et technologie', 'Agriculture et agroalimentaire',
];
/** Adresse web complète, comme l'exige le serveur (HttpUrl). */
const URL = /^https?:\/\/\S+\.\S+$/;

type Champ =
  | 'nom' | 'raison_sociale' | 'secteur' | 'description' | 'adresse' | 'ville' | 'telephone' | 'email'
  | 'site_web' | 'page_facebook' | 'linkedin' | 'instagram';

/**
 * Étape 2 de l'inscription (POST /v1/inscription/entreprise), à la première connexion de
 * l'administrateur : Organisation et Coordonnées obligatoires, Identité de marque facultative.
 */
@Component({
  selector: 'app-organisation-page',
  imports: [ReactiveFormsModule],
  templateUrl: './organisation-page.component.html',
  styleUrl: './organisation-page.component.scss'
})
export class OrganisationPageComponent implements OnDestroy {
  private api = inject(Api);
  private session = inject(Session);
  private router = inject(Router);
  private fb = inject(FormBuilder).nonNullable;
  private minuterie: ReturnType<typeof setTimeout> | null = null;

  pays = PAYS_ORGANISATION;
  fuseaux = FUSEAUX;
  devises = DEVISES;
  tailles = TAILLES;
  secteurs = SECTEURS;

  submitted = signal(false);
  busy = signal(false);
  preparation = signal(false);
  error = signal('');
  champsServeur = signal<{ champ: string; message: string }[]>([]);
  prenom = this.session.profil()?.prenom ?? '';

  form = this.fb.group({
    nom: ['', Validators.required],
    raison_sociale: ['', Validators.required],
    secteur: ['', Validators.required],
    taille: [''],
    matricule: [''],
    description: ['', Validators.required],
    fuseau_horaire: ['Africa/Tunis', Validators.required],
    devise: ['TND', Validators.required],
    adresse: ['', Validators.required],
    complement_adresse: [''],
    code_postal: [''],
    ville: ['', Validators.required],
    pays: ['TN', Validators.required],
    telephone: ['', [Validators.required, Validators.pattern(TELEPHONE)]],
    email: ['', [Validators.required, Validators.email]],
    site_web: ['', Validators.pattern(URL)],
    page_facebook: ['', Validators.pattern(URL)],
    linkedin: ['', Validators.pattern(URL)],
    instagram: ['', Validators.pattern(URL)],
    autres_reseaux: this.fb.array<FormGroup>([]),
    vision: [''],
    valeurs: [''],
    objectifs: [''],
    mots_interdits: [''],
  });

  constructor() {
    // Le pays propose son fuseau et sa devise, modifiables ensuite.
    this.form.controls.pays.valueChanges.subscribe(code => {
      const p = PAYS_ORGANISATION.find(x => x.code === code);
      if (p) this.form.patchValue({ fuseau_horaire: p.fuseau, devise: p.devise });
    });
    // Ce que la personne a déjà donné à l'inscription n'est pas redemandé.
    const profil = this.session.profil();
    if (profil) {
      const pays = PAYS_ORGANISATION.some(p => p.code === profil.pays_organisation) ? profil.pays_organisation! : 'TN';
      this.form.patchValue({
        nom: profil.nom_organisation ?? '',
        raison_sociale: profil.nom_organisation ?? '',
        telephone: profil.telephone ?? '',
        email: profil.email ?? '',
        pays,
      });
    }
  }

  ngOnDestroy() {
    if (this.minuterie) clearTimeout(this.minuterie);
  }

  get autresReseaux(): FormArray<FormGroup> {
    return this.form.controls.autres_reseaux;
  }

  ajouterReseau() {
    this.autresReseaux.push(this.fb.group({
      nom: ['', Validators.required],
      url: ['', [Validators.required, Validators.pattern(URL)]],
    }));
  }

  retirerReseau(i: number) {
    this.autresReseaux.removeAt(i);
  }

  bad(c: Champ) {
    return this.submitted() && this.form.controls[c].invalid;
  }

  badReseau(i: number, c: 'nom' | 'url') {
    return this.submitted() && this.autresReseaux.at(i).controls[c].invalid;
  }

  async submit() {
    this.submitted.set(true);
    this.error.set('');
    this.champsServeur.set([]);
    if (this.form.invalid) {
      this.error.set('Certains champs obligatoires sont vides ou mal remplis : ils sont signalés en rouge.');
      return;
    }
    if (this.busy()) return;
    // Un champ facultatif vide n'est pas envoyé.
    const corps = Object.fromEntries(
      Object.entries(this.form.getRawValue())
        .map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v])
        .filter(([, v]) => v !== '' && !(Array.isArray(v) && v.length === 0)),
    );
    this.busy.set(true);
    try {
      await this.api.post('/inscription/entreprise', corps);
      await this.session.chargerProfil();
      await this.attendreEnvironnement();
    } catch (e) {
      const err = lireErreur(e);
      this.error.set(err.message);
      this.champsServeur.set(err.champs ?? []);
      this.busy.set(false);
    }
  }

  /** Premium : l'environnement dédié se crée en arrière-plan ; la fiche répond quand il est prêt. */
  private async attendreEnvironnement(): Promise<void> {
    try {
      await this.api.get('/entreprise/fiche');
      this.preparation.set(false);
      await this.router.navigateByUrl('/questionnaire');
    } catch (e) {
      const err = lireErreur(e);
      if (err.code === 'environnement_en_preparation') {
        this.preparation.set(true);
        this.minuterie = setTimeout(() => this.attendreEnvironnement(), 3000);
      } else {
        // L'organisation est créée : l'espace de travail affichera l'erreur s'il y en a une.
        await this.router.navigateByUrl('/conversation');
      }
    }
  }
}
