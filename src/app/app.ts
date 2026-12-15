import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ConfirmModalComponent } from './shared/confirm-modal/confirm-modal.component';
import { ToastComponent } from './shared/toast/toast.component';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, ConfirmModalComponent, ToastComponent],
  template: `<router-outlet /><app-confirm-modal /><app-toast />`
})
export class App {}