/**
 * Lien vers l'ancienne interface (myMarketerTeam-backend/frontend), servie en HTTPS sur le
 * port standard du même hôte. Elle couvre les écrans pas encore repris ici (inscription,
 * questionnaire d'accueil, publications…).
 */
export function interfaceComplete(chemin = '/') {
  return `https://${location.hostname}${chemin}`;
}
