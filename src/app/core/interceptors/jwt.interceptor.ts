import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';

/** Identificador estable de este navegador: el backend cuenta el límite de peticiones por dispositivo y no por IP compartida. */
function idDispositivo(): string {
  const clave = 'easydry_device_id';
  try {
    let id = localStorage.getItem(clave);
    if (!id) {
      id = (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`);
      localStorage.setItem(clave, id);
    }
    return id;
  } catch {
    return '';
  }
}

/**
 * EasyDry® Web — Interceptor JWT
 * Adjunta Bearer, renueva el token antes de vencer y reintenta una vez en 401.
 */
export const jwtInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);

  const isAuthEndpoint = /\/auth\/(login|refresh|logout)(?:\?|$)/.test(req.url);
  const skipRefresh =
    isAuthEndpoint ||
    req.headers.has('X-Skip-Auth-Refresh') ||
    req.headers.has('x-skip-auth-refresh');

  const attachAuth = (token: string | null) => {
    const requestId =
      req.headers.get('X-Request-Id') ||
      `web_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;

    let headers = req.headers.set('X-Request-Id', requestId);
    const dispositivo = idDispositivo();
    if (dispositivo) headers = headers.set('X-Device-Id', dispositivo);
    if (token && !isAuthEndpoint) {
      headers = headers.set('Authorization', `Bearer ${token}`);
    }
    return req.clone({ headers });
  };

  const sendWithCurrentToken = () =>
    next(attachAuth(authService.getAccessToken())).pipe(
      catchError((error: HttpErrorResponse) => {
        if (skipRefresh || error.status !== 401 || !authService.hasSession()) {
          return throwError(() => error);
        }

        return authService.refreshSession().pipe(
          switchMap(ok => {
            if (!ok) {
              // Solo se cierra la sesión si el servidor la rechazó. Un corte de red o un 5xx no deben sacar al usuario.
              if (authService.refreshRechazado()) authService.logout('expirada');
              return throwError(() => error);
            }
            return next(attachAuth(authService.getAccessToken()));
          })
        );
      })
    );

  if (
    !skipRefresh &&
    authService.isLoggedIn() &&
    authService.isAccessTokenExpiringSoon()
  ) {
    return authService.refreshSession().pipe(
      switchMap(ok => {
        if (!ok && authService.refreshRechazado()) {
          authService.logout('expirada');
          return throwError(
            () => new HttpErrorResponse({ status: 401, statusText: 'Sesión expirada' })
          );
        }
        return sendWithCurrentToken();
      })
    );
  }

  return sendWithCurrentToken();
};
