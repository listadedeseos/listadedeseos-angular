import { Injectable, Injector, inject } from '@angular/core';
import { HttpRequest, HttpHandler, HttpEvent, HttpInterceptor, HttpErrorResponse } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { Router } from '@angular/router';
import { AuthenticationService } from './authentication.service';
import { Utils } from '../utils/utils';

/**
 * What every failed API call rethrows. Keeps the HTTP `status`, so callers can tell a missing
 * resource (404) from a transient failure (0 = network/CORS, 429 = rate limit, 5xx).
 */
export class ApiError extends Error {
    constructor(
        public status: number,
        message: string,
        // The API's JSON body (or whatever came back), untouched
        public body: any,
    ) {
        super(message);
        this.name = 'ApiError';
    }

    // Unverified login: the API answers `message: { text, user: { id } }`
    get user(): { id: number } | undefined {
        return this.body?.message?.user;
    }

    get isNotFound(): boolean {
        return this.status === 404;
    }

    static from(err: any): ApiError {
        if (err instanceof ApiError) return err;
        const status = err instanceof HttpErrorResponse ? err.status : (err?.status ?? 0);
        const body = err instanceof HttpErrorResponse ? err.error : err;
        const raw = body?.message;
        const message = typeof raw === 'string' ? raw
            : typeof raw?.text === 'string' ? raw.text
            : typeof body === 'string' && body.length < 200 ? body
            : (err?.statusText || err?.message || 'Error de conexión');
        return new ApiError(status, message, body);
    }
}

@Injectable()
export class ErrorInterceptor implements HttpInterceptor {

    // Resolved lazily: AuthenticationService depends on HttpClient, which depends on the interceptors
    private injector = inject(Injector);

    constructor(
        private router: Router,
    ) { }

    intercept(request: HttpRequest<any>, next: HttpHandler): Observable<HttpEvent<any>> {
        return next.handle(request).pipe(catchError(err => {

            // 401 only means "your session is no longer valid" when the request carried one. Public
            // endpoints never answer 401, and 403 (not your list) is not a reason to log out.
            if (err?.status === 401 && request.headers.has('Authorization')) {
                const auth = this.injector.get(AuthenticationService);
                if (auth.isLogged) {
                    auth.clearSession();
                    sessionStorage.setItem('returnUrl', this.router.url);
                    Utils.ToastUtils.error('Sesión caducada', 'Vuelve a iniciar sesión.');
                    this.router.navigate(['/login']);
                }
            }

            return throwError(() => ApiError.from(err));
        }))
    }
}
