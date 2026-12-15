import { Component } from '@angular/core';

@Component({
  selector: 'app-collab-locked',
  templateUrl: './collab-locked.component.html'
})
export class CollabLockedComponent {
  upgrade() { alert('Rediriger vers la page d’offre Premium'); }
}