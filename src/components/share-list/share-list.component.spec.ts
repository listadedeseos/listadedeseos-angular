import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ModalRef } from '@some-angular-utils/modal';
import { ShareListComponent } from './share-list.component';
import { Utils } from '../../utils/utils';

describe('ShareListComponent', () => {
  const modalRef = { close: jasmine.createSpy('close'), dismiss: jasmine.createSpy('dismiss') };

  // navigator.share lives on the prototype, so `delete` can't hide it: shadow it with an own property.
  function setNativeShare(fn: unknown) {
    Object.defineProperty(navigator, 'share', { value: fn, configurable: true, writable: true });
  }

  beforeEach(async () => {
    modalRef.close.calls.reset();
    modalRef.dismiss.calls.reset();
    await TestBed.configureTestingModule({
      imports: [ShareListComponent],
      providers: [provideZonelessChangeDetection(), { provide: ModalRef, useValue: modalRef }],
    }).compileComponents();
  });

  afterEach(() => {
    if (Object.getOwnPropertyDescriptor(navigator, 'share')) {
      delete (navigator as any).share;
    }
  });

  function make(url = 'https://listadedeseos.es/@laura/cumpleanos') {
    const c = TestBed.createComponent(ShareListComponent).componentInstance;
    c.url = url;
    c.name = 'Cumpleaños de Laura';
    return c;
  }

  it('reports native share support based on navigator.share', () => {
    const c = make();
    setNativeShare(undefined);
    expect(c.canNativeShare).toBeFalse();

    setNativeShare(() => Promise.resolve());
    expect(c.canNativeShare).toBeTrue();
  });

  it('opens the native share sheet with the list url when supported', async () => {
    const c = make();
    const share = jasmine.createSpy('share').and.resolveTo(undefined);
    setNativeShare(share);

    await c.nativeShare();

    expect(share).toHaveBeenCalledTimes(1);
    expect(share.calls.mostRecent().args[0].url).toBe('https://listadedeseos.es/@laura/cumpleanos');
  });

  it('falls back to copying the link when native share is unavailable', async () => {
    const c = make();
    setNativeShare(undefined);
    const toast = spyOn(Utils.ToastUtils, 'success');
    const write = spyOn(navigator.clipboard, 'writeText').and.resolveTo();

    await c.nativeShare();

    expect(write).toHaveBeenCalledWith('https://listadedeseos.es/@laura/cumpleanos');
    expect(toast).toHaveBeenCalled();
  });

  it('shows a toast when the link is copied, and closes on dismiss', () => {
    const c = make();
    const toast = spyOn(Utils.ToastUtils, 'success');

    c.copied();
    expect(toast).toHaveBeenCalled();

    c.close();
    expect(modalRef.dismiss).toHaveBeenCalledTimes(1);
  });
});
