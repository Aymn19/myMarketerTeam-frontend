import { Publication } from '../core/api/modeles';

/** Publication de test : Facebook, photo, à valider, demain à 10:00. */
export function publication(p: Partial<Publication> = {}): Publication {
  const demain = new Date();
  demain.setDate(demain.getDate() + 1);
  demain.setHours(10, 0, 0, 0);
  return {
    id: 'p1', reseau: 'facebook', texte: 'Texte de la publication', media_id: 'm1', media_type: 'photo',
    media_lien: '', duree_s: null,
    reglages: { confidentialite: 'PUBLIC_PAGE', commentaires_fermes: false, duo_ferme: false, collage_ferme: false,
      contenu_de_marque: false, promotion_propre: false, genere_par_ia: false, couverture_ms: null },
    etat: 'a_valider', origine: 'agent', prevue_le: demain.toISOString(), reprogrammee: false, consentement: false,
    valide_le: null, motif_refus: null, ids_publics: [], publiee_le: null, erreur: null, urgente: false,
    controle_marque: { resultat: 'conforme', motifs: [], texte_image: null },
    ...p,
  };
}

export const OFFRE_PREMIUM = { offre: 'premium', agents: null, jetons_par_mois: null, jetons_utilises: 0,
  publications_par_semaine: null, plateformes_sociales: ['facebook', 'tiktok'] };
export const OFFRE_FREE = { offre: 'free', agents: null, jetons_par_mois: 300000, jetons_utilises: 0,
  publications_par_semaine: 1, plateformes_sociales: ['facebook'] };
