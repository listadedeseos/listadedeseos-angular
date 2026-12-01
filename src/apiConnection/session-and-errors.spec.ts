import { HttpErrorResponse } from '@angular/common/http';
import { ApiError } from './ErrorInterceptor';
import { AuthenticationService } from './authentication.service';

const b64url = (value: object) => btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const token = (exp: number) => b64url({ alg: 'HS256' }) + '.' + b64url({ sub: 1, exp }) + '.sig';
const now = () => Math.floor(Date.now() / 1000);

describe('ApiError.from', () => {
  it('keeps the HTTP status and the API message', () => {
    const error = ApiError.from(new HttpErrorResponse({ status: 404, error: { message: 'Wish list not found' } }));
    expect(error.status).toBe(404);
    expect(error.isNotFound).toBeTrue();
    expect(error.message).toBe('Wish list not found');
  });

  it('does not throw on an empty body or a network error', () => {
    expect(ApiError.from(new HttpErrorResponse({ status: 500, error: null })).status).toBe(500);
    const offline = ApiError.from(new HttpErrorResponse({ status: 0, error: new ProgressEvent('error') }));
    expect(offline.status).toBe(0);
    expect(offline.isNotFound).toBeFalse();
  });

  it('exposes the unverified user of a login answer', () => {
    const error = ApiError.from(new HttpErrorResponse({
      status: 400, error: { message: { text: 'User not active', user: { id: 7 } } },
    }));
    expect(error.user?.id).toBe(7);
    expect(error.message).toBe('User not active');
  });
});

describe('AuthenticationService stored session', () => {
  afterEach(() => localStorage.removeItem('currentUser'));

  it('detects expired and unreadable tokens', () => {
    expect(AuthenticationService.isTokenExpired(token(now() + 3600))).toBeFalse();
    expect(AuthenticationService.isTokenExpired(token(now() - 10))).toBeTrue();
    expect(AuthenticationService.isTokenExpired('garbage')).toBeTrue();
  });

  it('drops an expired or corrupted session instead of throwing', () => {
    localStorage.setItem('currentUser', '{not json');
    expect(AuthenticationService.readStoredUser()).toBeNull();
    expect(localStorage.getItem('currentUser')).toBeNull();

    localStorage.setItem('currentUser', JSON.stringify({ username: 'pepe', token: token(now() - 10) }));
    expect(AuthenticationService.readStoredUser()).toBeNull();

    localStorage.setItem('currentUser', JSON.stringify({ username: 'pepe', token: token(now() + 3600) }));
    expect(AuthenticationService.readStoredUser()?.username).toBe('pepe');
  });
});
