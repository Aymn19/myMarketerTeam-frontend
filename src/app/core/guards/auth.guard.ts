// Gardes de navigation : la logique vit dans la session (core/api/session.ts).
export { connexionRequise as authGuard, deconnexionRequise as guestGuard } from '../api/session';
