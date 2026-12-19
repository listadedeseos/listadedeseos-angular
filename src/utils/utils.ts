import { environment } from "../environments/environment";
import { Injectable, Injector } from '@angular/core';
import { AbstractControl } from '@angular/forms';
import { ToastService } from 'ngx-toastr-notifier';

export namespace Utils {
    export const base = environment.apiUrlBase

    export const urls = {
        login: Utils.base + 'login',
        loginGoogle: Utils.base + 'login-google',
        loginGoogleCallback: Utils.base + 'login-google/callback',
        user: Utils.base + 'user',
        userVerify: Utils.base + 'user/verify',
        userEmailVerify: Utils.base + 'user/email/verify',
        userEmailPending: Utils.base + 'user/email/pending',
        userPasswordForgot: Utils.base + 'user/password/forgot',
        userPasswordReset: Utils.base + 'user/password/reset',
        wishlist: Utils.base + 'wishlist',
        wishlistUser: Utils.base + 'wishlist/user',
        product: Utils.base + 'product',
        steam: Utils.base + 'steam',
        amazon: Utils.base + 'amazon',
        contact: Utils.base + 'contact',
        stats: Utils.base + 'stats',
    }

    // Service registry for global access
    let globalInjector: Injector | null = null;

    export function setGlobalInjector(injector: Injector): void {
        globalInjector = injector;
    }

    // Username inputs show a fixed "@" prefix, so drop any "@" the user types or pastes anyway
    // (the API validates usernames as alpha_num)
    export function stripUsernameAt(control: AbstractControl | null): void {
        control?.valueChanges.subscribe((value) => {
            if (typeof value === 'string' && value.startsWith('@')) {
                control.setValue(value.replace(/^@+/, ''), { emitEvent: false });
            }
        });
    }

    // Feedback after reserving / un-reserving a product (wish list, Steam and Amazon cards)
    export function reserveFeedback(isReserved: boolean, isOwner: boolean): void {
        if (isOwner) {
            ToastUtils.success(isReserved ? 'Marcado como reservado' : 'Reserva quitada',
                isReserved ? undefined : 'Vuelve a estar libre para tus invitados.');
        } else if (isReserved) {
            ToastUtils.success('¡Reservado!', 'Nadie más lo regalará. Ya puedes comprarlo.');
        }
    }

    // Returns whether the product turned out to be taken (409: another guest reserved it after this page
    // loaded), so the caller can show it as reserved
    export function reserveError(error?: { status?: number }): boolean {
        if (error?.status === 409) {
            ToastUtils.error('Se te han adelantado', 'Otra persona ya ha reservado este regalo. Elige otro, por favor.');
            return true;
        }
        ToastUtils.error('No se ha podido reservar', 'Inténtalo de nuevo en un momento.');
        return false;
    }

    // Toast utilities with proper service access
    export class ToastUtils {
        private static getToastService(): ToastService | null {
            try {
                if (!globalInjector) {
                    console.warn('Global injector not set. Call Utils.setGlobalInjector() in your app initialization.');
                    return null;
                }
                return globalInjector.get(ToastService, null);
            } catch (error) {
                console.warn('ToastService not available:', error);
                return null;
            }
        }

        // Toast de éxito
        static success(title: string, message?: string, options?: ToastOptions): void {
            const toastService = this.getToastService();
            if (!toastService) {
                console.log(`✅ SUCCESS: ${title}${message ? ` - ${message}` : ''}`);
                return;
            }
            
            toastService.show('success', message || title, title, {
                duration: options?.duration || 3000,
                showClose: options?.showClose ?? true,
                horizontalPosition: options?.horizontalPosition || 'right',
                verticalPosition: options?.verticalPosition || 'top',
                ...options
            });
        }

        // Toast de error
        static error(title: string, message?: string, options?: ToastOptions): void {
            const toastService = this.getToastService();
            if (!toastService) {
                console.error(`❌ ERROR: ${title}${message ? ` - ${message}` : ''}`);
                return;
            }
            
            toastService.show('error', message || title, title, {
                duration: options?.duration || 5000,
                showClose: options?.showClose ?? true,
                horizontalPosition: options?.horizontalPosition || 'right',
                verticalPosition: options?.verticalPosition || 'top',
                ...options
            });
        }
    }

    // Interface para opciones de toast
    interface ToastOptions {
        duration?: number;
        showClose?: boolean;
        horizontalPosition?: 'left' | 'center' | 'right';
        verticalPosition?: 'top' | 'bottom';
        customClass?: string;
        enableHtml?: boolean;
        [key: string]: any;
    }
}