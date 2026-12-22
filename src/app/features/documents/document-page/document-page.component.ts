import { Component, HostListener, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api, lireErreur } from '../../../core/api/api';
import { BlocDocument, DocumentComplet } from '../../../core/api/modeles';
import { Droits } from '../../../core/droits';
import { dateJour, FORMATS_DOCUMENT, NATURES_DOCUMENT } from '../../../core/libelles';
import { ConversationService } from '../../../core/services/conversation.service';
import { BadgeEtatComponent } from '../../../shared/badge-etat/badge-etat.component';
import { BoutonThemeComponent } from '../../../shared/bouton-theme/bouton-theme.component';
import { EtatListeComponent } from '../../../shared/etat-liste/etat-liste.component';
import { IconeComponent } from '../../../shared/icone/icone.component';
import { etatAffiche } from '../documents-page/documents-page.component';

/** Séries des graphiques : les chiffres sont calculés par le serveur pour le PDF. */
const SERIES: Record<string, string> = {
  publications_par_mois: 'publications par mois',
  publications_par_reseau: 'publications par réseau',
  publications_par_etat: 'publications par état',
  consommation_ia_par_mois: 'consommation de l’IA par mois',
};

/**
 * Lire et décider : contenu du document, décision (valider, refuser avec motif, demander
 * une révision), téléchargement du fichier validé. Les boutons suivent `documents:valider`.
 */
@Component({
  selector: 'app-document-page',
  imports: [FormsModule, RouterLink, BadgeEtatComponent, BoutonThemeComponent, EtatListeComponent, IconeComponent],
  templateUrl: './document-page.component.html',
  styleUrl: './document-page.component.scss',
})
export class DocumentPageComponent {
  private api = inject(Api);
  private conv = inject(ConversationService);
  readonly droits = inject(Droits);

  /** Identifiant de la route documents/:id. */
  readonly id = input.required<string>();

  chargement = signal(true);
  erreur = signal('');
  doc = signal<DocumentComplet | null>(null);

  message = signal('');
  erreurAction = signal('');
  envoi = signal(false);
  /** Conversation où la demande de révision est partie. */
  revisionEnvoyee = signal<string | null>(null);

  fenetre = signal<'refus' | 'revision' | null>(null);
  texte = signal('');

  readonly etat = computed(() => { const d = this.doc(); return d ? etatAffiche(d) : ''; });
  readonly aValider = computed(() => { const d = this.doc(); return !!d && d.etat === 'en_revue' && !d.en_preparation; });
  readonly peutDecider = computed(() => this.droits.validerDocuments() && this.aValider() && this.doc()?.version != null);
  readonly peutReviser = computed(() => {
    const d = this.doc();
    return !!d && this.droits.validerDocuments() && !d.en_preparation && d.revisions_restantes > 0;
  });
  readonly enAttente = computed(() => this.aValider() && !this.droits.validerDocuments());
  readonly restantes = computed(() => {
    const n = this.doc()?.revisions_restantes ?? 0;
    return n > 1 ? `${n} révisions restantes ce mois-ci` : `${n} révision restante ce mois-ci`;
  });

  constructor() {
    effect(() => { this.charger(this.id()); });
  }

  async charger(id = this.id()) {
    this.chargement.set(true);
    this.erreur.set('');
    try {
      this.doc.set(await this.api.get<DocumentComplet>('/documents/' + id));
    } catch (e) {
      this.erreur.set(lireErreur(e).message);
    } finally {
      this.chargement.set(false);
    }
  }

  // ---------- Libellés ----------

  agent(code: string) {
    return this.conv.agent(code)?.libelle ?? code;
  }
  nature(d: DocumentComplet) {
    return NATURES_DOCUMENT[d.nature] ?? d.nature;
  }
  format(d: DocumentComplet) {
    return FORMATS_DOCUMENT[d.format] ?? d.format;
  }
  date(d: string) {
    return dateJour(d);
  }
  serie(b: BlocDocument & { type: 'graphique' }) {
    return SERIES[b.donnees] ?? '';
  }
  /** Libellé d'un nœud de schéma, à partir de son identifiant. */
  noeud(b: BlocDocument & { type: 'schema' }, id: string) {
    return b.noeuds.find(n => n.id === id)?.libelle ?? id;
  }
  paragraphes(texte: string) {
    return texte.split(/\n{2,}/).map(p => p.trim()).filter(Boolean);
  }

  // ---------- Décisions ----------

  async valider() {
    const d = this.doc();
    if (!d || d.version == null) return;
    await this.agir(() => this.api.post<DocumentComplet>(`/documents/${d.id}/validation`, { version: d.version }), 'Le document est validé.');
  }

  ouvrir(f: 'refus' | 'revision') {
    this.texte.set('');
    this.erreurAction.set('');
    this.fenetre.set(f);
  }

  @HostListener('document:keydown.escape') fermer() {
    if (!this.envoi()) this.fenetre.set(null);
  }

  async confirmer() {
    const d = this.doc();
    const texte = this.texte().trim();
    if (!d || texte.length < 3) return;
    if (this.fenetre() === 'refus') {
      if (d.version == null) return;
      await this.agir(() => this.api.post<DocumentComplet>(`/documents/${d.id}/refus`, { version: d.version, motif: texte }),
        'Le document est refusé.');
    } else {
      this.envoi.set(true);
      this.erreurAction.set('');
      try {
        const r = await this.api.post<{ conversation_id: string }>(`/documents/${d.id}/revisions`, { demande: texte });
        this.fenetre.set(null);
        this.revisionEnvoyee.set(r.conversation_id);
        this.message.set('Votre demande est envoyée.');
        this.doc.set({ ...d, revisions_restantes: Math.max(0, d.revisions_restantes - 1) });
      } catch (e) {
        this.erreurAction.set(lireErreur(e).message);
      } finally {
        this.envoi.set(false);
      }
    }
  }

  private async agir(appel: () => Promise<DocumentComplet>, reussite: string) {
    this.envoi.set(true);
    this.erreurAction.set('');
    this.message.set('');
    try {
      this.doc.set(await appel());
      this.fenetre.set(null);
      this.message.set(reussite);
    } catch (e) {
      this.erreurAction.set(lireErreur(e).message);
    } finally {
      this.envoi.set(false);
    }
  }

  async telecharger() {
    const d = this.doc();
    if (!d) return;
    // Fenêtre ouverte tout de suite : ouverte après l'attente, le navigateur la bloquerait.
    const w = window.open('', '_blank');
    this.erreurAction.set('');
    try {
      const { url } = await this.api.get<{ url: string }>(`/documents/${d.id}/telechargement`);
      if (w) { w.opener = null; w.location.href = url; } else { window.location.assign(url); }
    } catch (e) {
      w?.close();
      this.erreurAction.set(lireErreur(e).message);
    }
  }
}
