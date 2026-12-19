import { Component, ChangeDetectionStrategy, ChangeDetectorRef, OnInit, OnDestroy, inject, signal, computed, effect, viewChild, ElementRef, Injector, afterNextRender } from '@angular/core';
import { ActivatedRoute, Route, Router, RouterModule } from '@angular/router';
import { ApiService } from '../../apiConnection/ApiService';
import { Utils } from '../../utils/utils';
import { AuthenticationService } from '../../apiConnection/authentication.service';
import { CardComponent } from '../../components/card/card.component';
import { ThemeConfig } from '../../enum/theme';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { SteamComponent } from '../../components/steam/steam.component';
import { AmazonComponent } from '../../components/amazon/amazon.component';
import { ProductFormComponent } from '../../components/product-form/product-form.component';
import { WishlistFormComponent } from '../../components/wishlist-form/wishlist-form.component';
import { DatePipe } from '@angular/common';
import { CustomDeleteComponent } from '../../components/customDelete/customDelete.component';
import { ShareListComponent } from '../../components/share-list/share-list.component';
import { SAUModalService } from '@some-angular-utils/modal';
import { Subscription } from 'rxjs';
import { ApiError } from '../../apiConnection/ErrorInterceptor';

@Component({
  imports: [
    RouterModule,
    FontAwesomeModule,
    CardComponent,
    SteamComponent,
    AmazonComponent,
    DatePipe,
  ],
  templateUrl: './wish-list.component.html',
  styleUrl: './wish-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WishListComponent {

  /**
   * How a list name appears in its share link: spaces become hyphens, existing hyphens are kept
   * ("holi caracoli" -> "holi-caracoli"). Must match the backend's WishList::slug(), which resolves
   * both this and the old raw-name links.
   */
  static slug(name: string): string {
    return (name ?? '').replace(/ /g, '-');
  }

  private sauModalService = inject(SAUModalService);

  // ---- Loading state & skeleton -> data choreography (signals) ----
  //
  // `status` is the single source of truth. Everything the template needs is derived from it:
  //   loading -> skeletons in the layout flow, shimmering
  //   ready   -> real content mounts with a short staggered entrance (`animate-enter`), while the effect
  //              below keeps the skeletons mounted SKELETON_EXIT_MS longer as a fading absolute overlay
  //              (`skeletonLeaving`), so skeleton and content crossfade in place instead of swapping
  //   error   -> in-page retry block
  // The stagger only applies during that reveal (`revealing`): a product added later appears at once.

  /** Skeleton fade-out (matches `duration-200` in the template, plus a frame of slack) */
  static readonly SKELETON_EXIT_MS = 220
  /** Gap between consecutive cards entering, and how many cards get an increasing delay */
  static readonly STAGGER_MS = 35
  static readonly STAGGER_CAP = 10
  /** Entrance animation length (keep in sync with `animation.enter` in tailwind.config.js) */
  static readonly ENTER_MS = 280

  readonly status = signal<'loading' | 'ready' | 'error'>('loading')
  readonly isLoading = computed(() => this.status() === 'loading')
  readonly loadError = computed(() => this.status() === 'error')

  readonly products = signal<any[]>([])
  readonly productCount = computed(() => this.products().length)

  /** Skeletons stay in the DOM a little after loading ends, to fade out on top of the entering content */
  readonly skeletonMounted = signal(true)
  readonly skeletonLeaving = computed(() => !this.isLoading() && this.skeletonMounted())
  /** True while the first cards are entering: drives the stagger delays */
  readonly revealing = signal(false)

  /** Placeholder cards: one full row on desktop, so a short list barely changes the section height */
  readonly skeletonCards = [0, 1, 2, 3, 4, 5]

  private readonly prefersReducedMotion =
    typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

  private readonly revealEffect = effect((onCleanup) => {
    if (this.isLoading()) {
      this.skeletonMounted.set(true)
      this.revealing.set(false)
      return
    }

    if (this.prefersReducedMotion) {
      // No crossfade and no stagger: the content simply replaces the skeleton
      this.skeletonMounted.set(false)
      return
    }

    this.revealing.set(true)
    const W = WishListComponent
    const exit = setTimeout(() => this.skeletonMounted.set(false), W.SKELETON_EXIT_MS)
    const reveal = setTimeout(() => this.revealing.set(false), W.STAGGER_CAP * W.STAGGER_MS + W.ENTER_MS + 50)
    onCleanup(() => { clearTimeout(exit); clearTimeout(reveal) })
  })

  // ---- Hero collapse: big skeleton hero -> compact loaded hero ----

  /** Height animation of the hero box (keep in sync with the curve in collapseHero) */
  static readonly HERO_COLLAPSE_MS = 480

  private readonly injector = inject(Injector)
  private readonly heroBox = viewChild<ElementRef<HTMLElement>>('heroBox')

  /**
   * Animates the hero box from `fromHeight` (the skeleton's, measured before the content rendered) to the
   * compact content's natural height, then hands the height back to the layout (`height: ''`), so later
   * changes (countdown, edits) size it normally. FLIP-style: the box gets its old height, then the new one
   * in the next style pass, and the CSS transition interpolates between them.
   */
  private collapseHero(fromHeight: number | undefined) {
    if (!fromHeight || this.prefersReducedMotion) return

    afterNextRender({
      write: () => {
        const box = this.heroBox()?.nativeElement
        if (!box) return

        const toHeight = box.offsetHeight // natural height of the compact content (skeleton is an overlay now)
        if (Math.abs(toHeight - fromHeight) < 2) return

        const release = () => {
          box.style.transition = ''
          box.style.height = ''
          box.removeEventListener('transitionend', onEnd)
        }
        const onEnd = (event: TransitionEvent) => {
          if (event.target === box && event.propertyName === 'height') release()
        }

        box.style.height = fromHeight + 'px'
        void box.offsetHeight // commit the start height before setting the end one
        box.style.transition = `height ${WishListComponent.HERO_COLLAPSE_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`
        box.style.height = toHeight + 'px'
        box.addEventListener('transitionend', onEnd)
        setTimeout(release, WishListComponent.HERO_COLLAPSE_MS + 120) // in case transitionend never fires
      },
    }, { injector: this.injector })
  }

  /** Measurement chips of the compact hero (only the ones the owner filled in) */
  get measurementChips(): { label: string, value: string }[] {
    const m = this.measurements ?? {}
    return [
      { label: 'Altura', value: m.height ? m.height + ' cm' : '' },
      { label: 'Camiseta', value: m.shirt_size ?? '' },
      { label: 'Pantalón', value: m.pant_size ?? '' },
      { label: 'Calzado', value: m.shoe_size ?? '' },
    ].filter(chip => chip.value !== '' && chip.value !== null)
  }

  get hasMeasurements(): boolean {
    return this.measurementChips.length > 0
  }

  /** Entrance delay of the card at `index` (0 outside the initial reveal) */
  enterDelay(index: number): number {
    return this.revealing() ? Math.min(index, WishListComponent.STAGGER_CAP) * WishListComponent.STAGGER_MS : 0
  }

  private uuid = ''
  public username = ''
  private wishListName = ''
  public isLogged = false
  public isAdmin = false
  public allWishList: any = []
  public isMyWishList = false
  public wishlist: any = []
  public wishListId = 0
  public routeSubsrciption: any
  public isMainWishlist = false
  public measurements: any = {}
  public urlToShare = ''
  private ownerUsername = ''
  private dateCounterInterval: ReturnType<typeof setInterval> | undefined
  private wishListSubscription?: Subscription

  public showReserveButton = CardComponent.showReserveButton;

  public deleteUrl = Utils.urls.product

  constructor(
    private apiService: ApiService,
    private activateRoute: ActivatedRoute,
    private authenticationService: AuthenticationService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {
  }

  refreshData() {
    this.uuid = this.activateRoute.snapshot.params['uuid'] ?? null
    this.username = this.activateRoute.snapshot.params['username'] ?? null
    this.wishListName = this.activateRoute.snapshot.params['wishListName'] ?? null
    this.isLogged = this.authenticationService.isLogged
    this.isAdmin = this.authenticationService.isAdmin

    if (this.isLogged && !this.uuid && !this.username) {
      this.getAllWishList(true)
    }

    this.cdr.markForCheck()
  }

  ngOnInit() {
    this.routeSubsrciption = this.activateRoute.params.subscribe(params => {
      this.refreshData()
      if (this.uuid || this.username) {
        this.getWishList()
      }
    });
  }

  ngOnDestroy() {
    this.routeSubsrciption.unsubscribe()
    this.wishListSubscription?.unsubscribe()
    clearInterval(this.dateCounterInterval)
  }

  onImageError(event: Event) {
    const imgElement = event.target as HTMLImageElement;
    imgElement.src = '/assets/img/empty.webp';
    this.cdr.detectChanges();
  }

  getwishListUrl() {
    return 'https://listadedeseos.es/' + this.urlToShare
  }

  getAllWishList(getWishList = false) {
    if (this.allWishList.length == 0) {
      this.apiService.getPetition(Utils.urls.wishlist).subscribe({
        next: (value: any) => {
          this.allWishList = [...(Array.isArray(value.wishlists) ? value.wishlists : [])]

          this.allWishList = this.allWishList.map((wishList: any) => {
            wishList.isMain = wishList.id == value.main_wish_list_id
            return wishList
          })

          if (this.uuid == null) {
            this.uuid = this.allWishList[0]?.uuid
            if (getWishList) {
              if (this.uuid) {
                this.getWishList()
              } else {
                // no lists at all (as before: nothing to show here)
                this.router.navigateByUrl('/', { replaceUrl: true })
              }
            }
          }

          this.cdr.markForCheck()
          this.cdr.detectChanges()
        },
        error: () => {
          // On /list this request is what loads the page, so it must not stay on the skeleton
          if (getWishList) {
            this.status.set('error')
          }
        },
      })
    }
  }

  /**
   * Loads the list on screen. A previous request still in flight is cancelled, so switching lists
   * quickly can't paint an older response over the newer one.
   *
   * Only a 404 means "this list doesn't exist": the owner falls back once to their first list,
   * anyone else goes to the dashboard. Any other failure (no connection, 429 rate limit, 5xx) is
   * transient and shows an in-page error with a retry button. It used to redirect guests to the
   * dashboard and send the owner into an endless retry loop.
   */
  getWishList(isFallback = false) {
    this.wishListSubscription?.unsubscribe()

    this.status.set('loading')

    let url = this.uuid ?
      Utils.urls.wishlist + '/uuid/' + this.uuid :
      Utils.urls.wishlist + '/' + this.username + (this.wishListName ? '/' + encodeURIComponent(this.wishListName) : '')

    this.wishListSubscription = this.apiService.getPetition(url).subscribe({
      next: (value: any) => {
        this.measurements = { ...value?.measurements }

        if (value?.wishlist) {
          this.wishListId = value.wishlist.id
          this.wishlist = { ...value.wishlist }
          this.products.set(Array.isArray(value.wishlist.products) ? value.wishlist.products : [])

          this.dateCounter(this.wishlist.date_end)
        }

        this.isMainWishlist = !!value?.isMain
        this.ownerUsername = value?.username ?? ''
        this.urlToShare = '@' + this.ownerUsername + (this.isMainWishlist ? '' : '/' + encodeURIComponent(WishListComponent.slug(this.wishlist.name)))

        this.isMyWishList = this.isLogged && !!this.ownerUsername
          && this.ownerUsername == this.authenticationService.currentUserValue?.username
        if (this.isMyWishList) {
          this.getAllWishList()
        }

        // Last: everything the content needs is in place when the reveal starts. The hero's current (skeleton)
        // height is read first, before the compact content renders, so its collapse can be animated
        const heroFrom = this.heroBox()?.nativeElement.offsetHeight
        this.status.set('ready')
        this.collapseHero(heroFrom)
        this.cdr.markForCheck()
      },

      error: (error: ApiError) => {
        const fallbackUuid = this.allWishList[0]?.uuid
        if (error?.status === 404 && !isFallback && fallbackUuid && fallbackUuid !== this.uuid) {
          // The owner's list is gone: show their first one instead (only once)
          this.uuid = fallbackUuid
          this.getWishList(true)

        } else if (error?.status === 404) {
          this.router.navigateByUrl('/', { replaceUrl: true });

        } else {
          // In-page block with a retry button (see the template's `loadError()` section)
          this.status.set('error')
        }

        this.cdr.markForCheck()
      },
    })
  }

  retryLoad() {
    if (this.uuid || this.username) {
      this.getWishList()
    } else {
      // /list: the page starts from the user's lists
      this.status.set('loading')
      this.getAllWishList(true)
    }
  }

  // Shown with the DatePipe only when it can be parsed: an invalid value would make the pipe throw
  // and break the whole template
  get validDateEnd(): string | null {
    const value = this.wishlist?.date_end
    return value && !isNaN(Date.parse(value)) ? value : null
  }

  // Deleting a list takes its products and reservations with it, so it asks first
  openDeleteWishListModal(wishList: any) {
    const modalRef = this.sauModalService.open(CustomDeleteComponent, { size: 'md' });
    modalRef.componentInstance.url = Utils.urls.wishlist;
    modalRef.componentInstance.id = wishList.id;
    modalRef.componentInstance.title = 'Borrar lista';
    modalRef.componentInstance.message = `¿Deseas borrar la lista «${wishList.name}»? Se borrarán también sus productos y reservas, y no se puede deshacer.`;
    modalRef.result.then(() => this.wishListDeleted(wishList), () => { });
  }

  private wishListDeleted(deleted: any) {
    // Doesn't touch `status`: deleting a list from "Mis listas" must not flash the product skeleton
    this.allWishList = this.allWishList.filter((wishList: any) => wishList.id != deleted.id)

    if (this.wishListId == deleted.id) {
      const mainUuid = this.allWishList.find((wishList: any) => wishList.isMain)?.uuid
      this.router.navigateByUrl('/list/' + (mainUuid ?? ''));
    }

    Utils.ToastUtils.success('Lista eliminada', 'La lista de deseos ha sido eliminada correctamente')
    this.cdr.markForCheck()
  }

  /**
   * Opens the share dialog (link + copy + QR with the logo, and native share on supported devices).
   * Replaces the old "copy to clipboard on click" so people see what they're sharing and get a QR.
   */
  openShareModal() {
    const modalRef = this.sauModalService.open(ShareListComponent, { size: 'md' });
    modalRef.componentInstance.url = this.getwishListUrl();
    modalRef.componentInstance.name = this.wishlist?.name || 'Mi lista de deseos';
    modalRef.result.then(() => { }, () => { });
  }

  openProductModal(id: number = 0) {
    const modalRef = this.sauModalService.open(ProductFormComponent, { size: 'lg' });
    modalRef.componentInstance.wishListId = this.wishListId;
    if (id) {
      modalRef.componentInstance.id = id;
    }
    modalRef.result.then(
      (response: any) => this.productUpdate(response, id),
      () => { }
    );
  }

  toggleShowReserveButtons() {
    CardComponent.showReserveButton = !CardComponent.showReserveButton;
    this.showReserveButton = CardComponent.showReserveButton;
    this.cdr.detectChanges()
  }

  productUpdate(response: any, id: number = 0) {
    if (id != 0) { // Update product: same id, so its card is updated in place (no entrance replay)
      this.products.update(list => list.map(product => product.id == id ? { ...product, ...response.product } : product))

    } else { // New product: a new tracked id, so only this card animates in
      this.products.update(list => [...list, response.product])
    }
  }

  openDeleteProductModal(id: number) {
    const modalRef = this.sauModalService.open(CustomDeleteComponent, { size: 'md' });
    modalRef.componentInstance.url = this.deleteUrl;
    modalRef.componentInstance.id = id;
    modalRef.result.then(() => this.deleteProduct(id), () => { });
  }

  deleteProduct(id: number) {
    this.products.update(list => list.filter(product => product.id != id))
  }

  reserveProduct(id: number) {
    this.apiService.save(Utils.urls.product, '', id + '/reserve').subscribe({
      next: (value: any) => {

        this.setReserved(id, value.product.is_reserved)
        Utils.reserveFeedback(!!value.product?.is_reserved, this.isMyWishList)

      },
      error: (error: ApiError) => {
        if (Utils.reserveError(error)) this.setReserved(id, true)
      },
    })
  }

  private setReserved(id: number, isReserved: boolean) {
    this.products.update(list => list.map(product =>
      product.id == id ? { ...product, is_reserved: isReserved } : product))
  }

  editProduct(id: number) {
    this.openProductModal(id)
  }

  openWishlistModal(id: number = 0) {
    const modalRef = this.sauModalService.open(WishlistFormComponent, { size: 'lg' });
    if (id) {
      modalRef.componentInstance.id = id;
    }
    modalRef.result.then(
      (response: any) => this.wishlistUpdate(id, response),
      () => { }
    );
  }

  wishlistUpdate(id: number, response: any) {

    if (id == 0) { // New wish list
      response.wishList.is_new = true // To show animation
      this.allWishList = [...this.allWishList, response.wishList]

    } else { // Update wish list
      const index = this.allWishList.findIndex((wishList: any) => wishList.id == id)
      if (index > -1) {
        this.allWishList[index] = { ...this.allWishList[index], ...response.wishList }
        this.allWishList = [...this.allWishList]
      }

      // Also refresh the list being viewed (hero theme/name/deadline, share URL); the API response
      // doesn't include products, so they're kept from the current state
      if (id == this.wishListId) {
        this.wishlist = { ...this.wishlist, ...response.wishList }
        this.urlToShare = '@' + this.ownerUsername + (this.isMainWishlist ? '' : '/' + encodeURIComponent(WishListComponent.slug(this.wishlist.name)))
        this.dateCounter(this.wishlist.date_end)
      }
    }

    // OnPush + the update arrives from the modal's promise, not a template event
    this.cdr.markForCheck()
    this.cdr.detectChanges()
  }

  getThemeLabel(theme: string): string {
    return ThemeConfig.getTheme(theme).label;
  }

  getThemeClasses(theme: string): string {
    return ThemeConfig.getThemeClasses(theme);
  }

  getHeroClasses(theme: string): string {
    return ThemeConfig.getHeroClasses(theme);
  }

  getThemeOverlay(theme: string): string {
    return ThemeConfig.getTheme(theme).overlayClasses;
  }

  getThemeSubtitle(theme: string): string {
    return ThemeConfig.getTheme(theme).subtitle;
  }

  getPageBackgroundClasses(theme: string): string {
    return ThemeConfig.getPageClasses(theme);
  }

  getBannerImage(theme: string): string {
    return ThemeConfig.getTheme(theme).banner;
  }

  isDarkTheme(theme: string): boolean {
    return ThemeConfig.isDarkTheme(theme);
  }

  dateCounter(dateEnd: string) {

    // Clear the previous list's counter so intervals don't pile up when switching lists
    clearInterval(this.dateCounterInterval)

    if (dateEnd) {

      this.calculateDateEndCounter(dateEnd);

      this.dateCounterInterval = setInterval(() => {
        this.calculateDateEndCounter(dateEnd);
      }, 1000);

    }

  }

  calculateDateEndCounter(dateEnd: string) {
    this.wishlist.date_end_counter = WishListComponent.counterText(dateEnd);
    this.cdr.detectChanges()
  }

  // The deadline is the END of its day: a list stays live the whole day and only reads "Finalizado"
  // once the day has passed. date_end comes as 'yyyy-MM-dd' from the API.
  static counterText(dateEnd: string, now: Date = new Date()): string {
    const endDate = new Date(dateEnd.includes('T') ? dateEnd : dateEnd + 'T23:59:59');
    const timeDiff = endDate.getTime() - now.getTime();

    if (timeDiff <= 0) {
      return 'Finalizado';
    }

    const days = Math.floor(timeDiff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((timeDiff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const minutes = Math.floor((timeDiff % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((timeDiff % (1000 * 60)) / 1000);

    const counterParts: string[] = [];
    if (days > 0) {
      counterParts.push(`${days} día${days !== 1 ? 's' : ''}`);
    }
    counterParts.push(`${hours.toString().padStart(2, '0')}h`);
    counterParts.push(`${minutes.toString().padStart(2, '0')}m`);
    counterParts.push(`${seconds.toString().padStart(2, '0')}s`);

    return counterParts.join(' ');
  }

}
