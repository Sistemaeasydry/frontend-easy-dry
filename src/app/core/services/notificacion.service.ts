import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, firstValueFrom } from 'rxjs';
import { map, tap, catchError } from 'rxjs/operators';
import { of } from 'rxjs';
import { Notificacion, NotificacionCategoria, NotificacionTipo, Pendiente } from '../models/notificacion.model';
import { apiUrl } from '../config/env';
import { NotificationSocketService, NotificationPayload } from './notification-socket.service';

const TIPO_A_NOTIFICACION_TIPO: Record<string, NotificacionTipo> = {
  INCIDENTE_NUEVO: 'alerta',
  MANTENIMIENTO_VENCIDO: 'alerta',
  STOCK_CRITICO: 'alerta',
  LIMPIEZA_ATRASADA: 'alerta',
  LIMPIEZA_RECHAZADA: 'alerta',
  LIMPIEZA_APROBADA: 'exito',
  INCIDENCIA_EN_CAMINO: 'info',
  INCIDENCIA_ATENDIENDO: 'info',
  MANTENIMIENTO_EN_CAMINO: 'info',
  MANTENIMIENTO_ATENDIENDO: 'info',
  DESPACHO_PENDIENTE: 'alerta',
  MAQUINA_DADA_DE_BAJA: 'alerta',
  INCIDENCIA_RESUELTA: 'exito',
  APROBACION_PENDIENTE: 'sistema',
  RETO_CERRADO: 'sistema',
  USUARIO_ACTUALIZADO: 'sistema',
  INCIDENCIA_ASIGNADA: 'info',
  MANTENIMIENTO_ASIGNADO: 'info',
  LIMPIEZA_RECORDATORIO: 'info',
  SERVICIO_DECIDIDO: 'info',
  SERVICIO_ESPECIAL_ASIGNADO: 'info',
  SERVICIO_ESPECIAL_CERRADO: 'info',
  DESPACHO_CONFIRMADO: 'info',
  DESPACHO_FALTANTE: 'alerta',
  INFORME_INSPECCION_APROBADO: 'exito',
  INFORME_INSPECCION_RECHAZADO: 'alerta',
  TAREA_ASIGNADA: 'info',
  TAREA_COMPLETADA: 'info',
  TAREA_REVISADA: 'exito',
  TAREA_DEVUELTA: 'alerta',
  TAREA_CANCELADA: 'info',
  TAREA_REASIGNADA: 'info',
  TAREA_VENCIDA: 'alerta',
  UBICACION_FALTANTE: 'alerta',
};

/** Módulo funcional de cada tipo de notificación del backend, para agrupar/filtrar por área. */
const CATEGORIA_POR_TIPO: Record<string, NotificacionCategoria> = {
  STOCK_CRITICO: 'inventario',
  DESPACHO_PENDIENTE: 'inventario',
  DESPACHO_FALTANTE: 'inventario',
  INCIDENTE_NUEVO: 'mantenimiento',
  INCIDENCIA_ASIGNADA: 'mantenimiento',
  INCIDENCIA_RESUELTA: 'mantenimiento',
  MANTENIMIENTO_ASIGNADO: 'mantenimiento',
  MANTENIMIENTO_VENCIDO: 'mantenimiento',
  APROBACION_PENDIENTE: 'aprobaciones',
  LIMPIEZA_RECORDATORIO: 'limpieza',
  LIMPIEZA_ATRASADA: 'limpieza',
  LIMPIEZA_RECHAZADA: 'limpieza',
  LIMPIEZA_APROBADA: 'limpieza',
  INCIDENCIA_EN_CAMINO: 'mantenimiento',
  INCIDENCIA_ATENDIENDO: 'mantenimiento',
  MANTENIMIENTO_EN_CAMINO: 'mantenimiento',
  MANTENIMIENTO_ATENDIENDO: 'mantenimiento',
  INCIDENCIA_CANCELADA: 'mantenimiento',
  MAQUINA_DADA_DE_BAJA: 'mantenimiento',
  DESPACHO_CONFIRMADO: 'inventario',
  INFORME_INSPECCION_APROBADO: 'aprobaciones',
  INFORME_INSPECCION_RECHAZADO: 'aprobaciones',
  SERVICIO_DECIDIDO: 'servicios',
  SERVICIO_ESPECIAL_ASIGNADO: 'servicios',
  SERVICIO_ESPECIAL_CERRADO: 'servicios',
  RETO_CERRADO: 'servicios',
  TAREA_ASIGNADA: 'rrhh',
  TAREA_COMPLETADA: 'rrhh',
  TAREA_REVISADA: 'rrhh',
  TAREA_DEVUELTA: 'rrhh',
  TAREA_CANCELADA: 'rrhh',
  TAREA_REASIGNADA: 'rrhh',
  TAREA_VENCIDA: 'rrhh',
  UBICACION_FALTANTE: 'rrhh',
  HORARIO_INCIDENCIA: 'rrhh',
  DOTACION_POR_ENTREGAR: 'rrhh',
  COMUNICADO_RRHH: 'rrhh',
  SOLICITUD_RRHH: 'rrhh',
};

