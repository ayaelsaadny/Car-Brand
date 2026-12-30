import { Component, inject, signal } from '@angular/core';
import { filter, take } from 'rxjs';
import { AuthService } from './core/services/auth.service';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { ToastContainerComponent } from './shared/components/toast-container/toast-container.component';
import { ChatWidgetComponent } from './shared/components/chat-widget/chat-widget.component';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, ToastContainerComponent, ChatWidgetComponent],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
  protected readonly title = signal('Limousine');

  // Installed app (home screen icon): an admin starts on the dashboard
  constructor() {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const installed = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
    const home = /^\/(en|fr)?\/?$/.test(window.location.pathname);
    if (!installed || !home) return;

    const router = inject(Router);
    const auth = inject(AuthService);
    router.events.pipe(filter(e => e instanceof NavigationEnd), take(1)).subscribe(() => {
      if (auth.isAdmin()) router.navigateByUrl(router.url.startsWith('/fr') ? '/fr/dashboard' : '/en/dashboard');
    });
  }
}
