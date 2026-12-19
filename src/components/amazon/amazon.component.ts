import { Component, Input, SimpleChanges, ChangeDetectionStrategy, ChangeDetectorRef, OnInit } from '@angular/core';
import { Subscription } from 'rxjs';
import { Utils } from '../../utils/utils';
import { ApiService } from '../../apiConnection/ApiService';
import { AuthenticationService } from '../../apiConnection/authentication.service';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { RouterModule } from '@angular/router';
import { CardComponent } from '../card/card.component';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-amazon',
  imports: [
    FontAwesomeModule,
    RouterModule,
    CardComponent,
    CommonModule,
],
  templateUrl: './amazon.component.html',
  styleUrl: './amazon.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AmazonComponent {

  @Input() amazonWishlistId: string = ''
  @Input() wishlistId: string = ''
  // The owner only sees reserve controls when "Mostrar reservas" is on (see CardComponent.showReserveUi)
  @Input() isMyWishList: boolean = false
  @Input() size: number = 0
  @Input() itemsPerRow: number = 6
  @Input() showMore: boolean = false

  public loading = true
  public isLogged = false
  public uuidList: string = ''
  public list: any = []

  constructor(
    private apiService: ApiService,
    private authenticationService: AuthenticationService,
    private cdr: ChangeDetectorRef
  ) { }

  private request?: Subscription

  ngOnInit() {
    this.isLogged = this.authenticationService.isLogged
  }

  ngOnChanges(changes: SimpleChanges) {
    this.isLogged = this.authenticationService.isLogged

    // Only a different Amazon list or wish list needs new data (not e.g. isMyWishList flipping). This
    // GET only reads the database, so it also runs in development (it used to be production-only,
    // which left the widget on its loading skeleton forever under `ng serve`)
    if ((changes['amazonWishlistId'] || changes['wishlistId']) && this.wishlistId) {
      this.getAmazon()
    }
  }

  ngOnDestroy() {
    this.request?.unsubscribe()
  }

  getAmazon(refresh = false) {
    // A newer request replaces any one still in flight, so an older answer can't overwrite it
    this.request?.unsubscribe()

    this.loading = true
    this.cdr.markForCheck()

    let refreshUrl = refresh ? '/refresh/' : '/'
    let filters = this.size > 0 ? '?size=' + this.size : ''

    let url = Utils.urls.amazon + refreshUrl + this.wishlistId + filters

    this.request = this.apiService.getPetition(url).subscribe({
      next: (value: any) => {
        if (Array.isArray(value?.list)) {
          this.list = [...value.list]
          this.uuidList = value.uuid || this.uuidList
        } else if (refresh) {
          // An answer without a list must not wipe the products already on screen
          Utils.ToastUtils.error('No se han podido refrescar los productos', 'Se muestran los últimos importados.')
        }
        this.loading = false
        this.cdr.markForCheck()
      },
      error: () => {
        // Keep whatever was on screen: a failed refresh (Amazon 503, rate limit) used to empty the
        // widget even though the stored products were untouched
        this.loading = false
        Utils.ToastUtils.error(
          refresh ? 'No se han podido refrescar los productos' : 'No se han podido cargar los productos de Amazon',
          'Inténtalo de nuevo en un momento.')
        this.cdr.markForCheck()
      }
    })
  }

  refresh() {
    this.getAmazon(true)
  }

  reserveGame(id: number) {
    this.apiService.save(Utils.urls.amazon, '', id + '/reserve').subscribe({
      next: (value: any) => {
        this.setReserved(id, value.product.is_reserved)
        Utils.reserveFeedback(!!value.product?.is_reserved, this.isMyWishList)
      },
      error: (error) => {
        if (Utils.reserveError(error)) this.setReserved(id, true)
      },
    })
  }

  private setReserved(id: number, isReserved: boolean) {
    const product = this.list.find((product: any) => product.id == id)
    if (product) {
      product.is_reserved = isReserved
      this.cdr.markForCheck()
    }
  }

  onImageError(event: Event) {
    const imgElement = event.target as HTMLImageElement;
    imgElement.src = '/assets/img/empty.webp';
    this.cdr.detectChanges();
  }

}
