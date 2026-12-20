import { Component, computed, input } from '@angular/core';
import { EtudeMarche } from '../../../core/api/modeles';

const SOUS_AGENTS: Record<string, string> = {
  SA1: 'Cadrage',
  SA2: 'Environnement (PESTEL)',
  SA3: 'Taille du marché',
  SA4: 'Concurrence',
  SA5: 'Cibles et personas',
  SA6: 'Segmentation des clients',
  SA7: 'Guide d’entretien et questionnaire',
  SA8: 'Synthèse',
};

const STATUTS: Record<string, { mot: string; ton: 'ok' | 'warn' | 'bad' | '' }> = {
  termine: { mot: 'Terminé', ton: 'ok' },
  termine_avec_lacunes: { mot: 'Avec lacunes', ton: 'warn' },
  bloque: { mot: 'Bloqué', ton: 'bad' },
  hors_perimetre: { mot: 'Hors périmètre', ton: '' },
};

const NIVEAUX: Record<string, { mot: string; ton: 'ok' | 'warn' | 'bad' }> = {
  pret: { mot: 'Prête', ton: 'ok' },
  a_diffuser_avec_reserves: { mot: 'À diffuser avec réserves', ton: 'warn' },
  a_revoir: { mot: 'À revoir', ton: 'bad' },
};

/**
 * « Détail de l'étude » sous la réponse de Tom. Tous les textes de l'étude sont des données :
 * ils sont affichés comme du texte, jamais comme du HTML.
 */
@Component({
  selector: 'app-detail-etude',
  template: `
@let e = etude();
<details class="fold">
  <summary>
    Détail de l’étude
    @if (niveau(); as n) { <span class="badge" [class]="n.ton">{{ n.mot }}</span> }
  </summary>
  <div class="study-body">
    <p class="label">Marché : {{ e.marche }} · monnaie : {{ e.monnaie }} · offre {{ e.offre }}</p>
    @if (e.arret) { <p class="alert-warn" dir="auto">{{ e.arret }}</p> }
    @if (e.difficultes?.length) {
      <p class="alert-warn">Certaines parties ont été refusées trois fois : elles manquent à l’étude.</p>
    }

    @if (e.questions_client?.length) {
      <h4>Questions pour vous</h4>
      <ul class="plain">
        @for (q of e.questions_client ?? []; track $index) {
          <li>
            @if (q.bloquante) { <span class="badge bad">Bloquante</span> }
            <span dir="auto">{{ q.question }}</span>
            @if (q.raison) { <p class="muted" dir="auto">{{ q.raison }}</p> }
          </li>
        }
      </ul>
    }

    @if (marketSize(); as lignes) {
      @if (lignes.length) {
        <h4>Taille du marché</h4>
        <table class="table">
          <thead><tr><th scope="col">Scénario</th><th scope="col">TAM</th><th scope="col">SAM</th><th scope="col">SOM</th></tr></thead>
          <tbody>
            @for (l of lignes; track l.scenario) {
              <tr><th scope="row">{{ l.scenario }}</th><td>{{ amount(l.tam) }}</td><td>{{ amount(l.sam) }}</td><td>{{ amount(l.som) }}</td></tr>
            }
          </tbody>
        </table>
      }
    }

    @if (swot(); as grille) {
      @if (grille.length) {
        <h4>Forces, faiblesses, opportunités et menaces</h4>
        <div class="swot">
          @for (cell of grille; track cell.titre) {
            <section>
              <h5>{{ cell.titre }}</h5>
              <ul class="plain">
                @for (i of cell.items; track $index) { <li dir="auto">{{ i.enonce }}</li> }
              </ul>
            </section>
          }
        </div>
      }
    }

    <h4>Travaux de l’équipe</h4>
    <ul class="plain parts">
      @for (p of parts(); track p.code) {
        <li>
          <div class="part-head">
            <span>{{ sousAgents[p.code] }}</span>
            @if (statut(p.sortie.statut); as s) { <span class="badge" [class]="s.ton">{{ s.mot }}</span> }
          </div>
          @if (p.code === 'SA6' && p.sortie.statut === 'bloque') {
            <p class="muted">Disponible avec le module d’analyse des données.</p>
          }
          @for (l of p.sortie.lacunes ?? []; track $index) { <p class="muted" dir="auto">{{ l.description }}</p> }
        </li>
      }
    </ul>
  </div>
</details>
  `,
  styleUrl: './detail-etude.scss',
})
export class DetailEtude {
  etude = input.required<EtudeMarche>();
  readonly sousAgents = SOUS_AGENTS;
  readonly statutsEtude = STATUTS;
  readonly niveauxEtude = NIVEAUX;

  niveau = computed(() => NIVEAUX[this.etude().niveau ?? ''] ?? null);

  parts = computed(() => {
    const e = this.etude();
    return Object.keys(SOUS_AGENTS).filter(code => e.sorties?.[code]).map(code => ({ code, sortie: e.sorties[code] }));
  });

  /** TAM, SAM et SOM des trois scénarios, calculés par la plateforme. */
  marketSize = computed(() => {
    const sa3 = this.etude().sorties?.['SA3']?.resultat as { calcul?: { resultats?: Record<string, Record<string, number>> } } | null;
    const r = sa3?.calcul?.resultats;
    if (!r) return [];
    return (['pessimiste', 'realiste', 'optimiste'] as const).filter(s => r[s]).map(s => ({
      scenario: s === 'realiste' ? 'Réaliste' : s === 'pessimiste' ? 'Pessimiste' : 'Optimiste',
      tam: r[s]['tam'], sam: r[s]['sam'], som: r[s]['som'],
    }));
  });

  swot = computed(() => {
    const sa8 = this.etude().sorties?.['SA8']?.resultat as { swot?: Record<string, { enonce: string }[]> } | null;
    const s = sa8?.swot;
    if (!s) return [];
    return [
      { titre: 'Forces', items: s['forces'] ?? [] },
      { titre: 'Faiblesses', items: s['faiblesses'] ?? [] },
      { titre: 'Opportunités', items: s['opportunites'] ?? [] },
      { titre: 'Menaces', items: s['menaces'] ?? [] },
    ];
  });

  statut(code: string) {
    return STATUTS[code] ?? null;
  }

  amount(n: number) {
    return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(n)} ${this.etude().monnaie}`;
  }
}
