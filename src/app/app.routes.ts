import { inject } from '@angular/core';
import { RedirectFunction, Router, Routes, UrlMatcher, UrlSegment } from '@angular/router';
import { authGuard, guestGuard } from './core/guards/auth.guard';
import { accueilRequis, organisationAbsente, organisationRequise } from './core/api/session';
import { AuthLayoutComponent } from './features/auth/auth-layout/auth-layout.component';
import { ShellComponent } from './layout/shell/shell.component';

/**
 * « conversation » et « conversation/:id » dans une seule route : la page n'est pas recréée
 * quand une nouvelle conversation reçoit son identifiant (envoi de fichier, enregistrement
 * vocal en cours…).
 */
export const conversationMatcher: UrlMatcher = (segments: UrlSegment[]) => {
  if (segments[0]?.path !== 'conversation' || segments.length > 2) return null;
  const posParams: Record<string, UrlSegment> = {};
  if (segments[1]) posParams['id'] = segments[1];
  return { consumed: segments, posParams };
};

/** Ancienne adresse /publications/reseaux → /reseaux, en gardant le résultat du retour (?facebook=…). */
export const versReseaux: RedirectFunction = ({ queryParams }) =>
  inject(Router).createUrlTree(['/reseaux'], { queryParams });

export const routes: Routes = [
  {
    path: 'connexion',
    component: AuthLayoutComponent,
    canActivate: [guestGuard],
    children: [
      { path: '', title: 'Connexion',
        loadComponent: () => import('./features/auth/login/login.component').then(m => m.LoginComponent) },
    ]
  },
  {
    path: 'inscription',
    component: AuthLayoutComponent,
    canActivate: [guestGuard],
    children: [
      { path: '', title: 'Créer un compte',
        loadComponent: () => import('./features/auth/register/register.component').then(m => m.RegisterComponent) },
    ]
  },
  {
    path: 'mot-de-passe-oublie',
    component: AuthLayoutComponent,
    canActivate: [guestGuard],
    children: [
      { path: '', title: 'Mot de passe oublié',
        loadComponent: () => import('./features/auth/forgot/forgot.component').then(m => m.ForgotComponent) },
    ]
  },
  // Liens reçus par e-mail (adresses écrites par le serveur, MMT_URL_PUBLIQUE + chemin) :
  // ouverts connecté ou non, d'où l'absence de garde. Un parent par chemin, jamais un
  // parent à chemin vide : il capterait aussi « / » et afficherait un cadre vide.
  // Lien d'inscription : confirme l'adresse et fait choisir le mot de passe.
  { path: 'confirmer-email', component: AuthLayoutComponent, children: [
      { path: '', title: 'Activer votre compte', data: { mode: 'inscription' },
        loadComponent: () => import('./features/auth/activation/activation.component').then(m => m.ActivationComponent) },
  ] },
  { path: 'confirmer-nouvel-email', component: AuthLayoutComponent, children: [
      { path: '', title: 'Confirmation',
        loadComponent: () => import('./features/auth/lien/lien.component').then(m => m.LienComponent) },
  ] },
  { path: 'reinitialiser-mot-de-passe', component: AuthLayoutComponent, children: [
      { path: '', title: 'Nouveau mot de passe',
        loadComponent: () => import('./features/auth/reset/reset.component').then(m => m.ResetComponent) },
  ] },
  { path: 'activer-compte', component: AuthLayoutComponent, children: [
      { path: '', title: 'Activer votre compte', data: { mode: 'invitation' },
        loadComponent: () => import('./features/auth/activation/activation.component').then(m => m.ActivationComponent) },
  ] },
  { path: 'organisation', title: 'Votre organisation', canActivate: [authGuard, organisationAbsente],
    loadComponent: () => import('./features/organisation/organisation-page.component').then(m => m.OrganisationPageComponent) },
  {
    path: '',
    component: ShellComponent,
    canActivate: [authGuard, organisationRequise],
    canActivateChild: [accueilRequis],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'conversation' },
      // Questionnaire d'accueil : dans le cadre de l'application, avec le menu ; imposé par accueilRequis.
      { path: 'questionnaire', title: 'Questionnaire d’accueil',
        loadComponent: () => import('./features/questionnaire/questionnaire-page.component').then(m => m.QuestionnairePageComponent) },
      { matcher: conversationMatcher, title: 'Conversation',
        loadComponent: () => import('./features/conversation/conversation-page/conversation-page').then(m => m.ConversationPage) },
      { path: 'veille', title: 'Veille',
        loadComponent: () => import('./features/veille/veille-page/veille-page.component').then(m => m.VeillePageComponent) },
      { path: 'identite', title: 'Identité de marque',
        loadComponent: () => import('./features/identite/identite-page/identite-page.component').then(m => m.IdentitePageComponent) },
      { path: 'identite/charte-logo', title: 'Logo et charte',
        loadComponent: () => import('./features/identite/charte-logo/charte-logo-page.component').then(m => m.CharteLogoPageComponent) },
      { path: 'agents', title: 'Agents',
        loadComponent: () => import('./features/agents/agents-page.component').then(m => m.AgentsPageComponent) },
      { path: 'collaborateurs', title: 'Collaborateurs',
        loadComponent: () => import('./features/collaborateurs/collab-page/collab-page.component').then(m => m.CollabPageComponent) },
      { path: 'consommation', title: 'Consommation',
        loadComponent: () => import('./features/consommation/conso-page/conso-page.component').then(m => m.ConsoPageComponent) },
      { path: 'restauration', title: 'Restauration',
        loadComponent: () => import('./features/restauration/resto-page/resto-page.component').then(m => m.RestoPageComponent) },
      { path: 'contact', title: 'Contact plateforme',
        loadComponent: () => import('./features/contact/contact-page/contact-page.component').then(m => m.ContactPageComponent) },
      { path: 'plans-terrain', title: 'Plans terrain',
        loadComponent: () => import('./features/plans/plans-page/plans-page.component').then(m => m.PlansPageComponent) },
      { path: 'connaissances', title: 'Base de connaissances',
        loadComponent: () => import('./features/connaissances/connaissances-page/connaissances-page.component').then(m => m.ConnaissancesPageComponent) },
      { path: 'compte', title: 'Mon compte',
        loadComponent: () => import('./features/compte/compte-page.component').then(m => m.ComptePageComponent) },
      { path: 'preferences', title: 'Préférences',
        loadComponent: () => import('./features/preferences/preferences-page.component').then(m => m.PreferencesPageComponent) },
      { path: 'documents', title: 'Documents',
        loadComponent: () => import('./features/documents/documents-page/documents-page.component').then(m => m.DocumentsPageComponent) },
      { path: 'documents/:id', title: 'Document',
        loadComponent: () => import('./features/documents/document-page/document-page.component').then(m => m.DocumentPageComponent) },
      // Publications : les pages pleines d'abord, puis le cadre à onglets, puis le détail
      // (« creneaux » et « reseaux » ne doivent pas être pris pour un identifiant).
      { path: 'publications/nouvelle', title: 'Créer une publication',
        loadComponent: () => import('./features/publications/formulaire/publication-form.component').then(m => m.PublicationFormComponent) },
      { path: 'publications/:id/modifier', title: 'Modifier la publication',
        loadComponent: () => import('./features/publications/formulaire/publication-form.component').then(m => m.PublicationFormComponent) },
      { path: 'publications',
        loadComponent: () => import('./features/publications/cadre/publications-cadre.component').then(m => m.PublicationsCadreComponent),
        children: [
          { path: '', pathMatch: 'full', title: 'Publications',
            loadComponent: () => import('./features/publications/calendrier/calendrier.component').then(m => m.CalendrierComponent) },
          { path: 'creneaux', title: 'Créneaux de publication',
            loadComponent: () => import('./features/publications/creneaux/creneaux.component').then(m => m.CreneauxComponent) },
          // Ancienne adresse de l'onglet : la page a maintenant sa propre entrée de menu.
          { path: 'reseaux', redirectTo: versReseaux },
        ] },
      { path: 'publications/:id', title: 'Publication',
        loadComponent: () => import('./features/publications/publication/publication-page.component').then(m => m.PublicationPageComponent) },
      // Réseaux sociaux ; aussi l'adresse de retour de Facebook et TikTok après la connexion,
      // et celle des alertes par e-mail (/reseaux?facebook=…).
      { path: 'reseaux', title: 'Réseaux sociaux',
        loadComponent: () => import('./features/reseaux/reseaux.component').then(m => m.ReseauxComponent) },
      { path: 'dashboard', title: 'Tableau de bord',
        loadComponent: () => import('./features/dashboard/dashboard-page/dashboard-page.component').then(m => m.DashboardPageComponent) },
    ]
  },
  { path: '**', redirectTo: '' }
];