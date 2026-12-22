import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, lireErreur } from '../../core/api/api';
import { Langue, Preferences } from '../../core/api/modeles';
import { ConversationService } from '../../core/services/conversation.service';
import { EntetePageComponent } from '../../shared/entete-page/entete-page.component';
import { IconeComponent } from '../../shared/icone/icone.component';

export const LANGUES: { code: Langue; libelle: string }[] = [
  { code: 'fr', libelle: 'Français' },
  { code: 'en', libelle: 'Anglais' },
  { code: 'ar', libelle: 'Arabe' },
  { code: 'es', libelle: 'Espagnol' },
];

/**
 * Préférences de la personne (GET/PUT /moi/preferences) : mode de dialogue, lecture
 * automatique, langue et vitesse de la voix. Chaque changement est enregistré aussitôt ;
 * les préférences sont partagées avec la conversation (`ConversationService.preferences`).
 */
@Component({
  selector: 'app-preferences-page',
  imports: [FormsModule, EntetePageComponent, IconeComponent],
  templateUrl: './preferences-page.component.html',
  styleUrl: './preferences-page.component.scss',
})
export class PreferencesPageComponent {
  private api = inject(Api);
  private conv = inject(ConversationService);
  readonly langues = LANGUES;

  readonly prefs = this.conv.preferences;
  readonly mode = computed(() => this.prefs().mode_dialogue ?? 'standard');
  readonly vitesse = computed(() => {
    const v = this.prefs().vitesse_voix || 1;
    return v === 1 ? 'normale' : '× ' + String(v).replace('.', ',');
  });

  message = signal('');
  erreur = signal('');
  envoi = signal(false);
  /** Aperçu en mode synthétique : réponse complète dépliée. */
  complet = signal(false);

  constructor() {
    // Les préférences sont chargées avec la conversation ; on relit pour avoir la valeur à jour.
    this.api.get<Preferences>('/moi/preferences').then(p => this.prefs.set(p)).catch(() => undefined);
  }

  /** Lecture automatique : par le service de la conversation, qui ne relit pas l'historique. */
  async basculerLecture() {
    this.message.set('');
    this.erreur.set('');
    this.envoi.set(true);
    try {
      await this.conv.setLectureAuto(!this.prefs().lecture_auto);
      this.message.set('Vos préférences sont enregistrées.');
    } catch (e) {
      this.erreur.set(lireErreur(e).message);
    } finally {
      this.envoi.set(false);
    }
  }

  async modifier(changement: Partial<Preferences>) {
    const avant = this.prefs();
    const apres = { ...avant, ...changement };
    this.prefs.set(apres);
    this.message.set('');
    this.erreur.set('');
    this.envoi.set(true);
    try {
      this.prefs.set(await this.api.put<Preferences>('/moi/preferences', apres));
      this.message.set('Vos préférences sont enregistrées.');
    } catch (e) {
      this.prefs.set(avant);
      this.erreur.set(lireErreur(e).message);
    } finally {
      this.envoi.set(false);
    }
  }
}
