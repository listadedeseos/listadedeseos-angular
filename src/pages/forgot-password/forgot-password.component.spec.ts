import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { ForgotPasswordComponent } from './forgot-password.component';

describe('ForgotPasswordComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ForgotPasswordComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([]), provideHttpClient()],
    }).compileComponents();
  });

  function make() {
    return TestBed.createComponent(ForgotPasswordComponent).componentInstance;
  }

  it('needs a valid email to request a code', () => {
    const c = make();
    expect(c.requestForm.valid).toBeFalse();
    c.requestForm.patchValue({ email: 'ana@example.com' });
    expect(c.requestForm.valid).toBeTrue();
  });

  it('requires a code and a matching password of at least 8 characters', () => {
    const c = make();
    c.resetForm.patchValue({ security_code: '123456', password: 'short', repassword: 'short' });
    expect(c.resetForm.get('password')?.errors?.['minlength']).toBeTruthy();

    c.resetForm.patchValue({ password: 'nuevaclave123', repassword: 'otra' });
    expect(c.resetForm.errors?.['mismatch']).toBeTrue();

    c.resetForm.patchValue({ repassword: 'nuevaclave123' });
    expect(c.resetForm.valid).toBeTrue();
  });
});
