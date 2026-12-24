import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, timeout } from 'rxjs';
import { apiUrl } from '../config/env';
import {
  Destinatario,
  GuardarInforme,
  InformeDetalle,
  InformeFila,
  FiltrosAdjuntables,
  OpcionesAdjuntos,
  UsuarioAdjuntable,
  OpcionesInformes,
  PlanAccion,
  ResumenInformes,
} from '../models/auditorias.model';
import { ConsultaTabla } from '../models/paginacion.model';
import { PaginaConResumen, cuerpoConsulta, postPagina } from '../utils/tabla-servidor';

/** Tope de espera al guardar: si el servidor no responde, el formulario muestra el error en vez de quedarse «Guardando…» para siempre. */
const TIEMPO_ESCRITURA_MS = 90_000;

export interface ConsultaInformes extends Partial<ConsultaTabla> {
  agenciaId?: string;
  inspectorId?: string;
  estado?: string;
  calificacion?: string;
  tipoInspeccion?: string;
  destinatario?: string;
  asunto?: string;
  desde?: string;
  hasta?: string;
}

export type PlanConInforme = PlanAccion & { informeId: string; informeNumero: string; agenciaNombre: string };

/** Todo contra el servidor: no hay datos de ejemplo. El estado, las reglas y los permisos los resuelve el backend. */
@Injectable({ providedIn: 'root' })
export class InformesInspeccionService {
  private readonly http = inject(HttpClient);
  private readonly base = '/informes-inspeccion';

  getPagina(c: ConsultaInformes): Observable<PaginaConResumen<InformeFila>> {
    return postPagina<InformeFila>(this.http, apiUrl(`${this.base}/list`), cuerpoConsulta(c, ['agenciaId', 'inspectorId', 'estado', 'aprobado', 'calificacion', 'tipoInspeccion', 'destinatario', 'asunto', 'desde', 'hasta']));
  }

  getResumen(): Observable<ResumenInformes> {
    return this.http.post<ResumenInformes>(apiUrl(`${this.base}/resumen`), {});
  }

  getOpciones(): Observable<OpcionesInformes> {
    return this.http.post<OpcionesInformes>(apiUrl(`${this.base}/opciones`), {});
  }

  getDestinatarios(): Observable<Destinatario[]> {
    return this.http.post<Destinatario[]>(apiUrl(`${this.base}/destinatarios`), {});
  }

  getPlanes(estado: string, page = 1, pageSize = 25): Observable<PaginaConResumen<PlanConInforme>> {
    return postPagina<PlanConInforme>(this.http, apiUrl(`${this.base}/planes/list`), { estado, page, pageSize });
  }

  getDetalle(id: string): Observable<InformeDetalle> {
    return this.http.post<InformeDetalle>(apiUrl(`${this.base}/detail`), { id });
  }

  crear(datos: GuardarInforme): Observable<InformeDetalle> {
    return this.http.post<InformeDetalle>(apiUrl(`${this.base}/create`), datos).pipe(timeout(TIEMPO_ESCRITURA_MS));
  }

  actualizar(datos: GuardarInforme): Observable<InformeDetalle> {
    return this.http.post<InformeDetalle>(apiUrl(`${this.base}/update`), datos).pipe(timeout(TIEMPO_ESCRITURA_MS));
  }

  /** Guarda el informe de forma definitiva: exige la calificación, el jefe de taller validado y las cuatro firmas. */
  guardar(id: string): Observable<InformeDetalle> {
    return this.http.post<InformeDetalle>(apiUrl(`${this.base}/guardar`), { id }).pipe(timeout(TIEMPO_ESCRITURA_MS));
  }

  /** Valida con su contraseña el sello de la agencia del informe: habilita la sección de firmas. */
  validarSello(informeId: string, password: string): Observable<InformeDetalle> {
    return this.http.post<InformeDetalle>(apiUrl(`${this.base}/sello/validar`), { informeId, password }).pipe(timeout(TIEMPO_ESCRITURA_MS));
  }

  /** Regiones, clientes, agencias y roles para filtrar a quién adjuntar. */
  opcionesAdjuntos(): Observable<OpcionesAdjuntos> {
    return this.http.post<OpcionesAdjuntos>(apiUrl(`${this.base}/adjuntos/opciones`), {});
  }

  buscarAdjuntables(filtros: FiltrosAdjuntables): Observable<UsuarioAdjuntable[]> {
    return this.http.post<UsuarioAdjuntable[]>(apiUrl(`${this.base}/adjuntos/buscar`), filtros);
  }

  /** Adjunta usuarios: reciben una notificación cuando el informe se aprueba. */
  adjuntar(informeId: string, userIds: string[]): Observable<InformeDetalle> {
    return this.http.post<InformeDetalle>(apiUrl(`${this.base}/adjuntos/agregar`), { informeId, userIds });
  }

  quitarAdjunto(informeId: string, userId: string): Observable<InformeDetalle> {
    return this.http.post<InformeDetalle>(apiUrl(`${this.base}/adjuntos/quitar`), { informeId, userId });
  }

  firmar(informeId: string, tipo: string, imagen: string, nombre?: string): Observable<InformeDetalle> {
    return this.http.post<InformeDetalle>(apiUrl(`${this.base}/firmar`), { informeId, tipo, imagen, nombre }).pipe(timeout(TIEMPO_ESCRITURA_MS));
  }

  /** Aprueba un informe guardado firmando la recepción (solo Admin y Super Admin). */
  /** Devuelve el informe guardado a su autor (vuelve a borrador) con el motivo. Quien rechaza deja de verlo. */
  rechazar(informeId: string, motivo: string): Observable<{ success: boolean }> {
    return this.http.post<{ success: boolean }>(apiUrl(`${this.base}/rechazar`), { informeId, motivo });
  }

  aprobar(informeId: string, imagen: string): Observable<InformeDetalle> {
    return this.http.post<InformeDetalle>(apiUrl(`${this.base}/aprobar`), { informeId, imagen });
  }

  eliminar(id: string): Observable<{ success: boolean }> {
    return this.http.post<{ success: boolean }>(apiUrl(`${this.base}/delete`), { id });
  }

  seguimientoPlan(planId: string, estado: string, observaciones?: string, evidenciaCumplimiento?: string[]): Observable<InformeDetalle> {
    return this.http.post<InformeDetalle>(apiUrl(`${this.base}/planes/seguimiento`), { planId, estado, observaciones, evidenciaCumplimiento });
  }
}
