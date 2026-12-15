import { Component, inject, output } from '@angular/core';
import { MembersService } from '../../../core/services/members.service';
import { ConfirmService } from '../../../core/services/confirm.service';
import { Collaborateur } from '../../../core/models/collaborateur.model';

@Component({
  selector: 'app-collab-list',
  templateUrl: './collab-list.component.html'
})
export class CollabListComponent {
  ms = inject(MembersService);
  private cs = inject(ConfirmService);
  create = output<void>();
  edit = output<number>();

  disable(m: Collaborateur) {
    this.cs.open({
      kicker: 'SUSPENSION RÉVERSIBLE', kickerColor: 'var(--warning)',
      title: `Désactiver ${m.name} ?`,
      body: `${m.name.split(' ')[0]} ne pourra plus accéder à votre espace. Son compte, ses permissions et ses données seront conservés.`,
      note: 'Vous pourrez réactiver son compte à tout moment. La place reste occupée dans votre quota.',
      noteBg: 'var(--warning-bg)', noteColor: 'var(--night)',
      confirmLabel: 'Désactiver', confirmClass: 'btn-primary',
      onConfirm: () => this.ms.setActive(m.id, false)
    });
  }

  remove(m: Collaborateur) {
    this.cs.open({
      kicker: 'SUPPRESSION DÉFINITIVE', kickerColor: 'var(--error)',
      title: `Supprimer ${m.name} ?`,
      body: 'Son compte et ses accès à cet espace seront supprimés. Cette action est définitive.',
      note: 'Pour suspendre seulement son accès, choisissez plutôt « Désactiver ».',
      noteBg: 'var(--error-bg)', noteColor: 'var(--error)',
      confirmLabel: 'Supprimer définitivement', confirmClass: 'btn-danger',
      onConfirm: () => this.ms.remove(m.id)
    });
  }

  toggle(m: Collaborateur) {
    m.active ? this.disable(m) : this.ms.setActive(m.id, true);
  }
}