import { DatePipe, registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, lireErreur } from '../../../core/api/api';
import { ConversationService } from '../../../core/services/conversation.service';
import { PlanService } from '../../../core/services/plan.service';
import { ToastService } from '../../../core/services/toast.service';
import { EntetePageComponent } from '../../../shared/entete-page/entete-page.component';

// Dates en français (« mercredi 23 décembre »), pour cet écran.
registerLocaleData(localeFr);

type Frequence = 'quotidienne' | 'hebdomadaire' | 'mensuelle';
type TypeSujet = 'concurrent' | 'prix' | 'reglementation' | 'tendance' | 'avis';

interface Planning { frequence: Frequence; jour: number; actif: boolean; prochaine: string | null; derniere?: string | null }

interface Abonnement {
  id: string; agent: string; intitule: string; type_sujet: TypeSujet; entites: string[];
  pays: string; derniere_couverture: string | null; actif: boolean;
}

interface FicheBulletin { id: string; fait: string; source?: { url?: string; editeur?: string; titre?: string } }

interface Bulletin {
  id: string; id_veille: string; destinataire: string; cree_le: string; lu_le: string | null;
  livraison: { resume?: string; a_confirmer?: string[]; nouveaux_acteurs?: string[]; avertissements?: string[] };
  fiches: FicheBulletin[];
}

/** Agents qui ne s'abonnent pas : Sam fait la veille, le routeur ne répond jamais. */
const NON_ABONNABLES = new Set(['veille', 'routeur']);

export const JOURS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

export const TYPES: { code: TypeSujet; libelle: string }[] = [
  { code: 'concurrent', libelle: 'Concurrents' },
  { code: 'prix', libelle: 'Prix' },
  { code: 'reglementation', libelle: 'Réglementation' },
  { code: 'tendance', libelle: 'Tendances' },
  { code: 'avis', libelle: 'Avis clients' },
];

@Component({
  selector: 'app-veille-page',
  imports: [FormsModule, DatePipe, EntetePageComponent],
  templateUrl: './veille-page.component.html',
  styleUrl: './veille-page.component.scss'
})
export class VeillePageComponent {
  private api = inject(Api);
  private toast = inject(ToastService);
  conv = inject(ConversationService);
  plan = inject(PlanService);

  jours = JOURS;
  types = TYPES;
  frequences: { code: Frequence; libelle: string }[] = [
    { code: 'hebdomadaire', libelle: 'Chaque semaine' },
    { code: 'quotidienne', libelle: 'Chaque jour' },
    { code: 'mensuelle', libelle: 'Chaque mois' },
  ];

  onglet = signal<'suivi' | 'bulletins'>('suivi');
  chargement = signal(true);
  erreur = signal<string | null>(null);
  planning = signal<Planning | null>(null);
  abonnements = signal<Abonnement[]>([]);
  bulletins = signal<Bulletin[]>([]);
  enregistrement = signal(false);

  // Formulaire « Nouveau sujet suivi » (modale)
  formulaire = signal(false);
  envoi = signal(false);
  erreurFormulaire = signal<string | null>(null);
  nouveau = { agent: '', intitule: '', type_sujet: 'concurrent' as TypeSujet, entites: '', pays: '' };

  aRetirer = signal<Abonnement | null>(null);

  gratuite = computed(() => this.plan.plan() === 'free');
  agentsAbonnables = computed(() =>
    this.conv.agents().filter(a => !NON_ABONNABLES.has(a.code) && a.disponible && a.inclus_offre));
  actifs = computed(() => this.abonnements().filter(a => a.actif).length);
  nonLus = computed(() => this.bulletins().filter(b => !b.lu_le).length);
  pays = computed(() => [...new Set(this.abonnements().filter(a => a.actif).map(a => a.pays))]);

  /** Jours éclairés dans le semainier : tous pour la veille quotidienne, un seul sinon. */
  joursActifs = computed(() => {
    const p = this.planning();
    if (!p || !p.actif) return new Set<number>();
    return p.frequence === 'quotidienne' ? new Set([1, 2, 3, 4, 5, 6, 7]) : new Set([p.jour]);
  });

  constructor() {
    void this.charger();
  }

  async charger() {
    this.chargement.set(true);
    this.erreur.set(null);
    try {
      const [planning, abonnements, bulletins] = await Promise.all([
        this.api.get<Planning>('/veille/planning'),
        this.api.get<Abonnement[]>('/veille/abonnements'),
        this.api.get<Bulletin[]>('/veille/bulletins?limite=30'),
      ]);
      this.planning.set(planning);
      this.abonnements.set(abonnements);
      this.bulletins.set(bulletins);
    } catch (e) {
      this.erreur.set(lireErreur(e).message);
    } finally {
      this.chargement.set(false);
    }
  }

