import { dateCourte, dateHeure, motEtat } from './libelles';

describe('Mots affichés pour les états', () => {
  it('traduit les valeurs du serveur', () => {
    expect(motEtat('publications', 'planifiee')).toEqual({ mot: 'Programmée', teinte: 'ok' });
    expect(motEtat('publications', 'echouee').mot).toBe('Échec');
    expect(motEtat('documents', 'en_revue').mot).toBe('À valider');
    expect(motEtat('controleMarque', 'bloquant').mot).toBe('Bloquant');
    expect(motEtat('collaborateurs', 'en_attente_confirmation').mot).toBe('Invitation envoyée');
    expect(motEtat('restaurationMode', 'non_prevue').mot).toBe('Non incluse dans votre offre');
  });

  it('n’affiche jamais une valeur technique inconnue', () => {
    expect(motEtat('publications', 'valeur_inattendue').mot).toBe('Inconnu');
    expect(motEtat('plans', null).mot).toBe('Inconnu');
  });
});

describe('Dates', () => {
  it('jamais au format ISO', () => {
    const d = '2026-12-22T14:05:00+01:00';
    expect(dateCourte(d)).not.toContain('2026-12');
    expect(dateHeure(d)).toMatch(/déc\..*\d{2}:\d{2}/);
  });

  it('vide ou illisible : rien', () => {
    expect(dateCourte(null)).toBe('');
    expect(dateCourte('pas une date')).toBe('');
  });
});
