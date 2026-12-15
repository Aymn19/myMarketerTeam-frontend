import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { PlanService } from '../../core/services/plan.service';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './shell.component.html',
  styles: [`:host{display:flex;min-height:100vh;width:100%}`]
})
export class ShellComponent {
  plan = inject(PlanService);
  nav = [
    { path: 'identite', label: 'Identité de marque',
      icon: 'M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.3 6.8 19.1l1-5.8L3.5 9.2l5.9-.9z' },
    { path: 'collaborateurs', label: 'Collaborateurs',
      icon: 'M3 20c.5-3.6 3-5.5 6-5.5s5.5 1.9 6 5.5M17 14.6c2.3.2 3.7 1.7 4 4.4M12.2 8a3.2 3.2 0 1 1-6.4 0 3.2 3.2 0 0 1 6.4 0z' },
    { path: 'consommation', label: 'Consommation',
      icon: 'M4 20V10M10 20V4M16 20v-7M22 20H2' },
    { path: 'restauration', label: 'Restauration',
      icon: 'M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.5M3.5 3.5v5h5M12 7.5V12l3 2' },
    { path: 'contact', label: 'Contact plateforme',
      icon: 'M3.5 7l8.5 6 8.5-6M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z' },
  ];
}