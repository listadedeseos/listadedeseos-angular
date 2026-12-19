
import { Component, EventEmitter, Input, Output, ChangeDetectionStrategy, ChangeDetectorRef, inject } from '@angular/core';
import { SAUModalService } from '@some-angular-utils/modal';
import { ReserveConfirmComponent } from '../reserve-confirm/reserve-confirm.component';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { BehaviorSubject, Subscription } from 'rxjs';

@Component({
  selector: 'app-card',
  imports: [
    FontAwesomeModule
],
  templateUrl: './card.component.html',
  styleUrl: './card.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CardComponent {

  @Input() public index: number | undefined;
  @Input() public img: string = '';
  @Input() public aspect: string = 'square';
  @Input() public name: string = '';
  @Input() public price: string = '';
  @Input() public count: number | undefined;

  @Input() public principalUrl: string = '';
  @Input() public principalLabelString: string = '';

  @Input() public secondaryUrl: string | undefined;
  @Input() public secondaryLabelString: string = '';

  @Input() public isLogged: boolean = false;
  @Input() public isMyWishList: boolean = false;

  @Input() public isReserved: boolean | undefined;
  // "Producto visible" unchecked: the API only sends these to the owner and admins
  @Input() public isHidden: boolean = false;

  @Output() public toggleReserve = new EventEmitter<number>()
  @Output() public editProduct = new EventEmitter<any>()
  @Output() public deleteProduct = new EventEmitter<number>()

  // Cambiar de propiedad estática a BehaviorSubject reactivo
  private static _showReserveButtonSubject = new BehaviorSubject<boolean>(false);
  public static showReserveButton$ = CardComponent._showReserveButtonSubject.asObservable();

  public showReserveButton = false;

  public hasEventListener(emitter: EventEmitter<any> | undefined): boolean {
    try {
      return !!(emitter && (emitter as any).observers && (emitter as any).observers.length);
    } catch {
      return false;
    }
  }

  private subscription?: Subscription;

  public parent = CardComponent;

  constructor(private cdr: ChangeDetectorRef) { }

  ngOnInit() {
    // Suscribirse a los cambios del showReserveButton
    this.subscription = CardComponent.showReserveButton$.subscribe(value => {
      this.showReserveButton = value;
      this.cdr.detectChanges();
    });
  }

  ngOnDestroy() {
    if (this.subscription) {
      this.subscription.unsubscribe();
    }
  }

  // Método estático para actualizar el estado
  public static setShowReserveButton(value: boolean) {
    CardComponent._showReserveButtonSubject.next(value);
  }

  // Getter para mantener compatibilidad con código existente
  public static get showReserveButton(): boolean {
    return CardComponent._showReserveButtonSubject.value;
  }

  // Setter para mantener compatibilidad con código existente  
  public static set showReserveButton(value: boolean) {
    CardComponent.setShowReserveButton(value);
  }

  // ---- Reservations ----
  // Guests (anyone who isn't the owner, logged in or not) always see the reserve controls. The owner
  // only sees them when they chose "Mostrar reservas", so the surprise isn't spoiled by default.
  get showReserveUi(): boolean {
    return this.isReserved !== undefined && (!this.isMyWishList || this.showReserveButton);
  }

  private sauModalService = inject(SAUModalService);

  // A guest's reservation can't be undone by them (only the list owner can), so it asks first in a modal
  askReserve() {
    const modalRef = this.sauModalService.open(ReserveConfirmComponent, { size: 'md' });
    modalRef.componentInstance.name = this.name;
    modalRef.componentInstance.img = this.img;
    modalRef.componentInstance.price = this.formattedPrice;
    modalRef.result.then(
      () => this.toggleReserve.emit(),
      () => { } // cancelled
    );
  }

  private static priceFormatter = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });

  // Numeric prices (manual products) are shown as "9,50 €"; already-formatted strings
  // (e.g. from the Steam/Amazon scrapers) are shown untouched
  get formattedPrice(): string {
    if (this.price === null || this.price === undefined || this.price === '') {
      return '';
    }
    const value = Number(this.price);
    return Number.isFinite(value) ? CardComponent.priceFormatter.format(value) : String(this.price);
  }

  onImageError(event: Event) {
    const imgElement = event.target as HTMLImageElement;
    imgElement.src = '/assets/img/empty.webp';
    this.cdr.detectChanges();
  }

}
