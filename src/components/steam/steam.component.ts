import { Component, Input, SimpleChanges, ChangeDetectionStrategy, ChangeDetectorRef, OnInit } from '@angular/core';
import { Subscription } from 'rxjs';
import { Utils } from '../../utils/utils';
import { ApiService } from '../../apiConnection/ApiService';
import { AuthenticationService } from '../../apiConnection/authentication.service';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { CardComponent } from '../card/card.component';

@Component({
  selector: 'app-steam',
  imports: [
    FontAwesomeModule,
    CommonModule,
    RouterModule,
    CardComponent,
  ],
  templateUrl: './steam.component.html',
  styleUrl: './steam.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SteamComponent {

  @Input() wishlistId: number = 0
  // The owner only sees reserve controls when "Mostrar reservas" is on (see CardComponent.showReserveUi)
  @Input() isMyWishList: boolean = false
  @Input() username: string = ''
  @Input() size: number = 0
  @Input() showMore: boolean = false
  @Input() itemsPerRow: number = 6

  public loading = true
  public isLogged = false
  public list: any = []
  public uuidList: string = ''

  constructor(
    private authenticationService: AuthenticationService,
    private apiService: ApiService,
    private cdr: ChangeDetectorRef
  ) {
    this.isLogged = this.authenticationService.isLogged
  }

  private request?: Subscription

  ngOnInit() {
    this.isLogged = this.authenticationService.isLogged
  }

  ngOnChanges(changes: SimpleChanges) {
    // Only a different Steam account or list needs new data (not e.g. isMyWishList flipping). This
    // GET only reads the database, so it also runs in development (it used to be production-only,
    // which left the widget on its loading skeleton forever under `ng serve`)
    if ((changes['username'] || changes['wishlistId']) && this.username && this.wishlistId) {
      this.getSteam()
    }
  }

  ngOnDestroy() {
    this.request?.unsubscribe()
  }

  getSteam(refresh = false) {
    // A newer request replaces any one still in flight, so an older answer can't overwrite it
    this.request?.unsubscribe()

    this.loading = true
    this.cdr.markForCheck()

    let refreshUrl = refresh ? '/refresh/' : '/'
    let filters = this.size > 0 ? '?size=' + this.size : ''

    let url = Utils.urls.steam + refreshUrl + this.wishlistId + filters

    this.request = this.apiService.getPetition(url).subscribe({
      next: (value: any) => {
        if (Array.isArray(value?.list)) {
          this.list = [...value.list]
          this.uuidList = value.uuid ?? this.uuidList
        } else if (refresh) {
          // An answer without a list must not wipe the games already on screen
          Utils.ToastUtils.error('No se han podido refrescar los juegos', 'Se muestran los últimos importados.')
        }
        this.loading = false
        this.cdr.markForCheck()
      },
      error: () => {
        // Keep whatever was on screen: a failed refresh (Steam down, private profile, rate limit)
        // used to empty the widget even though the stored games were untouched
        this.loading = false
        Utils.ToastUtils.error(
          refresh ? 'No se han podido refrescar los juegos' : 'No se han podido cargar los juegos de Steam',
          'Inténtalo de nuevo en un momento.')
        this.cdr.markForCheck()
      }
    })
  }

  refresh() {
    this.getSteam(true)
  }

  reserveGame(id: number) {
    this.apiService.save(Utils.urls.steam, '', id + '/reserve').subscribe({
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
