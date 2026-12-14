import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.ensureSession().then(signedIn => signedIn ? true : router.createUrlTree(['/login']));
};

export const adminGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.ensureSession().then(signedIn => !signedIn ? router.createUrlTree(['/login']) : auth.isAdmin() ? true : router.createUrlTree(['/dashboard']));
};
