import { Routes, UrlMatcher, UrlSegment } from '@angular/router';
import { authGuard, guestGuard } from './core/guards/auth.guard';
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
  {
    path: '',
    component: ShellComponent,
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'conversation' },
      { matcher: conversationMatcher, title: 'Conversation',
        loadComponent: () => import('./features/conversation/conversation-page/conversation-page').then(m => m.ConversationPage) },
      { path: 'veille', title: 'Veille',
        loadComponent: () => import('./features/veille/veille-page/veille-page.component').then(m => m.VeillePageComponent) },
      { path: 'identite', title: 'Identité de marque',
        loadComponent: () => import('./features/identite/identite-page/identite-page.component').then(m => m.IdentitePageComponent) },
      { path: 'collaborateurs', title: 'Collaborateurs',
        loadComponent: () => import('./features/collaborateurs/collab-page/collab-page.component').then(m => m.CollabPageComponent) },
      { path: 'consommation', title: 'Consommation',
        loadComponent: () => import('./features/consommation/conso-page/conso-page.component').then(m => m.ConsoPageComponent) },
      { path: 'restauration', title: 'Restauration',
        loadComponent: () => import('./features/restauration/resto-page/resto-page.component').then(m => m.RestoPageComponent) },
      { path: 'contact', title: 'Contact plateforme',
        loadComponent: () => import('./features/contact/contact-page/contact-page.component').then(m => m.ContactPageComponent) },
      { path: 'dashboard', title: 'Dashboard',
        loadComponent: () => import('./features/dashboard/dashboard-page/dashboard-page.component').then(m => m.DashboardPageComponent) },
    ]
  },
  { path: '**', redirectTo: '' }
];