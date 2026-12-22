import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DocumentComplet } from '../../../core/api/modeles';
import { Session } from '../../../core/api/session';
import { profil } from '../../../testing/profil';
import { DocumentPageComponent } from './document-page.component';

function complet(p: Partial<DocumentComplet> = {}): DocumentComplet {
  return {
    id: 'd1', nature: 'document', titre: 'Étude du marché', agent: 'veille', conversation_id: 'c1', etat: 'en_revue',
    version: 2, format: 'pdf', en_preparation: false, erreur: null, motif_refus: null,
    cree_le: '2026-12-14T10:00:00Z', modifie_le: '2026-12-21T10:00:00Z',
    contenu: { titre: 'Étude du marché', sections: [
      { titre: 'Résumé', blocs: [{ type: 'texte', texte: 'Qui achète, et pourquoi.' }] },
      { titre: 'Les concurrents', blocs: [{ type: 'tableau', colonnes: ['Nom', 'Prix'], lignes: [['Alpha', '45 TND']] }] },
    ] },
    url: null, telechargeable: false, revisions_restantes: 2, ...p,
  };
}

describe('Lire et décider', () => {
  let serveur: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [DocumentPageComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    serveur = TestBed.inject(HttpTestingController);
  });

  async function ouvrir(d: DocumentComplet, permissions?: string[]) {
    TestBed.inject(Session).profil.set(profil(permissions ? { permissions } : {}));
    const fixture = TestBed.createComponent(DocumentPageComponent);
    fixture.componentRef.setInput('id', d.id);
    fixture.detectChanges();
    serveur.expectOne('/v1/documents/' + d.id).flush(d);
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  function bouton(page: HTMLElement, texte: string) {
    return [...page.querySelectorAll<HTMLButtonElement>('button')].find(b => b.textContent?.trim() === texte);
  }

  it('affiche le contenu (texte et tableau) et les trois décisions', async () => {
    const fixture = await ouvrir(complet());
    const page: HTMLElement = fixture.nativeElement;
    expect(page.querySelector('h3')?.textContent).toBe('Résumé');
    expect(page.textContent).toContain('Qui achète, et pourquoi.');
    expect(page.querySelector('.corps td')?.textContent).toBe('Alpha');
    expect(bouton(page, 'Valider le document')).toBeTruthy();
    expect(bouton(page, 'Demander une révision')).toBeTruthy();
    expect(bouton(page, 'Refuser')).toBeTruthy();
    expect(page.textContent).toContain('2 révisions restantes ce mois-ci');
    expect(page.textContent).not.toContain('Télécharger');
  });

  it('lecteur : lecture seule, en attente d’un responsable', async () => {
    const fixture = await ouvrir(complet(), ['agents:lire']);
    const page: HTMLElement = fixture.nativeElement;
    expect(page.textContent).toContain('En attente de validation par un responsable.');
    expect(bouton(page, 'Valider le document')).toBeUndefined();
    expect(bouton(page, 'Demander une révision')).toBeUndefined();
  });

  it('valide la version affichée', async () => {
    const fixture = await ouvrir(complet());
    const page: HTMLElement = fixture.nativeElement;
    bouton(page, 'Valider le document')!.click();
    const req = serveur.expectOne('/v1/documents/d1/validation');
    expect(req.request.body).toEqual({ version: 2 });
    req.flush(complet({ etat: 'valide', telechargeable: true }));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(page.textContent).toContain('Le document est validé.');
    expect(page.textContent).toContain('Télécharger');
    expect(bouton(page, 'Refuser')).toBeUndefined();
  });

  it('refuse avec un motif obligatoire', async () => {
    const fixture = await ouvrir(complet());
    const page: HTMLElement = fixture.nativeElement;
    bouton(page, 'Refuser')!.click();
    fixture.detectChanges();
    expect(page.querySelector('[role="dialog"] h2')?.textContent).toBe('Refuser ce document');
    expect(bouton(page, 'Refuser le document')!.disabled).toBe(true);
    fixture.componentInstance.texte.set('les tarifs manquent');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    bouton(page, 'Refuser le document')!.click();
    const req = serveur.expectOne('/v1/documents/d1/refus');
    expect(req.request.body).toEqual({ version: 2, motif: 'les tarifs manquent' });
    req.flush(complet({ etat: 'refuse', motif_refus: 'les tarifs manquent' }));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(page.querySelector('[role="dialog"]')).toBeNull();
    expect(page.textContent).toContain('Le document est refusé.');
    expect(page.textContent).toContain('Motif : les tarifs manquent');
  });

  it('demande une révision et renvoie vers la conversation', async () => {
    const fixture = await ouvrir(complet({ revisions_restantes: 1 }));
    const page: HTMLElement = fixture.nativeElement;
    expect(page.textContent).toContain('1 révision restante ce mois-ci');
    fixture.componentInstance.ouvrir('revision');
    fixture.componentInstance.texte.set('Ajouter les prix de 2025');
    fixture.componentInstance.confirmer();
    const req = serveur.expectOne('/v1/documents/d1/revisions');
    expect(req.request.body).toEqual({ demande: 'Ajouter les prix de 2025' });
    req.flush({ conversation_id: 'c1', message_id: 'm1' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(page.textContent).toContain('Votre demande de révision est partie dans la conversation.');
    // Plus de révision possible ce mois-ci : le bouton disparaît.
    expect(bouton(page, 'Demander une révision')).toBeUndefined();
  });

  it('cache la révision quand il n’en reste plus', async () => {
    const fixture = await ouvrir(complet({ revisions_restantes: 0 }));
    expect(bouton(fixture.nativeElement, 'Demander une révision')).toBeUndefined();
  });
});
