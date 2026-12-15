import { Component, computed, inject, signal } from '@angular/core';
import { PlanService } from '../../../core/services/plan.service';
import { CollabListComponent } from '../collab-list/collab-list.component';
import { CollabFormComponent } from '../collab-form/collab-form.component';
import { CollabLockedComponent } from '../collab-locked/collab-locked.component';

@Component({
  selector: 'app-collab-page',
  imports: [CollabListComponent, CollabFormComponent, CollabLockedComponent],
  template: `
    @if (!plan.isPremium()) {
      <app-collab-locked />
    } @else if (!formOpen()) {
      <app-collab-list (create)="openCreate()" (edit)="openEdit($event)" />
    } @else {
      <app-collab-form [id]="editId()" (done)="close()" />
    }`
})
export class CollabPageComponent {
  plan = inject(PlanService);

  formOpen = signal(false);
  editId = signal<number | null>(null);

  openCreate() { this.editId.set(null); this.formOpen.set(true); }
  openEdit(id: number) { this.editId.set(id); this.formOpen.set(true); }
  close() { this.formOpen.set(false); this.editId.set(null); }
}