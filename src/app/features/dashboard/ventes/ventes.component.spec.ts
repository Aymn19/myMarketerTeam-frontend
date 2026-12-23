import { TestBed } from '@angular/core/testing';
import { ResumeVentes } from '../../../core/api/modeles';
import { ecart, VentesComponent } from './ventes.component';

const plat = (t: string) => t.replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ');

const RESUME: ResumeVentes = {
  devise: 'TND',
  periode: { debut: '2026-12-01', fin: '2026-12-23' },
  chiffre_affaires: 11200,
  chiffre_affaires_precedent: 10000,
  meilleurs_produits: [
    { nom: 'Caftan brodé', montant: 4200, quantite: 12 },
    { nom: 'Robe de soirée', montant: 2100, quantite: 7 },
  ],
  jours: [{ jour: 0, montant: 900 }, { jour: 5, montant: 3100 }, { jour: 4, montant: 2000 }],
  publications: [{ titre: 'Nouvelle collection', reseau: 'facebook', date: '2026-12-12', ventes_avant: 1000, ventes_apres: 1250 }],
};

describe('Mes ventes', () => {
  function ouvrir(etat: string, resume: ResumeVentes | null = null) {
    const f = TestBed.createComponent(VentesComponent);
    f.componentRef.setInput('etat', etat);
    f.componentRef.setInput('resume', resume);
    f.detectChanges();
    return f;
  }

  it('en préparation : présente les quatre blocs, sans aucun chiffre', () => {
    const f = ouvrir('preparation');
    const t = plat(f.nativeElement.textContent);
    expect(t).toContain('En préparation');
    for (const bloc of ['Chiffre d\'affaires du mois', 'Produits les plus vendus', 'Meilleurs jours', 'Effet des publications']) {
      expect(t).toContain(bloc);
    }
    expect(t).toContain('Vous pourrez importer votre fichier de ventes (Excel ou CSV)');
    expect(t).not.toMatch(/\d/);
  });

  it('avec des ventes : chiffre du mois, évolution écrite, produits, meilleur jour, publications', () => {
    const f = ouvrir('pret', RESUME);
    const t = plat(f.nativeElement.textContent);
    expect(t).toContain('11 200 TND');
    expect(t).toContain('+12 % par rapport au mois dernier (10 000 TND)');
    expect(t).toContain('Caftan brodé');
    expect(f.nativeElement.querySelectorAll('.barres li').length).toBe(2);
    expect((f.nativeElement.querySelector('.barre') as HTMLElement).style.width).toBe('100%');
    expect(t).toContain('Votre meilleur jour : samedi.');
    expect(f.nativeElement.querySelectorAll('.colonnes li').length).toBe(7);
    expect(f.nativeElement.querySelector('.colonnes li.max')!.textContent).toContain('Samedi');
    expect(t).toContain('Facebook · 12 décembre');
    expect(t).toContain('+25 %');
    expect(t).not.toContain('En préparation');
  });

  it('écart : arrondi, sans base nulle ou inconnue', () => {
    expect(ecart(1000, 1250)).toBe(25);
    expect(ecart(1000, 920)).toBe(-8);
    expect(ecart(0, 500)).toBeNull();
    expect(ecart(null, 500)).toBeNull();
    const c = ouvrir('pret', RESUME).componentInstance;
    expect(c.texteEcart(-8)).toBe('−8 %');
    expect(c.texteEcart(0)).toBe('stable');
  });

  it('vide et erreur : états de liste', () => {
    expect(plat(ouvrir('vide').nativeElement.textContent)).toContain('Aucune vente ce mois-ci');
    const f = TestBed.createComponent(VentesComponent);
    f.componentRef.setInput('etat', 'erreur');
    f.componentRef.setInput('erreur', 'Le serveur ne répond pas.');
    f.detectChanges();
    expect(plat(f.nativeElement.textContent)).toContain('Vos ventes n\'ont pas pu être chargées.');
  });
});
