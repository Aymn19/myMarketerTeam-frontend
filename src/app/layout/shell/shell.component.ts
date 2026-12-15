import { Component, ElementRef, HostListener, effect, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { ConfirmService } from '../../core/services/confirm.service';
import { ConversationService } from '../../core/services/conversation.service';
import { PlanService } from '../../core/services/plan.service';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './shell.component.html',
  styles: [`:host{display:flex;min-height:100vh;width:100%}`]
})
export class ShellComponent {
  plan = inject(PlanService);
  conv = inject(ConversationService);
  private confirm = inject(ConfirmService);
  private router = inject(Router);

  settingsIcon = 'M4 7h9M17 7h3M4 17h3M11 17h9M15 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0M5 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0';

  dashboardIcon = 'M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z';

  newChatIcon = 'M12 5v14M5 12h14';

  settings = [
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

  // Replié par défaut pour laisser la place à l'historique ; s'ouvre tout seul sur une page Paramètres.
  inSettings = signal(this.matches(this.router.url));
  settingsOpen = signal(this.inSettings());

  /** Conversation dont le menu « ⋯ » est ouvert / dont le titre est en cours d'édition. */
  menuId = signal<number | null>(null);
  editingId = signal<number | null>(null);
  private renameInput = viewChild<ElementRef<HTMLInputElement>>('ren');

  constructor() {
    // À chaque navigation (lien direct, rafraîchissement, clic), on met à jour l'état.
    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd), takeUntilDestroyed())
      .subscribe(e => {
        const inside = this.matches(e.urlAfterRedirects);
        this.inSettings.set(inside);
        if (inside) this.settingsOpen.set(true);
      });

    // Le champ de renommage prend le focus avec le texte sélectionné.
    effect(() => {
      const el = this.renameInput()?.nativeElement;
      if (el) { el.focus(); el.select(); }
    });
  }

  @HostListener('document:click')
  @HostListener('document:keydown.escape')
  closeMenu() {
    this.menuId.set(null);
  }

  toggleMenu(id: number, ev: Event) {
    ev.preventDefault();
    ev.stopPropagation();
    this.menuId.update(cur => cur === id ? null : id);
  }

  startRename(id: number) {
    this.menuId.set(null);
    this.editingId.set(id);
  }

  saveRename(id: number, title: string) {
    if (this.editingId() !== id) return; // déjà validé (Entrée puis blur)
    this.conv.rename(id, title);
    this.editingId.set(null);
  }

  askDelete(id: number, title: string) {
    this.menuId.set(null);
    this.confirm.open({
      kicker: 'SUPPRESSION DÉFINITIVE', kickerColor: 'var(--error)',
      title: 'Supprimer cette conversation ?',
      body: `« ${title} » et tous ses messages seront supprimés.`,
      note: 'Cette action est définitive.',
      noteBg: 'var(--error-bg)', noteColor: 'var(--error)',
      confirmLabel: 'Supprimer', confirmClass: 'btn-danger',
      onConfirm: () => {
        const wasOpen = this.router.url === '/conversation/' + id;
        this.conv.remove(id);
        if (wasOpen) this.router.navigate(['/conversation']);
      }
    });
  }

  toggleSettings() {
    this.settingsOpen.update(open => !open);
  }

  private matches(url: string) {
    return this.settings.some(item => url.startsWith('/' + item.path));
  }
}