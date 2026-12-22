import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Session } from '../../../core/api/session';
import { profil } from '../../../testing/profil';
import { ContactPageComponent, enBase64, refusPiece } from './contact-page.component';

describe('Contact plateforme', () => {
  let serveur: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ContactPageComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    serveur = TestBed.inject(HttpTestingController);
    TestBed.inject(Session).profil.set(profil());
  });

  it('contrôle la pièce jointe avant envoi', async () => {
    expect(refusPiece({ name: 'capture.png', size: 2000 })).toBeNull();
    expect(refusPiece({ name: 'a.png', size: 0 })).toContain('vide');
    expect(refusPiece({ name: 'gros.pdf', size: 11 * 1024 * 1024 })).toContain('10 Mo');
    expect(refusPiece({ name: 'lot.zip', size: 10 })).toContain('archives');
    expect(await enBase64(new Blob(['abc']))).toBe('YWJj');
  });

  it('envoie objet, message et pièce, puis montre le numéro de demande', async () => {
    const fixture = TestBed.createComponent(ContactPageComponent);
    fixture.detectChanges();
    const c = fixture.componentInstance;
    const page: HTMLElement = fixture.nativeElement;
    expect((page.querySelector('button[type="submit"]') as HTMLButtonElement).disabled).toBe(true);
    c.objet = '  Bouton bloqué ';
    c.texte = 'Sur Publications.';
    c.piece.set(new File(['abc'], 'capture.png', { type: 'image/png' }));
    const envoi = c.envoyer();
    await new Promise(r => setTimeout(r, 20));
    const req = serveur.expectOne('/v1/contact');
    expect(req.request.body).toEqual({ objet: 'Bouton bloqué', message: 'Sur Publications.', piece: { nom: 'capture.png', contenu_base64: 'YWJj' } });
    req.flush({ id: 'D-42', message: 'Nous répondons sous 48 heures.' });
    await envoi;
    fixture.detectChanges();
    expect(page.textContent).toContain('Votre message est envoyé');
    expect(page.textContent).toContain('D-42');
    expect(page.textContent).toContain('Nous répondons sous 48 heures.');
    c.nouveau();
    fixture.detectChanges();
    expect(page.querySelector('form')).not.toBeNull();
  });

  it('affiche le refus du serveur (trop de messages)', async () => {
    const fixture = TestBed.createComponent(ContactPageComponent);
    const c = fixture.componentInstance;
    c.objet = 'Question';
    c.texte = 'Bonjour';
    const envoi = c.envoyer();
    serveur.expectOne('/v1/contact').flush(
      { erreur: { code: 'trop_de_requetes', message: 'Vous avez déjà envoyé plusieurs messages. Réessayez dans une heure.' } },
      { status: 429, statusText: 'Too Many Requests' });
    await envoi;
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Réessayez dans une heure.');
  });
});