const ENLACE_POR_ENTIDAD: Record<string, { enlace: string; enlaceLabel: string }> = {
  MAQUINARIA: { enlace: '/maquinaria', enlaceLabel: 'Ir al Taller' },
  INSUMO: { enlace: '/inventario', enlaceLabel: 'Ver Inventario' },
  SOLICITUD_APROBACION: { enlace: '/aprobaciones', enlaceLabel: 'Revisar Solicitud' },
  MOVIMIENTO_INVENTARIO: { enlace: '/envios', enlaceLabel: 'Confirmar Recepción' },
  SERVICIO_LAVADO: { enlace: '/servicios', enlaceLabel: 'Ver Servicio' },
  SERVICIO_ESPECIAL: { enlace: '/servicios', enlaceLabel: 'Ver Servicio Especial' },
  RETO: { enlace: '/productividad', enlaceLabel: 'Ver Retos' },
  USUARIO: { enlace: '/usuarios', enlaceLabel: 'Ver Usuario' },
  ROL: { enlace: '/usuarios', enlaceLabel: 'Ver Roles' },
  AGENCIA: { enlace: '/sucursales', enlaceLabel: 'Ver Agencia' },
  INFORME_INSPECCION: { enlace: '/informes-inspeccion', enlaceLabel: 'Ver informe' },
  TAREA_RRHH: { enlace: '/rrhh/tareas', enlaceLabel: 'Ver tarea' },
  SOLICITUD_RRHH: { enlace: '/rrhh/solicitudes', enlaceLabel: 'Ver solicitud' },
  COMUNICADO_RRHH: { enlace: '/rrhh/comunicaciones', enlaceLabel: 'Ver comunicado' },
  BODEGA: { enlace: '/inventario', enlaceLabel: 'Ver bodega' },
};

@Injectable({
  providedIn: 'root'
})
export class NotificacionService {
  private http = inject(HttpClient);
  private socket = inject(NotificationSocketService);
  private notificacionesSubject = new BehaviorSubject<Notificacion[]>([]);
  public notificaciones$ = this.notificacionesSubject.asObservable();

  constructor() {
    // Mientras el socket esté conectado (AuthService lo arma en login/arranque de sesión), cada
    // notificación nueva se antepone a la lista en memoria, sin volver a pedir todo el historial.
    this.socket.onNuevaNotificacion.subscribe((payload) => {
      const actuales = this.notificacionesSubject.value;
      this.notificacionesSubject.next([this.mapearPayload(payload), ...actuales]);
    });
  }

  private mapear(n: any): Notificacion {
    const fechaObj = n.createdAt ? new Date(n.createdAt) : new Date();
    const enlaceInfo = n.entidadTipo ? ENLACE_POR_ENTIDAD[n.entidadTipo] : undefined;
    const tipoBackend = typeof n.tipo === 'string' ? n.tipo : undefined;
    return {
      id: n.id,
      titulo: n.titulo,
      mensaje: n.mensaje,
      tipo: TIPO_A_NOTIFICACION_TIPO[n.tipo] || 'info',
      tipoBackend,
      categoria: (tipoBackend && CATEGORIA_POR_TIPO[tipoBackend]) || 'general',
      fecha: fechaObj.toISOString().split('T')[0],
      hora: fechaObj.toTimeString().substring(0, 5),
      timestamp: fechaObj.getTime(),
      leida: !!n.leida,
      // El informe se abre directo: la notificación trae su id.
      // El informe y la tarea se abren directo: la notificación trae su id.
      enlace:
        n.entidadTipo === 'INFORME_INSPECCION' && (n.entidadId || n.data?.informeId) ? `${enlaceInfo?.enlace}/${n.entidadId || n.data.informeId}`
        : n.entidadTipo === 'TAREA_RRHH' && (n.entidadId || n.data?.tareaId) ? `${enlaceInfo?.enlace}/${n.entidadId || n.data.tareaId}`
        : n.entidadTipo === 'SOLICITUD_RRHH' && (n.entidadId || n.data?.solicitudId) ? `${enlaceInfo?.enlace}/${n.entidadId || n.data.solicitudId}`
        : enlaceInfo?.enlace,
      enlaceLabel: enlaceInfo?.enlaceLabel,
    };
  }

