import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, lireErreur } from '../../core/api/api';
import { AgentCatalogue, MembreEquipe, Offre, VueEquipe } from '../../core/api/modeles';
import { ADRESSE_OFFRES, Droits, LIBELLES_OFFRE } from '../../core/droits';
import { BadgeEtatComponent } from '../../shared/badge-etat/badge-etat.component';
import { EntetePageComponent } from '../../shared/entete-page/entete-page.component';
import { EtatListeComponent } from '../../shared/etat-liste/etat-liste.component';
import { IconeComponent } from '../../shared/icone/icone.component';

/**
 * Présentation de chaque agent : nom, image (charte 11.6), phrase courte et ordre d'affichage.
 * Le `libelle` et le `role` du serveur citent des modèles ou des fournisseurs ; ils ne servent qu'en secours.
 */
export const FICHES_AGENTS: Record<string, { nom: string; icone: string; phrase: string }> = {
  superviseur: { nom: 'Superviseur', icone: 'agent-superviseur', phrase: 'Répartit le travail et répond à vos questions.' },
  marketing: { nom: 'Marketing et communication', icone: 'agent-marketing-communication', phrase: 'Prépare vos publications et vos messages.' },
  images: { nom: "Génération d'images", icone: 'agent-images', phrase: 'Crée et retouche vos visuels.' },
  descripteur_images: { nom: 'Description des photos', icone: 'agent-description-photos', phrase: 'Lit vos photos pour bien les utiliser.' },
  stratege: { nom: 'Stratège local', icone: 'agent-stratege-local', phrase: 'Construit votre stratégie pour votre ville.' },
  etude: { nom: 'Étude de marché', icone: 'agent-etude-relation-client', phrase: 'Étudie vos clients et vos concurrents.' },
  contre_expertise: { nom: 'Contre-expertise', icone: 'agent-contre-expertise', phrase: 'Vérifie la solidité des stratégies.' },
  veille: { nom: 'Veille', icone: 'agent-veille', phrase: 'Surveille vos concurrents et votre marché.' },
  coordinateur: { nom: 'Coordinateur terrain', icone: 'agent-coordinateur-terrain', phrase: 'Suit les actions menées sur le terrain.' },
  relationnel: { nom: 'Marketing relationnel', icone: 'agent-marketing-relationnel', phrase: 'Garde le lien avec vos clients.' },
  video: { nom: 'Génération de vidéos', icone: 'agent-videos', phrase: 'Crée des vidéos courtes.' },
  experience_client: { nom: 'Expérience client', icone: 'agent-experience-client', phrase: 'Analyse ce que vivent vos clients.' },
  strategie_affaires: { nom: "Stratège d'affaires", icone: 'agent-stratege-affaires', phrase: 'Aide à faire grandir votre activité.' },
};
const ORDRE = Object.keys(FICHES_AGENTS);

/**
 * Offre qui débloque un agent hors offre. Aucun champ du serveur ne le dit (question 14 de
 * PAGES_ET_CHAMPS) : liste fixe du document backend 1, section 5.
 */
const RESERVES_PREMIUM = new Set(['coordinateur', 'experience_client', 'strategie_affaires']);

export type StatutAgent = 'actif' | 'hors_offre' | 'bientot';

export interface CarteAgent {
  code: string;
  nom: string;
  phrase: string;
  icone: string;
  statut: StatutAgent;
  /** « Standard » ou « Premium », pour un agent hors offre. */
  offre: string;
  prenom: string | null;
}

/** Statut lu dans /equipe : `raison` n'est jamais affichée telle quelle. */
export function statutAgent(m: MembreEquipe): StatutAgent {
  if (m.disponible) return 'actif';
  return (m.raison ?? '').startsWith('hors offre') ? 'hors_offre' : 'bientot';
}

/** Offre à prendre pour un agent hors offre. */
export function offreRequise(code: string, offre: Offre): Offre {
  return offre === 'standard' || RESERVES_PREMIUM.has(code) ? 'premium' : 'standard';
}

/**
 * Agents (Paramètres) : tous les agents de l'équipe, rangés en Actifs, Non inclus dans votre
 * offre et Bientôt disponibles. Le statut vient de GET /equipe (pas de `inclus_offre`, qui ne
 * tient compte que de la liste Free) ; le nom et le titre, de GET /agents. Lecture seule.
 */
@Component({
  selector: 'app-agents-page',
  imports: [NgTemplateOutlet, RouterLink, BadgeEtatComponent, EntetePageComponent, EtatListeComponent, IconeComponent],
  templateUrl: './agents-page.component.html',
  styleUrl: './agents-page.component.scss',
})
export class AgentsPageComponent {
  private api = inject(Api);
  readonly droits = inject(Droits);
  readonly adresseOffres = ADRESSE_OFFRES;

  etat = signal<'chargement' | 'erreur' | 'pret'>('chargement');
  erreur = signal('');
  cartes = signal<CarteAgent[]>([]);

  readonly actifs = computed(() => this.cartes().filter(c => c.statut === 'actif'));
  readonly horsOffre = computed(() => this.cartes().filter(c => c.statut === 'hors_offre'));
  readonly bientot = computed(() => this.cartes().filter(c => c.statut === 'bientot'));

  /** « 8 agents actifs, 3 réservés au Premium, 2 bientôt disponibles » */
  readonly resume = computed(() => {
    const n = (x: number, un: string, plusieurs: string) => `${x} ${x > 1 ? plusieurs : un}`;
    const parties = [n(this.actifs().length, 'agent actif', 'agents actifs')];
    const hors = this.horsOffre();
    const standard = hors.filter(c => c.offre === 'Standard').length;
    const premium = hors.length - standard;
    if (standard) parties.push(`${standard} disponible${standard > 1 ? 's' : ''} en Standard`);
    if (premium) parties.push(`${premium} réservé${premium > 1 ? 's' : ''} au Premium`);
    if (this.bientot().length) parties.push(n(this.bientot().length, 'bientôt disponible', 'bientôt disponibles'));
    return parties.join(', ');
  });

  constructor() {
    void this.charger();
  }

  async charger() {
    this.etat.set('chargement');
    try {
      const [equipe, catalogue] = await Promise.all([
        this.api.get<VueEquipe>('/equipe'),
        this.api.get<AgentCatalogue[]>('/agents').catch(() => [] as AgentCatalogue[]),
      ]);
      const offre = this.droits.offre();
      const cartes = equipe.agents
        .filter(m => m.agent !== 'routeur')
        .map(m => {
          const c = catalogue.find(x => x.code === m.agent);
          const fiche = FICHES_AGENTS[m.agent];
          const prenom = c?.prenom || m.prenom || null;
          const libelle = fiche?.nom || c?.libelle || m.role.split(':')[0].trim();
          return {
            code: m.agent,
            nom: prenom ? `${prenom}, ${libelle.toLowerCase()}` : libelle,
            phrase: fiche?.phrase ?? (m.role.split(':').slice(1).join(':').trim() || m.role),
            icone: fiche?.icone ?? 'module-equipe-ia',
            statut: statutAgent(m),
            offre: LIBELLES_OFFRE[offreRequise(m.agent, offre)],
            prenom,
          } satisfies CarteAgent;
        })
        .sort((a, b) => rang(a.code) - rang(b.code));
      this.cartes.set(cartes);
      this.etat.set('pret');
    } catch (e) {
      this.erreur.set(lireErreur(e).message);
      this.etat.set('erreur');
    }
  }
}

function rang(code: string) {
  const i = ORDRE.indexOf(code);
  return i < 0 ? ORDRE.length : i;
}
