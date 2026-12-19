import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { RegisterComponent } from './register.component';

// The register form blocks a too-short password client-side, matching the API's `min:8`
describe('RegisterComponent password rule', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RegisterComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([]), provideHttpClient()],
    }).compileComponents();
  });

  function form() {
    const fixture = TestBed.createComponent(RegisterComponent);
    fixture.componentInstance.ngOnInit();
    return fixture.componentInstance.saveForm;
  }

  it('rejects a password shorter than 8 characters', () => {
    const f = form();
    f.patchValue({ username: 'ana', name: 'Ana', surname: 'Ruiz', email: 'ana@example.com', password: 'short', repassword: 'short' });
    expect(f.get('password')?.valid).toBeFalse();
    expect(f.get('password')?.errors?.['minlength']).toBeTruthy();
  });

  it('accepts a long enough matching password', () => {
    const f = form();
    f.patchValue({ username: 'ana', name: 'Ana', surname: 'Ruiz', email: 'ana@example.com', password: 'password123', repassword: 'password123' });
    expect(f.valid).toBeTrue();
  });
});
