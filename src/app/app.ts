import { Component, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from './core/auth.service';

@Component({
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  protected readonly publicSigning = signal(false);
  constructor(protected readonly auth: AuthService, router: Router) {
    const update = (url: string) => this.publicSigning.set(url.startsWith('/sign/'));
    update(router.url);
    router.events.pipe(filter(event => event instanceof NavigationEnd)).subscribe(event => update(event.urlAfterRedirects));
  }
}