  /** La notificación recién llegada por WebSocket todavía no tiene `id` real de BD: se arma una temporal. */
  private mapearPayload(n: NotificationPayload): Notificacion {
    return this.mapear({ ...n, id: `live-${Date.now()}-${Math.random().toString(36).slice(2)}` });
  }

  /** Historial paginado; los filtros se aplican en el servidor para recorrer todo el historial. */
  getNotificacionesPagina(params: { page: number; pageSize: number; tipos?: string[] }): Observable<{
    items: Notificacion[];
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
  }> {
    return this.http.post<any>(apiUrl('/notifications/list'), params).pipe(
      map((res) => {
        const items = Array.isArray(res?.items) ? res.items : [];
        return {
          items: items.map((n: any) => this.mapear(n)),
          total: Number(res?.total || 0),
          page: Number(res?.page || params.page),
          pageSize: Number(res?.pageSize || params.pageSize),
          totalPages: Number(res?.totalPages || 0),
        };
      }),
    );
  }

  /** Historial real del usuario (hasta 100 más recientes), desde la tabla de notificaciones. */
  getNotificaciones(): Observable<Notificacion[]> {
    return this.http.post<any>(apiUrl('/notifications/list'), { pageSize: 100 }).pipe(
      map((res) => {
        const items = Array.isArray(res) ? res : (res?.items || res?.data || []);
        return items.map((n: any) => this.mapear(n));
      }),
      tap((items) => this.notificacionesSubject.next(items)),
      catchError(() => of(this.notificacionesSubject.value)),
    );
  }

  /** Cuántas notificaciones sin leer tiene el usuario (para el badge de la campanita). */
  getResumen(): Observable<{ pendientes: number }> {
    return this.http.post<any>(apiUrl('/notifications/resumen'), {}).pipe(
      map((res) => ({ pendientes: Number(res?.pendientes || 0) })),
      catchError(() => of({ pendientes: 0 })),
    );
  }

  /**
   * Pendientes operativos del usuario (lo que sigue mal ahora: stock, incidentes, preventivos vencidos), ya acotados por el
   * servidor a su alcance y a lo que su rol puede ver. Devuelve `null` si el rol no tiene acceso a ninguno de esos orígenes.
   */
  getPendientes(): Observable<Pendiente[] | null> {
    return this.http.post<any>(apiUrl('/analytics/pendientes'), {}, { headers: { 'X-Silent-Fallback': '1' } }).pipe(
      map((res) => (Array.isArray(res?.pendientes) ? res.pendientes : []).map((p: any): Pendiente => ({
        id: String(p.id),
        grupo: p.grupo === 'stock' ? 'stock' : 'mantenimiento',
        severidad: p.severidad === 'critica' || p.severidad === 'advertencia' ? p.severidad : 'info',
        titulo: p.titulo,
        detalle: p.detalle,
        origen: p.origen ?? null,
        agencia: p.agencia ?? null,
        pulidor: p.pulidor ?? null,
        region: p.region ?? null,
        estado: p.estado,
        timestamp: p.fecha ? new Date(p.fecha).getTime() : 0,
        enlace: p.grupo === 'stock' ? '/inventario' : '/maquinaria',
        enlaceLabel: p.grupo === 'stock' ? 'Ver Inventario' : 'Ir al Taller',
      }))),
      catchError(() => of(null)),
    );
  }

  recargar(): void {
    this.getNotificaciones().subscribe();
  }

  async marcarComoLeida(id: string | number): Promise<void> {
    const current = this.notificacionesSubject.value;
    const idx = current.findIndex((n) => String(n.id) === String(id));
    if (idx !== -1) {
      const actualizado = [...current];
      actualizado[idx] = { ...actualizado[idx], leida: true };
      this.notificacionesSubject.next(actualizado);
    }
    // Las que llegaron por WS ("live-...") todavía no tienen id real de BD: nada que marcar en el servidor.
    if (String(id).startsWith('live-')) return;
    try {
      await firstValueFrom(this.http.post(apiUrl('/notifications/marcar-leida'), { notificacionId: id }));
    } catch {
      // Sin red: queda marcada localmente, se reconcilia en la próxima carga.
    }
  }

  async marcarTodasComoLeidas(): Promise<void> {
    this.notificacionesSubject.next(this.notificacionesSubject.value.map((n) => ({ ...n, leida: true })));
    try {
      await firstValueFrom(this.http.post(apiUrl('/notifications/marcar-todas-leidas'), {}));
    } catch {
      // Sin red: queda marcado localmente, se reconcilia en la próxima carga.
    }
  }
}
