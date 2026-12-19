import { ChangeDetectorRef, Component } from '@angular/core';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { ApiService } from '../../apiConnection/ApiService';
import { Utils } from '../../utils/utils';
import { Router, RouterModule } from '@angular/router';
import { SocialNetworkAccessComponent } from '../../components/socialNetworkAccess/socialNetworkAccess.component';

@Component({
  imports: [
    SocialNetworkAccessComponent,
    ReactiveFormsModule,
    RouterModule,
  ],
  templateUrl: './register.component.html',
  styleUrl: './register.component.scss',
})
export class RegisterComponent {

  public loading = false;
  public saveForm: FormGroup = new FormGroup({});
  public errors = false

  constructor(
    private apiService: ApiService,
    private router: Router,
    private cdr: ChangeDetectorRef,
  ) { }

  ngOnInit() {
    this.createForm();
  }

  createForm() {
    this.saveForm = new FormGroup({

      username: new FormControl('', [Validators.required]),
      name: new FormControl('', [Validators.required]),
      surname: new FormControl('', [Validators.required]),
      email: new FormControl('', [Validators.required, Validators.email]),
      // Min length matches the API's `min:8`, so a too-short password is caught before submitting
      password: new FormControl('', [Validators.required, Validators.minLength(8)]),
      repassword: new FormControl('', [Validators.required]),
    
    }, { validators: this.passwordMatchValidator });

    Utils.stripUsernameAt(this.saveForm.get('username'));
  }

  private passwordMatchValidator: ValidatorFn = (form: AbstractControl): { [key: string]: boolean } | null => {
    const password = form.get('password');
    const repassword = form.get('repassword');
    return password && repassword && password.value === repassword.value ? null : { mismatch: true };
  }

  onSubmit() {
    if (this.saveForm.valid) {
      this.loading = true;

      this.apiService.save(Utils.urls.user, this.saveForm.value).subscribe({
        next: (data: any) => {
          // data.user.token = data.token;
          // localStorage.setItem('currentUser', JSON.stringify(data.user));

          this.router.navigate(['/', 'verify', data.user.id]);

          // Utils.showSuccessMessage('Producto guardado correctamente');
        },
        error: (error: any) => {
          this.errors = true;
          this.loading = false;
          this.cdr.markForCheck();

          // Utils.showErrorMessage('Error al guardar el producto');
        }
      })
    } else {
      this.errors = true;
      // Utils.showErrorMessage('Debe completar todos los campos');
    }
  }
}