  // ---------- Planning ----------

  async changerPlanning(changement: Partial<Planning>) {
    const p = this.planning();
    if (!p || this.enregistrement()) return;
    const suivant = { ...p, ...changement };
    this.planning.set(suivant);
    this.enregistrement.set(true);
    try {
      this.planning.set(await this.api.put<Planning>('/veille/planning', {
        frequence: suivant.frequence, jour: suivant.jour, actif: suivant.actif,
      }));
      this.toast.show(suivant.actif ? 'Planning enregistré' : 'Veille automatique en pause');
    } catch (e) {
      this.planning.set(p);
      this.toast.show(lireErreur(e).message);
    } finally {
      this.enregistrement.set(false);
    }
  }

  choisirJour(jour: number) {
    const p = this.planning();
    if (!p || p.frequence === 'quotidienne' || (p.jour === jour && p.actif)) return;
    void this.changerPlanning({ jour, actif: true });
  }

  /** Phrase sous le semainier, en clair. */
  cadence(p: Planning): string {
    if (!p.actif) return 'Veille automatique en pause : Sam ne cherche que lorsqu’on le lui demande.';
    const jour = JOURS[p.jour - 1].toLowerCase();
    if (p.frequence === 'quotidienne') return 'Sam fait le tour de vos sujets chaque jour.';
    if (p.frequence === 'mensuelle') return `Sam fait le tour de vos sujets le premier ${jour} de chaque mois.`;
    return `Sam fait le tour de vos sujets chaque ${jour}.`;
  }

  // ---------- Abonnements ----------

  agent(code: string) {
    return this.conv.agent(code);
  }

  nomAgent(code: string) {
    return this.agent(code)?.prenom ?? code;
  }

  libelleType(code: string) {
    return TYPES.find(t => t.code === code)?.libelle ?? code;
  }

  ouvrirFormulaire() {
    this.nouveau = {
      agent: this.agentsAbonnables()[0]?.code ?? '',
      intitule: '', type_sujet: 'concurrent', entites: '',
      pays: this.abonnements()[0]?.pays ?? '',
    };
    this.erreurFormulaire.set(null);
    this.formulaire.set(true);
  }

  async creer() {
    const n = this.nouveau;
    const pays = n.pays.trim().toUpperCase();
    if (n.intitule.trim().length < 3) return this.erreurFormulaire.set('Décrivez le sujet en quelques mots.');
    if (!/^[A-Z]{2}$/.test(pays)) return this.erreurFormulaire.set('Pays : code à deux lettres, par exemple TN, CG ou FR.');
    this.envoi.set(true);
    this.erreurFormulaire.set(null);
    try {
      const cree = await this.api.post<Abonnement>('/veille/abonnements', {
        agent: n.agent, intitule: n.intitule.trim(), type_sujet: n.type_sujet, pays,
        entites: n.entites.split(',').map(x => x.trim()).filter(Boolean),
      });
      this.abonnements.update(liste => [...liste, cree]);
      this.formulaire.set(false);
      this.toast.show(`Sujet suivi pour ${this.nomAgent(cree.agent)}`);
    } catch (e) {
      this.erreurFormulaire.set(lireErreur(e).message);
    } finally {
      this.envoi.set(false);
    }
  }

  async basculer(a: Abonnement) {
    try {
      const maj = await this.api.patch<Abonnement>(`/veille/abonnements/${a.id}`, { actif: !a.actif });
      this.abonnements.update(liste => liste.map(x => x.id === a.id ? maj : x));
      this.toast.show(maj.actif ? 'Suivi repris' : 'Suivi en pause');
    } catch (e) {
      this.toast.show(lireErreur(e).message);
    }
  }

  async retirer() {
    const a = this.aRetirer();
    if (!a) return;
    try {
      await this.api.supprimer(`/veille/abonnements/${a.id}`);
      this.abonnements.update(liste => liste.filter(x => x.id !== a.id));
      this.toast.show('Sujet retiré');
    } catch (e) {
      this.toast.show(lireErreur(e).message);
    } finally {
      this.aRetirer.set(null);
    }
  }

  // ---------- Bulletins ----------

  aConfirmer(b: Bulletin, f: FicheBulletin) {
    return (b.livraison.a_confirmer ?? []).includes(f.id);
  }
}
