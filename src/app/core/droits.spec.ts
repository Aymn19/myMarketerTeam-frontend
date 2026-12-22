import { TestBed } from '@angular/core/testing';
import { Session } from './api/session';
import { Droits } from './droits';
import { profil } from '../testing/profil';

describe('Droits', () => {
  let droits: Droits;
  let session: Session;
  beforeEach(() => {
    droits = TestBed.inject(Droits);
    session = TestBed.inject(Session);
  });

  it('administrateur : tous les gestes, rôle « Administrateur »', () => {
    session.profil.set(profil());
    expect(droits.administrateur()).toBe(true);
    expect(droits.ecrire()).toBe(true);
    expect(droits.restaurer()).toBe(true);
    expect(droits.libelleRole()).toBe('Administrateur');
    expect(droits.libelleOffre()).toBe('Premium');
  });

  it('lecteur : lit seulement, son titre est affiché', () => {
    session.profil.set(profil({ role_systeme: 'collaborateur', titre: 'lecteur', permissions: ['agents:lire'], offre_choisie: 'free' }));
    expect(droits.ecrire()).toBe(false);
    expect(droits.validerPublications()).toBe(false);
    expect(droits.administrateur()).toBe(false);
    expect(droits.libelleRole()).toBe('Lecteur');
    expect(droits.free()).toBe(true);
    expect(droits.libelleOffre()).toBe('Free');
  });

  it('analyste : écrit mais ne valide pas', () => {
    session.profil.set(profil({ role_systeme: 'collaborateur', titre: 'analyste', permissions: ['agents:lire', 'agents:utiliser'] }));
    expect(droits.ecrire()).toBe(true);
    expect(droits.validerPublications()).toBe(false);
    expect(droits.libelleRole()).toBe('Analyste');
  });

  it('sans profil : aucun droit, offre Free par défaut', () => {
    session.profil.set(null);
    expect(droits.ecrire()).toBe(false);
    expect(droits.offre()).toBe('free');
  });
});
