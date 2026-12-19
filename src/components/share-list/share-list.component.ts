import { AfterViewInit, Component, ElementRef, Input, inject, viewChild } from '@angular/core';
import { ModalRef } from '@some-angular-utils/modal';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { ClipboardModule } from '@angular/cdk/clipboard';
import { Utils } from '../../utils/utils';
import * as QRCode from 'qrcode';

/**
 * Share dialog for a wish list, opened via SAUModalService from WishListComponent.
 * Shows the public link (with a copy button), a QR code with the app logo in the centre, and —
 * on browsers that support it (mostly mobile) — a "Compartir" button that opens the native share
 * sheet (`navigator.share`). On the rest, sharing falls back to copying the link.
 * It performs no API calls; `dismiss()` just closes it.
 */
@Component({
  selector: 'app-share-list',
  imports: [FontAwesomeModule, ClipboardModule],
  templateUrl: './share-list.component.html',
})
export class ShareListComponent implements AfterViewInit {

  /** Full public URL of the list, e.g. https://listadedeseos.es/@laura/cumpleanos */
  @Input() url = '';
  /** List name, shown in the copy and used as the native-share title */
  @Input() name = '';

  readonly qrCanvas = viewChild<ElementRef<HTMLCanvasElement>>('qr');

  private modalRef = inject<ModalRef<ShareListComponent>>(ModalRef);

  /** The native share sheet exists only on browsers that implement it (mostly mobile). */
  get canNativeShare(): boolean {
    return typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  }

  ngAfterViewInit(): void {
    this.renderQr();
  }

  async renderQr(): Promise<void> {
    const el = this.qrCanvas()?.nativeElement;
    if (!el || !this.url) {
      return;
    }
    try {
      await QRCode.toCanvas(el, this.url, {
        errorCorrectionLevel: 'H', // tolerates the logo covering the centre
        margin: 1,
        width: 220,
        color: { dark: '#232019', light: '#ffffff' },
      });
      this.drawLogo(el);
    } catch {
      // A QR we can't draw just isn't shown; the link above it still works.
    }
  }

  /** Draws the app logo in a white rounded badge at the centre of the QR. */
  private drawLogo(el: HTMLCanvasElement): void {
    const ctx = el.getContext('2d');
    if (!ctx) {
      return;
    }
    const size = el.width;
    const centre = size / 2;
    const badge = Math.round(size * 0.26);
    const logo = Math.round(size * 0.2);

    ctx.fillStyle = '#ffffff';
    this.roundRect(ctx, centre - badge / 2, centre - badge / 2, badge, badge, Math.round(badge * 0.22));
    ctx.fill();

    const img = new Image();
    img.onload = () => ctx.drawImage(img, centre - logo / 2, centre - logo / 2, logo, logo);
    img.src = '/assets/icon/logo.svg';
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
  ): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  copied(): void {
    Utils.ToastUtils.success('Enlace copiado', 'El enlace de la lista se ha copiado al portapapeles');
  }

  async nativeShare(): Promise<void> {
    if (!this.canNativeShare) {
      this.fallbackCopy();
      return;
    }
    try {
      await navigator.share({
        title: this.name || 'Lista de Deseos',
        text: `Mira mi lista de deseos: ${this.name}`,
        url: this.url,
      });
    } catch {
      // The user cancelled the native share sheet — nothing to do.
    }
  }

  private async fallbackCopy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.url);
      this.copied();
    } catch {
      // Clipboard unavailable; the visible link can still be copied by hand.
    }
  }

  close(): void {
    this.modalRef.dismiss();
  }
}
