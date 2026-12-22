import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ThemeService } from './core/services/theme.service';
import { CodeConfirmationComponent } from './shared/code-confirmation/code-confirmation.component';
import { ConfirmModalComponent } from './shared/confirm-modal/confirm-modal.component';
import { ToastComponent } from './shared/toast/toast.component';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, ConfirmModalComponent, CodeConfirmationComponent, ToastComponent],
  template: `<router-outlet /><app-confirm-modal /><app-code-confirmation /><app-toast />`
})
export class App {
  // Thème posé dès le démarrage, avant la première page.
  private readonly theme = inject(ThemeService);
}
