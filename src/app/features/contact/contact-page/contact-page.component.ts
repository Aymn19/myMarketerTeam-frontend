import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api, lireErreur } from '../../../core/api/api';
import { AccuseContact, MessageContact } from '../../../core/api/modeles';
import { Droits } from '../../../core/droits';
import { dateJour } from '../../../core/libelles';
import { ToastService } from '../../../core/services/toast.service';
import { EntetePageComponent } from '../../../shared/entete-page/entete-page.component';
import { IconeComponent } from '../../../shared/icone/icone.component';

/** Limites du serveur (POST /contact). */
export const OBJET_MAX = 200;
export const MESSAGE_MAX = 10_000;
export const PIECE_MAX = 10 * 1024 * 1024;
const ARCHIVES = /\.(zip|rar|7z|tar|gz|tgz|bz2|xz)$/i;

/** Contrôle de la pièce avant envoi : null si elle convient, sinon le message à afficher. */
export function refusPiece(f: { name: string; size: number }): string | null {
  if (!f.size) return 'Ce fichier est vide.';
  if (f.size > PIECE_MAX) return 'Pièce jointe trop lourde : 10 Mo au plus.';
  if (ARCHIVES.test(f.name)) return 'Les archives ne sont pas acceptées : joignez le fichier lui-même.';
  return null;
}

/** Contenu d'un fichier en base64, sans le préfixe « data:… ». */
export function enBase64(f: Blob): Promise<string> {
  return new Promise((ok, ko) => {
    const lecteur = new FileReader();
    lecteur.onload = () => ok(String(lecteur.result).split(',')[1] ?? '');
    lecteur.onerror = () => ko(lecteur.error);
    lecteur.readAsDataURL(f);
  });
}

/**
 * Contact plateforme (Paramètres) : toute personne connectée écrit à l'équipe myMarketerTeam,
 * avec une pièce jointe facultative (POST /contact). Le serveur rend un numéro de demande.
 */
@Component({
  selector: 'app-contact-page',
  imports: [FormsModule, RouterLink, EntetePageComponent, IconeComponent],
  templateUrl: './contact-page.component.html',
  styleUrl: './contact-page.component.scss',
})
export class ContactPageComponent {
  private api = inject(Api);
  private toast = inject(ToastService);
  readonly droits = inject(Droits);
  readonly objetMax = OBJET_MAX;
  readonly messageMax = MESSAGE_MAX;

  objet = '';
  texte = '';
  piece = signal<File | null>(null);
  erreurPiece = signal('');
  erreur = signal('');
  envoi = signal(false);
  accuse = signal<{ id: string; message: string; objet: string; le: string } | null>(null);

  complet() {
    return !!this.objet.trim() && !!this.texte.trim();
  }

  choisir(champ: HTMLInputElement) {
    const f = champ.files?.[0];
    champ.value = '';
    if (!f) return;
    const refus = refusPiece(f);
    this.erreurPiece.set(refus ?? '');
    this.piece.set(refus ? null : f);
  }

  retirer() {
    this.piece.set(null);
    this.erreurPiece.set('');
  }

  async envoyer() {
    if (!this.complet() || this.envoi()) return;
    this.envoi.set(true);
    this.erreur.set('');
    try {
      const f = this.piece();
      const corps: MessageContact = {
        objet: this.objet.trim(),
        message: this.texte.trim(),
        piece: f ? { nom: f.name, contenu_base64: await enBase64(f) } : null,
      };
      const r = await this.api.post<AccuseContact>('/contact', corps);
      this.accuse.set({ id: r.id, message: r.message, objet: corps.objet, le: dateJour(new Date()) });
      this.toast.show('Votre message est envoyé.');
    } catch (e) {
      this.erreur.set(lireErreur(e).message);
    } finally {
      this.envoi.set(false);
    }
  }

  nouveau() {
    this.objet = '';
    this.texte = '';
    this.retirer();
    this.erreur.set('');
    this.accuse.set(null);
  }

  tailleLisible(octets: number) {
    return octets < 1024 * 1024 ? `${Math.max(1, Math.round(octets / 1024))} Ko` : `${(octets / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`;
  }
}
