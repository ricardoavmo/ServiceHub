import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';

export const TOKEN_STORAGE_KEY = 'servicehub_jwt_token';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const platformId = inject(PLATFORM_ID);
  const router = inject(Router);

  let authReq = req;
  if (isPlatformBrowser(platformId)) {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (token) {
      authReq = req.clone({
        setHeaders: {
          Authorization: `Bearer ${token}`,
        },
      });
    }
  }

  return next(authReq).pipe(
    catchError((err: unknown) => {
      if (err instanceof HttpErrorResponse && err.status === 401 && isPlatformBrowser(platformId)) {
        localStorage.removeItem(TOKEN_STORAGE_KEY);
        if (!router.url.startsWith('/acceso')) {
          router.navigate(['/acceso']);
        }
      }
      return throwError(() => err);
    }),
  );
};
