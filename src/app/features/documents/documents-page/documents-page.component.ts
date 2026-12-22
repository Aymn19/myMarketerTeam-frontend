import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, lireErreur } from '../../../core/api/api';
import { DocumentVue, ListeDocuments, QuotaDocuments } from '../../../core/api/modeles';
import { ADRESSE_OFFRES, Droits, LIBELLES_OFFRE } from '../../../core/droits';
import { dateCourte, FORMATS_DOCUMENT, NATURES_DOCUMENT } from '../../../core/libelles';
import { ConversationService } from '../../../core/services/conversation.service';
import { BadgeEtatComponent } from '../../../shared/badge-etat/badge-etat.component';
import { EntetePageComponent } from '../../../shared/entete-page/entete-page.component';
import { EtatListeComponent } from '../../../shared/etat-liste/etat-liste.component';
import { IconeComponent } from '../../../shared/icone/icone.component';

/** État montré d'un document : la préparation et l'échec passent avant l'état de décision. */
export function etatAffiche(d: Pick<DocumentVue, 'etat' | 'en_preparation' | 'erreur'>): string {
  if (d.en_preparation) return 'en_preparation';
  if (d.erreur) return 'erreur';
  return d.etat;
}

const FILTRES: { valeur: string; nom: string }[] = [
  { valeur: '', nom: 'Tous' },
  { valeur: 'en_preparation', nom: 'En préparation' },
  { valeur: 'brouillon', nom: 'Brouillon' },
  { valeur: 'en_revue', nom: 'À valider' },
  { valeur: 'valide', nom: 'Validé' },
  { valeur: 'refuse', nom: 'Refusé' },
  { valeur: 'erreur', nom: 'En erreur' },
];

/** Documents : études, stratégies et rapports (GET /documents), quota de PDF du mois. */
@Component({
  selector: 'app-documents-page',
  imports: [RouterLink, BadgeEtatComponent, EntetePageComponent, EtatListeComponent, IconeComponent],
  templateUrl: './documents-page.component.html',
  styleUrl: './documents-page.component.scss',
})
export class DocumentsPageComponent {
  private api = inject(Api);
  private conv = inject(ConversationService);
  readonly droits = inject(Droits);
  readonly adresseOffres = ADRESSE_OFFRES;
  readonly filtres = FILTRES;
  readonly date = dateCourte;

  chargement = signal(true);
  erreur = signal('');
  documents = signal<DocumentVue[]>([]);
  quota = signal<QuotaDocuments | null>(null);
  filtre = signal('');

  readonly visibles = computed(() => {
    const f = this.filtre();
    return f ? this.documents().filter(d => etatAffiche(d) === f) : this.documents();
  });

  /** Bandeau du quota : texte (Free), compteur (Standard), rien sans limite (Premium). */
  readonly bandeau = computed<'texte' | 'compteur' | null>(() => {
    const q = this.quota();
    if (!q || q.limite === null) return null;
    return q.limite === 0 ? 'texte' : 'compteur';
  });
  readonly epuise = computed(() => {
    const q = this.quota();
    return !!q && q.limite !== null && q.limite > 0 && q.utilises >= q.limite;
  });
  readonly largeur = computed(() => {
    const q = this.quota();
    if (!q?.limite) return 0;
    return Math.min(100, Math.round((q.utilises / q.limite) * 100));
  });
  readonly offreSuperieure = computed(() => {
    const o = this.quota()?.offre_superieure;
    return o ? (LIBELLES_OFFRE as Record<string, string>)[o] ?? o : '';
  });

  constructor() {
    this.charger();
  }

  async charger() {
    this.chargement.set(true);
    this.erreur.set('');
    try {
      const r = await this.api.get<ListeDocuments>('/documents');
      this.documents.set(r.documents);
      this.quota.set(r.quota);
    } catch (e) {
      this.erreur.set(lireErreur(e).message);
    } finally {
      this.chargement.set(false);
    }
  }

  etat(d: DocumentVue) {
    return etatAffiche(d);
  }
  /** Ligne rouge sous le titre : motif du refus ou raison de l'échec. */
  note(d: DocumentVue) {
    if (d.erreur && !d.en_preparation) return d.erreur;
    if (d.etat === 'refuse' && d.motif_refus) return 'Motif : ' + d.motif_refus;
    return '';
  }
  nature(d: DocumentVue) {
    return NATURES_DOCUMENT[d.nature] ?? d.nature;
  }
  format(d: DocumentVue) {
    return FORMATS_DOCUMENT[d.format] ?? d.format;
  }
  agent(d: DocumentVue) {
    return this.conv.agent(d.agent)?.libelle ?? d.agent;
  }
}
