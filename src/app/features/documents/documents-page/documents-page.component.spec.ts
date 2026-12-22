import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DocumentVue, QuotaDocuments } from '../../../core/api/modeles';
import { Session } from '../../../core/api/session';
import { profil } from '../../../testing/profil';
import { DocumentsPageComponent, etatAffiche } from './documents-page.component';

function doc(p: Partial<DocumentVue>): DocumentVue {
  return {
    id: 'd1', nature: 'document', titre: 'Étude du marché', agent: 'veille', conversation_id: 'c1', etat: 'en_revue',
    version: 2, format: 'pdf', en_preparation: false, erreur: null, motif_refus: null,
    cree_le: '2026-12-14T10:00:00Z', modifie_le: '2026-12-21T10:00:00Z', ...p,
  };
}

describe('Documents', () => {
  let serveur: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [DocumentsPageComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    serveur = TestBed.inject(HttpTestingController);
  });

  async function ouvrir(quota: Partial<QuotaDocuments>, documents: DocumentVue[], permissions?: string[]) {
    TestBed.inject(Session).profil.set(profil(permissions ? { permissions } : {}));
    const fixture = TestBed.createComponent(DocumentsPageComponent);
    serveur.expectOne('/v1/documents').flush({
      documents, quota: { offre: 'standard', limite: 10, utilises: 3, offre_superieure: null, ...quota },
    });
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('montre l’état de préparation et l’échec avant l’état de décision', () => {
    expect(etatAffiche(doc({ en_preparation: true, etat: 'valide' }))).toBe('en_preparation');
    expect(etatAffiche(doc({ erreur: 'la mise en page a échoué' }))).toBe('erreur');
    expect(etatAffiche(doc({}))).toBe('en_revue');
  });

  it('Standard : compteur de PDF et message quand le quota est atteint', async () => {
    const page = await ouvrir({ utilises: 10, offre_superieure: 'premium' }, [doc({})]);
    expect(page.textContent).toContain('10 PDF utilisés sur 10');
    expect(page.textContent).toContain('Vous ne pouvez plus créer de PDF ce mois-ci.');
    // Adresse des offres vide : pas de lien vers une page qui n'existe pas.
    expect(page.textContent).not.toContain('Passer à l');
  });

  it('Free : documents en texte, sans « 0 sur 0 »', async () => {
    const page = await ouvrir({ offre: 'free', limite: 0, utilises: 0 }, [doc({ format: 'md' })]);
    expect(page.textContent).toContain('Vos documents sont livrés en texte (Markdown).');
    expect(page.textContent).not.toContain('sur 0');
    expect(page.textContent).toContain('Texte');
  });

  it('Premium : pas de compteur', async () => {
    const page = await ouvrir({ offre: 'premium', limite: null }, [doc({})]);
    expect(page.querySelector('.bloc-quota')).toBeNull();
    expect(page.textContent).not.toContain('Markdown');
  });

  it('filtre par état et affiche le motif du refus sous le titre', async () => {
    const page = await ouvrir({}, [
      doc({ id: 'a' }), doc({ id: 'b', titre: 'Concurrents', etat: 'refuse', motif_refus: 'les tarifs manquent' }),
    ]);
    expect(page.querySelectorAll('tbody tr').length).toBe(2);
    expect(page.textContent).toContain('Motif : les tarifs manquent');
    const refuse = [...page.querySelectorAll<HTMLButtonElement>('.puce')].find(b => b.textContent?.trim() === 'Refusé')!;
    refuse.click();
    TestBed.tick();
    expect(page.querySelectorAll('tbody tr').length).toBe(1);
    expect(page.querySelector('tbody th')?.textContent).toContain('Concurrents');
  });

  it('liste vide, sans bouton de demande pour un lecteur', async () => {
    const page = await ouvrir({}, [], ['agents:lire']);
    expect(page.textContent).toContain('Aucun document pour le moment');
    expect(page.textContent).not.toContain('Demander un document');
  });

  it('erreur du serveur avec « Réessayer »', async () => {
    TestBed.inject(Session).profil.set(profil());
    const fixture = TestBed.createComponent(DocumentsPageComponent);
    serveur.expectOne('/v1/documents').flush({ erreur: { code: 'permission_manquante', message: 'Lecture des documents non autorisée' } },
      { status: 403, statusText: 'Forbidden' });
    await fixture.whenStable();
    fixture.detectChanges();
    const page: HTMLElement = fixture.nativeElement;
    expect(page.textContent).toContain('Lecture des documents non autorisée');
    expect(page.textContent).toContain('Les documents n\'ont pas pu être chargés.');
  });
});
