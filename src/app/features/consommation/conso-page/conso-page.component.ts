import { Component } from '@angular/core';
import { EntetePageComponent } from '../../../shared/entete-page/entete-page.component';

interface Ressource {
  n: string;      // nom affiché
  used: number;   // quantité utilisée
  max: number;    // plafond
  fmt: string;    // texte affiché (ex. « 6 400 / 10 000 »)
  cap: string;    // légende sous la barre
  c: string;      // couleur de la barre
}

@Component({
  imports: [EntetePageComponent],
  selector: 'app-conso-page',
  templateUrl: './conso-page.component.html'
})
export class ConsoPageComponent {
  ressources: Ressource[] = [
    { n: 'Crédits IA', used: 6400, max: 10000, fmt: '6 400 / 10 000', cap: 'crédits utilisés', c: 'var(--brand)' },
    { n: 'Contenus générés', used: 148, max: 250, fmt: '148 / 250', cap: 'contenus ce mois-ci', c: 'var(--brand)' },
    { n: 'Campagnes actives', used: 8, max: 20, fmt: '8 / 20', cap: 'campagnes simultanées', c: '#00b4ff' },
    { n: 'E-mails envoyés', used: 9600, max: 10000, fmt: '9 600 / 10 000', cap: 'e-mails ce mois-ci', c: 'var(--warning)' },
    { n: 'Rapports générés', used: 18, max: 50, fmt: '18 / 50', cap: 'rapports ce mois-ci', c: 'var(--brand)' },
    { n: 'Stockage', used: 2.4, max: 10, fmt: '2,4 / 10 Go', cap: 'espace utilisé', c: '#00b4ff' },
  ];

  // Pourcentage utilisé, arrondi
  pct(r: Ressource) { return Math.round(r.used / r.max * 100); }
}