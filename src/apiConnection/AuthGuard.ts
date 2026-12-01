import { Injectable } from '@angular/core';
import { Router, ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { AuthenticationService } from './authentication.service';

@Injectable({ providedIn: 'root' })
export class AuthGuard {
    constructor(
        private router: Router,
        private authenticationService: AuthenticationService,
    ) { }

    canActivate(route: ActivatedRouteSnapshot, state: RouterStateSnapshot) {
        // Also drops a token that expired while the tab was open, instead of letting the page render
        // and then fail on its first private API call
        if (this.authenticationService.hasValidSession()) {
            return true;
        }

        // not logged in so redirect to login page with the return url
        if (!sessionStorage.getItem('returnUrl')) {
            sessionStorage.setItem('returnUrl', state.url);
        }

        return this.router.parseUrl('/login');
    }
}
