import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { Api } from '../../core/api/api';
import { Profil } from '../../core/api/modeles';
import { Session } from '../../core/api/session';
import { OrganisationPageComponent } from './organisation-page.component';

const PROFIL = {
  id: '1', email: 'moi@exemple.tn', nom: 'Manai', prenom: 'Aymen', telephone: '+216 20 123 456',
  offre_choisie: 'standard', role_systeme: 'administrateur_entreprise', organisation_id: null,
  statut: 'actif', nom_organisation: 'Ma Boîte', pays_organisation: 'CG', titre: null, permissions: [],
} as Profil;

describe('OrganisationPageComponent', () => {
  let post: ReturnType<typeof vi.fn>;
  let get: ReturnType<typeof vi.fn>;

  function creer() {
    const fixture = TestBed.createComponent(OrganisationPageComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  beforeEach(() => {
    post = vi.fn().mockResolvedValue({});
    get = vi.fn().mockResolvedValue({});
    TestBed.configureTestingModule({
      imports: [OrganisationPageComponent],
      providers: [
        provideRouter([]),
        { provide: Api, useValue: { post, get } },
        { provide: Session, useValue: { profil: () => PROFIL, chargerProfil: vi.fn().mockResolvedValue(PROFIL) } },
      ],
    });
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  });

  it('reprend ce qui a été donné à l’inscription, et la région du pays', () => {
    const v = creer().form.getRawValue();
    expect(v.nom).toBe('Ma Boîte');
    expect(v.telephone).toBe('+216 20 123 456');
    expect(v.email).toBe('moi@exemple.tn');
    expect(v.pays).toBe('CG');
    expect(v.fuseau_horaire).toBe('Africa/Brazzaville');
    expect(v.devise).toBe('XAF');
  });

  it('n’envoie rien tant que les champs obligatoires manquent', async () => {
    const c = creer();
    await c.submit();
    expect(post).not.toHaveBeenCalled();
    expect(c.bad('secteur')).toBe(true);
    expect(c.bad('description')).toBe(true);
  });

  it('crée l’organisation sans les champs facultatifs vides, puis ouvre le questionnaire d’accueil', async () => {
    const c = creer();
    c.form.patchValue({ secteur: 'Santé', description: 'Clinique', adresse: '1 rue A', ville: 'Brazzaville' });
    await c.submit();
    const corps = post.mock.calls[0][1];
    expect(post.mock.calls[0][0]).toBe('/inscription/entreprise');
    expect(corps).toMatchObject({ nom: 'Ma Boîte', secteur: 'Santé', pays: 'CG', devise: 'XAF' });
    expect(corps).not.toHaveProperty('site_web');
    expect(corps).not.toHaveProperty('autres_reseaux');
    expect(TestBed.inject(Router).navigateByUrl).toHaveBeenCalledWith('/questionnaire');
  });

  it('refuse un lien de réseau sans https://', async () => {
    const c = creer();
    c.form.patchValue({ secteur: 'Santé', description: 'x', adresse: 'a', ville: 'b', site_web: 'monsite' });
    await c.submit();
    expect(post).not.toHaveBeenCalled();
    expect(c.bad('site_web')).toBe(true);
  });
});
