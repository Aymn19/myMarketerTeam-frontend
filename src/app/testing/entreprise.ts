import { CharteLogo, Collaborateur, CreationCharte, FicheEntreprise, TitreCollaborateur } from '../core/api/modeles';

/** Fiche d'entreprise de test, à ajuster par champ. */
export function fiche(p: Partial<FicheEntreprise> = {}): FicheEntreprise {
  return {
    nom: 'Atelier', raison_sociale: 'Atelier SARL', forme_juridique: 'SARL', secteur: 'Commerce de détail',
    taille: '1 à 9 salariés', matricule: null, description: 'Cartes d’invitation.', fuseau_horaire: 'Africa/Brazzaville',
    devise: 'XAF', adresse: '12 rue A', complement_adresse: null, code_postal: null, ville: 'Brazzaville', pays: 'CG',
    telephone: '+242 06 000 00 00', email: 'contact@atelier.cg', site_web: null, page_facebook: null, linkedin: null,
    instagram: null, autres_reseaux: [], vision: null, valeurs: null, objectifs: null, mots_interdits: null,
    ...p,
  };
}

/** Création guidée de test (étape « charte_v1 »), à ajuster par champ. */
export function creation(p: Partial<CreationCharte> = {}): CreationCharte {
  return {
    id: 'c1', conversation_id: 'conv1', etat: 'charte_v1', etape: 'charte_v1', tour: 3, au_travail: false, attente: null,
    erreur: null, questions: null, logo_id: null, revisions_restantes: 5, corrections_restantes: 3,
    actions: ['continuer', 'corriger_charte', 'deposer_logo', 'abandonner'],
    versions: [{
      numero: 1, etape: 'v1', statut: 'brouillon', url: null,
      contenu: {
        nom_exact: 'Atelier',
        couleurs: [{ role: 'principale', nom: 'Principale', hexa: '#1F6F5C', usage: '' }, { role: 'appui', nom: 'Appui', hexa: '#F2B84B', usage: '' }],
        typographies: { titres: { famille: 'Montserrat', graisses: [600], usage: '' }, texte: { famille: 'Inter', graisses: [400], usage: '' } },
        ton: { adjectifs: ['Chaleureux', 'simple'], a_faire: ['On vouvoie.'], a_eviter: [], exemples: [] },
        regles_usage: { couleurs: [], typographies: [], images: [] }, justification: '', logo: null,
      },
    }],
    logos: [],
    ...p,
  };
}

export function charteLogo(c: CreationCharte | null, p: Partial<CharteLogo> = {}): CharteLogo {
  return { possible: c === null, raison: null, peut_agir: true, creation: c, ...p };
}

export function collaborateur(p: Partial<Collaborateur> = {}): Collaborateur {
  return { id: 'k1', prenom: 'Prisca', nom: 'Exemple', email: 'prisca@exemple.com', role_systeme: 'collaborateur',
    titre: 'analyste', statut: 'actif', cree_le: '2026-12-04T10:00:00Z', ...p };
}

export const TITRES: TitreCollaborateur[] = [
  { code: 'responsable_marketing', libelle: 'Responsable marketing', permissions: [{ code: 'publications:valider', libelle: 'Valider les publications' }] },
  { code: 'analyste', libelle: 'Analyste', permissions: [{ code: 'agents:utiliser', libelle: 'Écrire aux agents' }] },
  { code: 'lecteur', libelle: 'Lecteur', permissions: [{ code: 'agents:lire', libelle: 'Lire les échanges' }] },
];
