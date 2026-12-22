import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Publication, ValidationUrgente } from '../../../core/api/modeles';
import { Session } from '../../../core/api/session';
import { profil } from '../../../testing/profil';
import { publication } from '../../../testing/publication';
import { PublicationPageComponent } from './publication-page.component';

describe('Publication : lire et décider', () => {
  let serveur: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [PublicationPageComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    serveur = TestBed.inject(HttpTestingController);
  });

  async function ouvrir(p: Publication, o: { permissions?: string[]; urgentes?: ValidationUrgente[] } = {}) {
    TestBed.inject(Session).profil.set(profil(o.permissions ? { permissions: o.permissions } : {}));
    const fixture = TestBed.createComponent(PublicationPageComponent);
    fixture.componentRef.setInput('id', p.id);
    fixture.detectChanges();
    serveur.expectOne('/v1/publications/' + p.id).flush(p);
    await fixture.whenStable();
    serveur.expectOne(`/v1/publications/${p.id}/tentatives`).flush([
      { version: 1, etape: 'envoi', reussie: true, code: null, message: null, log_id: null, details: {}, le: '2026-12-21T17:30:00Z' },
    ]);
    serveur.match('/v1/publications/validations-urgentes').forEach(r => r.flush(o.urgentes ?? []));
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  const bouton = (page: HTMLElement, t: string) => [...page.querySelectorAll<HTMLButtonElement>('button')].find(b => b.textContent?.trim() === t);

  it('valide seulement après le consentement, qui part au serveur', async () => {
    const fixture = await ouvrir(publication());
    const page: HTMLElement = fixture.nativeElement;
    expect(page.textContent).toContain('Envoi du média');
    const valider = bouton(page, 'Valider la publication')!;
    expect(valider.disabled).toBe(true);
    page.querySelector<HTMLInputElement>('.accord input')!.click();
    fixture.detectChanges();
    expect(valider.disabled).toBe(false);
    valider.click();
    const req = serveur.expectOne('/v1/publications/p1/decision');
    expect(req.request.body).toEqual({ decision: 'valider', consentement: true, reglages: null });
    req.flush(publication({ etat: 'planifiee', valide_le: new Date().toISOString() }));
    await fixture.whenStable();
    serveur.expectOne('/v1/publications/p1/tentatives').flush([]);
    fixture.detectChanges();
    expect(page.textContent).toContain('La publication est validée.');
    expect(page.textContent).toContain('Elle sera mise en ligne le');
  });

  it('fenêtre urgente : passe par sa route et prévient de la publication immédiate', async () => {
    const p = publication({ urgente: true });
    const fixture = await ouvrir(p, { urgentes: [{ id: 'u1', publication: p, motif_urgence: 'Offre du jour.', forcer: true, expire_le: new Date(Date.now() + 3_600_000).toISOString() }] });
    const page: HTMLElement = fixture.nativeElement;
    expect(page.textContent).toContain('Publication immédiate demandée.');
    fixture.componentInstance.accord.set(true);
    fixture.componentInstance.valider();
    const req = serveur.expectOne('/v1/publications/validations-urgentes/u1/decision');
    expect(req.request.body).toEqual({ decision: 'valider' });
    req.flush(publication({ etat: 'en_cours' }));
    await fixture.whenStable();
    serveur.match(() => true).forEach(r => r.flush([]));
    fixture.detectChanges();
    expect(page.textContent).toContain('La publication part maintenant.');
  });

  it('refuse avec un motif', async () => {
    const fixture = await ouvrir(publication());
    const page: HTMLElement = fixture.nativeElement;
    bouton(page, 'Refuser')!.click();
    fixture.detectChanges();
    expect(bouton(page, 'Refuser la publication')!.disabled).toBe(true);
    fixture.componentInstance.motif.set('Le ton ne nous ressemble pas');
    fixture.componentInstance.refuser();
    const req = serveur.expectOne('/v1/publications/p1/decision');
    expect(req.request.body).toEqual({ decision: 'refuser', motif: 'Le ton ne nous ressemble pas' });
  });

  it('contrôle bloquant : validation impossible', async () => {
    const fixture = await ouvrir(publication({ controle_marque: { resultat: 'bloquant', motifs: ['Prix non vérifié'], texte_image: null } }));
    const page: HTMLElement = fixture.nativeElement;
    expect(page.textContent).toContain('Prix non vérifié');
    fixture.componentInstance.accord.set(true);
    fixture.detectChanges();
    expect(bouton(page, 'Valider la publication')!.disabled).toBe(true);
  });

  it('TikTok sans confidentialité : à choisir avant de valider, envoyée avec les réglages', async () => {
    const p = publication({ reseau: 'tiktok', media_type: 'video', reglages: { ...publication().reglages, confidentialite: '' } });
    const fixture = await ouvrir(p);
    serveur.expectOne('/v1/connecteurs/tiktok/createur').flush({ pseudo: 'atelier', nom_affiche: 'Atelier', avatar: null,
      confidentialites: ['PUBLIC_TO_EVERYONE', 'SELF_ONLY'], commentaires_fermes: false, duo_ferme: false, collage_ferme: false, duree_video_max_s: 600 });
    await fixture.whenStable();
    const c = fixture.componentInstance;
    c.accord.set(true);
    expect(c.pretAValider()).toBe(false);
    c.confidentialite.set('SELF_ONLY');
    c.valider();
    const req = serveur.expectOne('/v1/publications/p1/decision');
    expect(req.request.body.reglages.confidentialite).toBe('SELF_ONLY');
  });

  it('lecteur : en attente d’un responsable, ni modifier ni annuler', async () => {
    const fixture = await ouvrir(publication(), { permissions: ['agents:lire'] });
    const page: HTMLElement = fixture.nativeElement;
    expect(page.textContent).toContain('En attente de validation par un responsable.');
    expect(bouton(page, 'Valider la publication')).toBeUndefined();
    expect(page.textContent).not.toContain('Modifier');
    expect(page.textContent).not.toContain('Annuler la publication');
  });
});
