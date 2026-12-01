import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { BehaviorSubject, Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { ApiService } from './ApiService';

import { Router } from '@angular/router';
import { User } from './model/user';
import { Utils } from '../utils/utils';

@Injectable({ providedIn: 'root' })
export class AuthenticationService {
  private currentUserSubject: BehaviorSubject<User>;

  public currentUser: Observable<User>;

  public isLogged = false;
  public isAdmin = false;

  constructor(
    private http: HttpClient,
    private router: Router,
    private apiService: ApiService
  ) {
    this.currentUserSubject = new BehaviorSubject<User>(AuthenticationService.readStoredUser()!);
    this.currentUser = this.currentUserSubject.asObservable();
    this.setRoles();
  }

  /**
   * The user saved in localStorage, or null when there's none, it can't be parsed (a corrupted value
   * used to make this service, and every page injecting it, fail to build) or its token has expired
   * (the API would answer 401 to every private call, so the page used to render and then bounce).
   */
  static readStoredUser(): User | null {
    let user: any = null;
    try {
      user = JSON.parse(localStorage.getItem('currentUser') ?? 'null');
    } catch {
      user = null;
    }

    if (!user || typeof user !== 'object' || !user.token || AuthenticationService.isTokenExpired(user.token)) {
      localStorage.removeItem('currentUser');
      return null;
    }
    return user;
  }

  // Reads the JWT's `exp` claim (seconds). An unreadable token counts as expired.
  static isTokenExpired(token: string): boolean {
    try {
      const payload = token.replace(/^Bearer /, '').split('.')[1];
      const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
      const exp = JSON.parse(json).exp;
      return typeof exp === 'number' && exp * 1000 <= Date.now();
    } catch {
      return true;
    }
  }

  // The token can expire while the tab stays open: re-checked by AuthGuard on each navigation
  hasValidSession(): boolean {
    if (this.isLogged && AuthenticationService.readStoredUser() === null) {
      this.clearSession();
    }
    return this.isLogged;
  }

  public get currentUserValue(): User {
    return this.currentUserSubject.value;
  }

  private setRoles() {
    this.isLogged = this.currentUserSubject.value !== null;
    this.isAdmin = this.currentUserSubject.value?.role?.includes('ROLE_ADMIN');
  }

  // Every way of starting a session (password, Google, email verification) goes through here,
  // so localStorage and this service's state can't drift apart
  setSession(user: any, token: string) {
    user.token = token

    // store user details and jwt token in local storage to keep user logged in between page refreshes
    localStorage.setItem('currentUser', JSON.stringify(user));

    this.currentUserSubject.next(user);
    this.setRoles();
  }

  // The url is single use: left in sessionStorage, it would hijack every later login in this tab
  consumeReturnUrl() {
    const returnUrl = sessionStorage.getItem('returnUrl');
    sessionStorage.removeItem('returnUrl');
    return returnUrl ?? '/';
  }

  login(email: string | null | undefined, password: string | null | undefined) {
    // body to sent
    let entity = { email, password };

    // set headers of login petition
    const headers = new HttpHeaders()
      .set('Content-Type', 'application/json')
      .set('Accept', 'text/html, application/xhtml+xml, */*');

    // login petition
    return this.http
      .post<any>(Utils.urls.login, entity, {
        headers: headers,
      })
      .pipe(
        map((response) => {

          this.setSession(response.user, response.token);

          // set return url
          let returnUrl = '/';

          if (localStorage.getItem('returnUrl')) {
            returnUrl = localStorage.getItem('returnUrl')!;

            localStorage.removeItem('returnUrl');
          }

          // response
          return { returnUrl };
        })
      );
  }

  // Forgets the session without navigating (also used by ErrorInterceptor on a 401)
  clearSession() {
    localStorage.removeItem('currentUser');

    this.currentUserSubject.next(null!);
    this.setRoles();
  }

  logout() {
    this.clearSession();
    this.router.navigate(['/login']);
  }
}
