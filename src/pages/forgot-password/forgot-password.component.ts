import { ChangeDetectorRef, Component } from '@angular/core';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { ApiService } from '../../apiConnection/ApiService';
import { ApiError } from '../../apiConnection/ErrorInterceptor';
import { Utils } from '../../utils/utils';
import { LoadingComponent } from '../../components/loading/loading.component';

// Both new-password fields must match
const passwordsMatch: ValidatorFn = (form: AbstractControl) => {
  const a = form.get('password'), b = form.get('repassword');
  return a && b && a.value === b.value ? null : { mismatch: true };
};

@Component({
  imports: [LoadingComponent, ReactiveFormsModule, RouterModule],
  templateUrl: './forgot-password.component.html',
  styleUrl: './forgot-password.component.scss',
})
export class ForgotPasswordComponent {
  loading = false;
  // Step 1 asks for the email; once the code is sent, step 2 (code + new password) is shown
  sent = false;
  error = '';

  requestForm = new FormGroup({
    email: new FormControl('', [Validators.required, Validators.email]),
  });

  resetForm = new FormGroup({
    security_code: new FormControl('', [Validators.required, Validators.minLength(4)]),
    password: new FormControl('', [Validators.required, Validators.minLength(8)]),
    repassword: new FormControl('', [Validators.required]),
  }, { validators: passwordsMatch });

  constructor(private apiService: ApiService, private router: Router, private cdr: ChangeDetectorRef) { }

  requestCode() {
    if (this.requestForm.invalid) { this.requestForm.markAllAsTouched(); return; }
    this.loading = true;
    this.error = '';
    this.apiService.save(Utils.urls.userPasswordForgot, this.requestForm.value).subscribe({
      // The API answers the same whether or not the account exists, so the UI never reveals it either
      next: () => {
        this.sent = true;
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.loading = false;
        this.error = 'No se ha podido enviar el código. Inténtalo de nuevo.';
        this.cdr.markForCheck();
      },
    });
  }

  resetPassword() {
    if (this.resetForm.invalid) { this.resetForm.markAllAsTouched(); return; }
    this.loading = true;
    this.error = '';
    const body = { email: this.requestForm.value.email, security_code: this.resetForm.value.security_code?.trim(), password: this.resetForm.value.password };
    this.apiService.save(Utils.urls.userPasswordReset, body).subscribe({
      next: () => {
        Utils.ToastUtils.success('Contraseña actualizada', 'Ya puedes entrar con tu nueva contraseña.');
        this.router.navigate(['/login']);
      },
      error: (error: ApiError) => {
        this.loading = false;
        this.error = error.status === 429 ? 'Demasiados intentos. Vuelve a probar dentro de una hora.'
          : error.status === 404 ? 'El código no es correcto o ha caducado.'
          : 'No se ha podido cambiar la contraseña. Inténtalo de nuevo.';
        this.cdr.markForCheck();
      },
    });
  }
}
