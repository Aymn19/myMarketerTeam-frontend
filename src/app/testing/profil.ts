import { Profil } from '../core/api/modeles';

/** Profil de test : administrateur Premium avec tous les droits, à ajuster par champ. */
export function profil(p: Partial<Profil> = {}): Profil {
  return {
    id: 'u1', email: 'a@b.fr', nom: 'Nom', prenom: 'Prénom', telephone: '', offre_choisie: 'premium',
    role_systeme: 'administrateur_entreprise', organisation_id: 'o1', statut: 'actif', nom_organisation: 'Entreprise',
    pays_organisation: 'FR', titre: null,
    permissions: ['agents:lire', 'agents:utiliser', 'publications:valider', 'documents:valider', 'connaissances:modifier',
      'entreprise:modifier', 'sauvegardes:restaurer'],
    ...p,
  };
}
