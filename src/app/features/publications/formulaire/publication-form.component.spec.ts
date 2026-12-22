import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Session } from '../../../core/api/session';
import { profil } from '../../../testing/profil';
import { OFFRE_FREE, OFFRE_PREMIUM } from '../../../testing/publication';
import { PublicationFormComponent } from './publication-form.component';

const CREATEUR = { pseudo: 'atelier', nom_affiche: 'Atelier', avatar: null, confidentialites: ['PUBLIC_TO_EVERYONE', 'SELF_ONLY'],
  commentaires_fermes: false, duo_ferme: true, collage_ferme: false, duree_video_max_s: 60 };

describe('Créer une publication', () => {
  let serveur: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [PublicationFormComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    serveur = TestBed.inject(HttpTestingController);
    TestBed.inject(Session).profil.set(profil());
  });

  async function ouvrir(o: { offre?: object; tiktok?: boolean } = {}) {
    const fixture = TestBed.createComponent(PublicationFormComponent);
    fixture.detectChanges();
    serveur.expectOne('/v1/entreprise/offre').flush(o.offre ?? OFFRE_PREMIUM);
    const createur = serveur.expectOne('/v1/connecteurs/tiktok/createur');
    if (o.tiktok === false) createur.flush({ erreur: { code: 'compte_non_connecte', message: 'non' } }, { status: 409, statusText: 'Conflict' });
    else createur.flush(CREATEUR);
    serveur.expectOne('/v1/connecteurs/facebook').flush({ reseau: 'facebook', application_configuree: true, connecte: true, statut: 'connecte', nom_affiche: 'Page', connecte_le: null, page_id: 'x', pages: [] });
    serveur.expectOne('/v1/publications/creneaux').flush({ en_vigueur: [
      { reseau: 'facebook', creneaux: [{ jours: [5], heure: '10:00' }], origine: 'defaut', prochain: '2027-01-02T09:00:00Z' },
      { reseau: 'tiktok', creneaux: [{ jours: [3], heure: '18:00' }], origine: 'defaut', prochain: '2027-01-07T17:00:00Z' },
    ], propositions: [] });
    // Quatre réponses attendues ensemble : laisser la file des promesses se vider.
    await new Promise(r => setTimeout(r));
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('dépose le média puis crée la publication Facebook, sans réglages TikTok', async () => {
    const fixture = await ouvrir({ tiktok: false });
    const c = fixture.componentInstance;
    expect(c.reseau()).toBe('facebook');
    expect(c.libelleProchain()).toContain('Prochain créneau Facebook');
    c.texte.set('Bonne année');
    c.deposer(new File(['x'], 'photo.png', { type: 'image/png' }));
    const depot = serveur.expectOne('/v1/medias?nom=photo.png');
    expect(depot.request.method).toBe('PUT');
    depot.flush({ media_id: 'm9', famille: 'photo', type: 'image/png', taille: 1, duree_s: null, lien: '' });
    await fixture.whenStable();
    expect(c.pret()).toBe(true);
    const navigation = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    c.enregistrer();
    const req = serveur.expectOne('/v1/publications');
    expect(req.request.body).toMatchObject({ reseau: 'facebook', texte: 'Bonne année', media_id: 'm9', reglages: null });
    req.flush({ id: 'p9' });
    await fixture.whenStable();
    expect(navigation).toHaveBeenCalledWith(['/publications', 'p9']);
  });

  it('TikTok : confidentialité obligatoire, duo fermé imposé par le compte', async () => {
    const fixture = await ouvrir();
    const c = fixture.componentInstance;
    c.choisirReseau('tiktok');
    c.texte.set('Vidéo');
    c.media.set({ media_id: 'm1', famille: 'video', duree_s: 30, lien: '' });
    fixture.detectChanges();
    const page: HTMLElement = fixture.nativeElement;
    expect(page.textContent).toContain('Imposé par votre compte TikTok.');
    expect(c.pret()).toBe(false);
    c.confidentialite.set('PUBLIC_TO_EVERYONE');
    expect(c.pret()).toBe(true);
    c.couverture.set(4);
    const prevue = new Date(Date.now() + 86_400_000);
    c.date.set(prevue.toISOString().slice(0, 10));
    c.enregistrer();
    const req = serveur.expectOne('/v1/publications');
    expect(req.request.body.reglages).toMatchObject({ confidentialite: 'PUBLIC_TO_EVERYONE', duo_ferme: true, couverture_ms: 4000 });
  });

  it('TikTok : vidéo trop longue pour le compte', async () => {
    const fixture = await ouvrir();
    const c = fixture.componentInstance;
    c.choisirReseau('tiktok');
    c.media.set({ media_id: 'm1', famille: 'video', duree_s: 90, lien: '' });
    fixture.detectChanges();
    expect(c.tropLongue()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Cette vidéo dure 1:30');
  });

  it('Free : TikTok non inclus dans votre offre', async () => {
    const fixture = await ouvrir({ offre: OFFRE_FREE });
    const page: HTMLElement = fixture.nativeElement;
    expect(page.textContent).toContain('Non inclus dans votre offre');
    fixture.componentInstance.choisirReseau('tiktok');
    expect(fixture.componentInstance.reseau()).toBe('facebook');
  });

  it('refuse une heure trop proche sans appeler le serveur', async () => {
    const fixture = await ouvrir({ tiktok: false });
    const c = fixture.componentInstance;
    c.texte.set('Texte');
    c.media.set({ media_id: 'm1', famille: 'photo', duree_s: null, lien: '' });
    const maintenant = new Date();
    c.date.set(`${maintenant.getFullYear()}-${String(maintenant.getMonth() + 1).padStart(2, '0')}-${String(maintenant.getDate()).padStart(2, '0')}`);
    c.heure.set(`${String(maintenant.getHours()).padStart(2, '0')}:${String(maintenant.getMinutes()).padStart(2, '0')}`);
    c.enregistrer();
    serveur.expectNone('/v1/publications');
    expect(c.erreur()).toContain('deux minutes');
  });
});
