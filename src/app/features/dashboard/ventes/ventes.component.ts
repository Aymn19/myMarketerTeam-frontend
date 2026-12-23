import { Component, computed, input, output } from '@angular/core';
import { ResumeVentes } from '../../../core/api/modeles';
import { RESEAUX } from '../../../core/libelles';
import { EtatListeComponent } from '../../../shared/etat-liste/etat-liste.component';
import { IconeComponent } from '../../../shared/icone/icone.component';

/**
 * - preparation : aucune route ne donne encore les ventes (module BI du serveur en attente) :
 *   la section présente ce qu'elle montrera, sans aucun chiffre ;
 * - chargement, erreur, vide, pret : états ordinaires, une fois la route branchée.
 */
export type EtatVentes = 'preparation' | 'chargement' | 'erreur' | 'vide' | 'pret';

export const JOURS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

/** Écart en % arrondi (null si la base est nulle ou inconnue). */
export function ecart(avant: number | null | undefined, apres: number): number | null {
  if (avant === null || avant === undefined || avant <= 0) return null;
  return Math.round((100 * (apres - avant)) / avant);
}

/**
 * « Mes ventes », dans le tableau de bord : chiffre d'affaires du mois, produits les plus
 * vendus, meilleurs jours, effet des publications. Une seule série par graphique : une
 * couleur, la valeur écrite à côté de chaque barre, pas de légende.
 */
@Component({
  selector: 'app-ventes',
  imports: [EtatListeComponent, IconeComponent],
  templateUrl: './ventes.component.html',
  styleUrl: './ventes.component.scss',
})
export class VentesComponent {
  readonly etat = input<EtatVentes>('preparation');
  readonly resume = input<ResumeVentes | null>(null);
  readonly erreur = input('');
  readonly reessayer = output<void>();

  readonly jours = JOURS;

  readonly evolution = computed(() => {
    const r = this.resume();
    return r ? ecart(r.chiffre_affaires_precedent, r.chiffre_affaires) : null;
  });

  readonly produitMax = computed(() => Math.max(0, ...(this.resume()?.meilleurs_produits ?? []).map(p => p.montant)));

  /** Les 7 jours, dans l'ordre, même ceux sans vente. */
  readonly semaine = computed(() => {
    const parJour = new Map((this.resume()?.jours ?? []).map(j => [j.jour, j.montant]));
    return JOURS.map((nom, i) => ({ nom, court: nom.slice(0, 3), montant: parJour.get(i) ?? 0 }));
  });
  readonly jourMax = computed(() => Math.max(0, ...this.semaine().map(j => j.montant)));
  readonly meilleurJour = computed(() => {
    const max = this.jourMax();
    return max > 0 ? this.semaine().find(j => j.montant === max)!.nom : null;
  });

  montant(n: number) {
    const devise = this.resume()?.devise || 'EUR';
    try {
      return n.toLocaleString('fr-FR', { style: 'currency', currency: devise, maximumFractionDigits: 0 });
    } catch {
      return n.toLocaleString('fr-FR') + ' ' + devise;
    }
  }

  part(n: number, max: number) {
    return max > 0 ? Math.max(2, Math.round((100 * n) / max)) : 0;
  }

  ecart(avant: number, apres: number) {
    return ecart(avant, apres);
  }

  /** « +12 % », « −8 % », « stable » : le sens est écrit, jamais porté par la seule couleur. */
  texteEcart(e: number | null) {
    if (e === null) return '';
    if (e === 0) return 'stable';
    return (e > 0 ? '+' : '−') + Math.abs(e) + ' %';
  }

  reseau(r: string) {
    return RESEAUX[r] ?? r;
  }

  date(iso: string) {
    return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  }

  mois() {
    const r = this.resume();
    return r ? new Date(r.periode.debut).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }) : '';
  }
}
