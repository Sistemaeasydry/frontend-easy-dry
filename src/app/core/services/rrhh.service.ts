import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { apiUrl } from '../config/env';

export type EstadoTarea = 'PENDIENTE' | 'COMPLETADA' | 'REVISADA' | 'CANCELADA';
export type TipoMarca = 'ENTRADA' | 'SALIDA';
export type Verificacion = 'VERIFICADA' | 'SIN_VERIFICAR' | 'SIN_REFERENCIA';

export interface AdjuntoTareaApi {
  id: string;
  etapa: 'ASIGNACION' | 'RESPUESTA';
  key: string;
  nombre: string;
  mime: string;
  tamanioBytes: number;
  tipo: 'IMAGEN' | 'VIDEO' | 'DOCUMENTO';
}

export interface TareaApi {
  id: string;
  numero: string;
  titulo: string;
  descripcion: string;
  fechaLimite: string | null;
  estado: EstadoTarea;
  vencida: boolean;
  asignadoA: { id: string; nombre: string; agencia: string | null; activo: boolean; departamento?: string | null; nivel?: string | null };
  asignadoPor: { id: string; nombre: string };
  respuesta: string | null;
  creadaEn: string;
  completadaEn: string | null;
  revisadaEn: string | null;
  canceladaEn: string | null;
  motivoCancelacion: string | null;
  origen: { informeId: string; numero: string | null } | null;
  /** La reasignó o la tuvo y ahora es de otra persona: la ve «Reasignada», solo para consulta. */
  reasignadaPorMi: boolean;
  /** Quien mira puede pasarla a otra persona ahora (el servidor aplica las reglas de las tareas de informe). */
  puedeReasignar: boolean;
  adjuntos: AdjuntoTareaApi[];
  historial: Array<{ id: string; accion: string; actor: string; detalle: string | null; fecha: string }>;
}

export interface PersonaAsignable {
  id: string;
  nombre: string;
  rol: string;
  agencia: string | null;
}

/** Archivo ya subido al almacenamiento, listo para enviarse con la tarea. */
export interface ArchivoSubido {
  url: string;
  nombre: string;
}

export interface FiltroTareas {
  estado?: EstadoTarea;
  soloVencidas?: boolean;
  asignadoAId?: string;
}

export interface EstadoTimbrada {
  ahora: string;
  dia: string;
  /** La marca que correspondería ahora según su horario; null si hoy no puede timbrar. */
  tipoActual: TipoMarca | null;
  puedeTimbrar: boolean;
  /** false = su rol no está obligado a timbrar: no hay ventana ni evaluación, solo se registra la hora. */
  obligatoria: boolean;
  /** Por qué no puede timbrar ahora (día libre o fuera de la ventana del horario). */
  motivoBloqueo: string | null;
  horario: { trabaja: boolean; entrada: string; salida: string };
  /** Entrada del horario antes de que un permiso aprobado la moviera (la entrada de hoy ya viene movida en `horario`); null si no hay permiso. */
  entradaOriginal?: string | null;
  ventanas: { entrada: { desde: string; hasta: string }; salida: { desde: string; hasta: string } } | null;
  toleranciaMin: number;
  ventanaMin: number;
  /** Salidas con permiso de hoy: con una sin regreso no puede timbrar su salida. */
  permisosSalida: PermisoSalidaApi[];
  marcasHoy: Array<{ id: string; tipo: TipoMarca; marcadaEn: string; verificacion: Verificacion; distanciaM: number | null }>;
  /** true si debe mandar su ubicación; si no, basta la foto. */
  exigeUbicacion: boolean;
  precisionMaxM: number;
  /** Dónde se valida: su bodega, su agencia asignada o cualquier agencia con ubicación. */
  modo: 'BODEGA' | 'AGENCIA_ASIGNADA' | 'CUALQUIER_AGENCIA';
  radioM: number;
  sitios: Array<{ tipo: 'AGENCIA' | 'BODEGA'; nombre: string; radioM: number; tieneUbicacion: boolean }>;
}

export interface DatosTimbrada {
  fotoUrl: string;
  latitud?: number;
  longitud?: number;
  precisionM?: number;
  horaDispositivo?: string;
  origen: 'WEB' | 'APP';
}

export interface ResultadoTimbrada {
  id: string;
  tipo: TipoMarca;
  marcadaEn: string;
  verificacion: Verificacion;
  distanciaM: number | null;
  radioM: number | null;
  sitio: { tipo: 'AGENCIA' | 'BODEGA'; nombre: string } | null;
  mensaje: string;
  /** La marca se aceptó, pero hay algo que decirle a la persona (entrada antes de su hora). */
  alerta: string | null;
}

export interface TimbradaApi {
  id: string;
  userId: string;
  persona: string;
  rol: string;
  tipo: TipoMarca;
  /** AAAA-MM-DD (día en Ecuador). */
  dia: string;
  marcadaEn: string;
  horaDispositivo: string | null;
  origen: 'WEB' | 'APP';
  fotoKey: string;
  latitud: number | null;
  longitud: number | null;
  precisionM: number | null;
  verificacion: Verificacion;
  sitio: { tipo: 'AGENCIA' | 'BODEGA'; nombre: string; direccion?: string | null; latitud?: number | null; longitud?: number | null } | null;
  distanciaM: number | null;
  radioM: number | null;
}

/** Cómo le fue a una persona un día frente a su horario. */
export type EstadoDia =
  | 'SIN_HORARIO' | 'DIA_LIBRE' | 'PENDIENTE' | 'EN_CURSO' | 'SIN_MARCA' | 'INCOMPLETO'
  | 'CUMPLE' | 'ATRASO' | 'ENTRADA_TEMPRANA' | 'SALIDA_ANTICIPADA' | 'SALIDA_TARDIA'
  /** Su rol no está obligado a timbrar: ese día no marcó, o marcó y solo se muestra la hora. */
  | 'NO_OBLIGATORIO' | 'REGISTRADO'
  /** Salió con permiso y no regresó: no se le exige la salida y el tiempo cuenta hasta la hora del permiso. */
  | 'CON_PERMISO';

export type Puntualidad = 'A_TIEMPO' | 'MUY_ANTES' | 'ATRASADO';

export interface EvaluacionDiaApi {
  userId: string;
  dia: string;
  estado: EstadoDia;
  observaciones: EstadoDia[];
  horario: { entrada: string; salida: string } | null;
  entradaReal: string | null;
  salidaReal: string | null;
  /** Estado de cada marca frente al horario; null si no hay marca o ese día no se juzga. */
  puntualidadEntrada: Puntualidad | null;
  puntualidadSalida: Puntualidad | null;
  /** Minutos respecto a la hora del horario: positivo = después, negativo = antes. */
  minutosEntrada: number | null;
  minutosSalida: number | null;
  horasReales: number | null;
  horasDentroHorario: number | null;
  minutosDespuesSalida: number | null;
  /** Horas que marca el horario ese día; null en día libre o sin horario. */
  horasProgramadas: number | null;
  /** Salidas con permiso del día; `hasta` nulo = no regresó. */
  permisos: PermisoSalidaApi[];
  /** Permiso de entrada que dio el jefe por la mañana: su entrada de hoy pasó a `hasta`. */
  permisoEntrada?: { id: string; hasta: string } | null;
  /** Minutos de permiso con regreso, ya descontados de las horas trabajadas. */
  minutosPermiso: number | null;
}

export interface PermisoSalidaApi { id: string | null; desde: string; hasta: string | null }

export interface DiaHorario { trabaja: boolean; entrada: string; salida: string }
/** Siete días, de lunes a domingo. */
export type SemanaHorario = DiaHorario[];

export interface AjusteHorarioApi {
  toleranciaMin: number;
  ventanaMin: number;
  proximoCambio: { vigenteDesde: string; toleranciaMin: number; ventanaMin: number } | null;
}

export interface HorarioPersonaApi {
  semana: SemanaHorario;
  porDefecto: boolean;
  proximoCambio: { vigenteDesde: string; semana: SemanaHorario } | null;
}

/** Sábado o domingo que la persona trabaja solo esa vez (el horario semanal no cambia). */
export interface FinDeSemanaApi { id: string; fecha: string; entrada: string; salida: string; motivo: string; hoy: boolean }

export interface HorarioEquipoApi extends HorarioPersonaApi { id: string; nombre: string; rol: string; departamento?: string | null; nivel?: string | null; finesDeSemana: FinDeSemanaApi[];
  /** Lo de hoy: sus marcas y salidas con permiso. */
  hoy?: { entrada: string | null; salida: string | null; permisos: PermisoSalidaApi[] } }

export interface CambioHorarioApi {
  id: string;
  creadoEn: string;
  actor: string;
  vigenteDesde: string;
  motivo: string;
  dias: SemanaHorario;
  anterior: SemanaHorario;
}

export interface CambioAjusteApi {
  id: string;
  creadoEn: string;
  actor: string;
  vigenteDesde: string;
  motivo: string;
  toleranciaMin: number;
  ventanaMin: number;
  anterior: { toleranciaMin: number; ventanaMin: number } | null;
}

export interface PersonaEquipo {
  departamento?: string | null;
  nivel?: string | null;
  /** Región de la persona (Sierra, Costa…): la propia o la de su agencia. */
  region?: string | null;
  /** Agencia fija de la persona; null si no tiene (móvil, administración, bodega). */
  agencia?: string | null;
  id: string;
  nombre: string;
  rol: string;
}

export interface SitioConUbicacion {
  tipo: 'AGENCIA' | 'BODEGA';
  id: string;
  codigo: string;
  nombre: string;
  regionId: string | null;
  activo: boolean;
  latitud: number | null;
  longitud: number | null;
  radioM: number;
}

export interface ComunicadoApi {
  id: string;
  numero: number;
  titulo: string;
  mensaje: string;
  paraTodos: boolean;
  /** Clave de la imagen del comunicado (se pide con URL firmada); null si no tiene. */
  imagenKey: string | null;
  creadoPorId: string;
  creadoPorNombre: string;
  creadoPorRol: string;
  createdAt: string;
  /** Agencias, regiones y roles con los que se dirigió (vacíos si fue para todos o para personas sueltas). */
  segmentos: { agencias: string[]; regiones: string[]; roles: string[] };
  /** Le llegó a quien mira: se dirigió a todos o él está entre las personas elegidas. */
  paraMi: boolean;
  cantidadDestinatarios: number;
  /** Nombres de las personas elegidas (vacío si fue para todo el personal). */
  destinatarios: string[];
}

export type TipoSolicitud = 'PERMISO' | 'VACACIONES' | 'ADELANTO' | 'PRESTAMO' | 'PAGO_VACACIONES' | 'CERTIFICADO_LABORAL';
export type EstadoSolicitud = 'PENDIENTE' | 'APROBADA' | 'PAGADA' | 'RECHAZADA' | 'CANCELADA';

export interface SolicitudApi {
  id: string;
  numero: string;
  tipo: TipoSolicitud;
  estado: EstadoSolicitud;
  solicitante: { id: string; nombre: string; rol: string; agencia: string | null };
  motivo: string;
  permisoTipo: string | null;
  desde: string | null;
  hasta: string | null;
  dias: number | null;
  monto: number | null;
  montoAprobado: number | null;
  tratamiento: string | null;
  resueltaPor: string | null;
  resueltaEn: string | null;
  comentario: string | null;
  pagadaPor: string | null;
  pagadaEn: string | null;
  fechaPago: string | null;
  notaPago: string | null;
  canceladaEn: string | null;
  creadaEn: string;
  /** Solo en la vista de gestión. */
  esMia?: boolean;
  puedeResolver?: boolean;
}

export interface SolicitudDetalleApi extends SolicitudApi {
  adjuntos: Array<{ id: string; etapa: 'RESPALDO' | 'PAGO'; key: string; nombre: string; mime: string; tamanioBytes: number; tipo: 'IMAGEN' | 'VIDEO' | 'DOCUMENTO' }>;
  historial: Array<{ id: string; accion: string; estadoAnterior: EstadoSolicitud | null; estadoNuevo: EstadoSolicitud; usuarioNombre: string; rol: string; detalle: string | null; createdAt: string }>;
  avisos: Array<{ numero: string; tipo: TipoSolicitud; estado: EstadoSolicitud }>;
  permisos: { puedeCancelar: boolean; puedeResolver: boolean; puedePagar: boolean };
}

export interface FiltroSolicitudes {
  page?: number;
  pageSize?: number;
  tipo?: TipoSolicitud;
  estado?: EstadoSolicitud;
  bandeja?: 'PENDIENTES' | 'POR_PAGAR';
  userId?: string;
  q?: string;
  desde?: string;
  hasta?: string;
}

export interface PaginaSolicitudes {
  total: number;
  page: number;
  pageSize: number;
  items: SolicitudApi[];
  resumen?: { pendientes: number; porPagar: number };
}

export interface CrearSolicitud {
  tipo: TipoSolicitud;
  permisoTipo?: string;
  desde?: string;
  hasta?: string;
  dias?: number;
  monto?: number;
  motivo?: string;
  adjuntos?: Array<{ url: string; nombre: string }>;
}

export interface PaginaComunicados {
  total: number;
  page: number;
  pageSize: number;
  items: ComunicadoApi[];
}

/** Cliente de RRHH: ubicaciones, timbradas y tareas del personal. */
@Injectable({ providedIn: 'root' })
export class RrhhService {
  private readonly http = inject(HttpClient);
  private readonly base = '/rrhh';

  private post<T>(ruta: string, cuerpo: object = {}): Observable<T> {
    return this.http.post<T>(apiUrl(`${this.base}/${ruta}`), cuerpo);
  }

  // ───────────── Solicitudes: las pide cualquier persona; las gestionan Talento Humano, Admin y Super Admin ─────────────

  private solicitud<T>(ruta: string, cuerpo: object = {}): Observable<T> {
    return this.http.post<T>(apiUrl(`${this.base}/solicitudes/${ruta}`), cuerpo);
  }

  crearSolicitud(datos: CrearSolicitud): Observable<SolicitudDetalleApi> { return this.solicitud('crear', datos); }
  misSolicitudes(filtro: FiltroSolicitudes = {}): Observable<PaginaSolicitudes> { return this.solicitud('mias', filtro); }
  gestionSolicitudes(filtro: FiltroSolicitudes = {}): Observable<PaginaSolicitudes> { return this.solicitud('gestion', filtro); }
  detalleSolicitud(id: string): Observable<SolicitudDetalleApi> { return this.solicitud('detalle', { id }); }
  cancelarSolicitud(id: string): Observable<SolicitudDetalleApi> { return this.solicitud('cancelar', { id }); }
  aprobarSolicitud(datos: { id: string; comentario?: string; montoAprobado?: number; tratamiento?: string }): Observable<SolicitudDetalleApi> { return this.solicitud('aprobar', datos); }
  rechazarSolicitud(id: string, motivo: string): Observable<SolicitudDetalleApi> { return this.solicitud('rechazar', { id, motivo }); }
  pagarSolicitud(datos: { id: string; fechaPago?: string; nota?: string; evidencias: Array<{ url: string; nombre: string }> }): Observable<SolicitudDetalleApi> { return this.solicitud('pagar', datos); }
  exportarSolicitudes(filtro: FiltroSolicitudes = {}): Observable<{ filas: SolicitudApi[]; truncado: boolean }> { return this.solicitud('exportar', filtro); }

  // ───────────── Comunicaciones: las ve todo el personal; publican Talento Humano, Admin y Super Admin ─────────────

  comunicados(page = 1, pageSize = 20): Observable<PaginaComunicados> {
    return this.post('comunicados/list', { page, pageSize });
  }

  personalComunicados(): Observable<PersonaAsignable[]> {
    return this.post('comunicados/personal');
  }

  crearComunicado(datos: { titulo: string; mensaje: string; paraTodos: boolean; userIds?: string[]; agenciaIds?: string[]; regionIds?: string[]; roles?: string[]; imagenUrl?: string }): Observable<{ id: string; numero: number; notificados: number }> {
    return this.post('comunicados/create', datos);
  }

  opcionesComunicados(): Observable<{ agencias: Array<{ id: string; nombre: string }>; regiones: Array<{ id: string; nombre: string }>; roles: string[] }> {
    return this.post('comunicados/opciones');
  }

  /** Comunicados que le llegan a la persona y cuyo aviso emergente aún no vio. */
  pendientesComunicados(): Observable<ComunicadoApi[]> {
    return this.post('comunicados/pendientes');
  }

  vistoComunicados(ids: string[]): Observable<{ success: boolean }> {
    return this.post('comunicados/visto', { ids });
  }

  eliminarComunicado(id: string): Observable<{ success: boolean }> {
    return this.post('comunicados/delete', { id });
  }

  // ───────────────────────── Ubicaciones ─────────────────────────

  ubicaciones(): Observable<SitioConUbicacion[]> {
    return this.post('ubicaciones/list');
  }

  guardarUbicacion(sitioTipo: 'AGENCIA' | 'BODEGA', sitioId: string, latitud: number, longitud: number): Observable<SitioConUbicacion> {
    return this.post('ubicaciones/guardar', { sitioTipo, sitioId, latitud, longitud });
  }

  quitarUbicacion(sitioTipo: 'AGENCIA' | 'BODEGA', sitioId: string): Observable<SitioConUbicacion> {
    return this.post('ubicaciones/quitar', { sitioTipo, sitioId });
  }

  // ───────────────────────── Timbradas ─────────────────────────

  estadoTimbrada(): Observable<EstadoTimbrada> {
    return this.post('timbradas/estado', { origen: 'WEB' });
  }

  otorgarPermisoSalida(userId: string, desde: string, motivo?: string): Observable<{ id: string; mensaje: string }> {
    return this.post('timbradas/permiso-salida/otorgar', { userId, desde, ...(motivo ? { motivo } : {}) });
  }

  otorgarPermisoEntrada(userId: string, hasta: string, motivo?: string): Observable<{ id: string; mensaje: string }> {
    return this.post('timbradas/permiso-entrada/otorgar', { userId, hasta, ...(motivo ? { motivo } : {}) });
  }

  regresoPermisoSalida(id: string, hasta: string): Observable<{ mensaje: string }> {
    return this.post('timbradas/permiso-salida/regreso', { id, hasta });
  }

  anularPermisoSalida(id: string): Observable<{ mensaje: string }> {
    return this.post('timbradas/permiso-salida/anular', { id });
  }

  timbrar(datos: DatosTimbrada): Observable<ResultadoTimbrada> {
    return this.post('timbradas/registrar', datos);
  }

  misTimbradas(desde?: string, hasta?: string): Observable<{ filas: TimbradaApi[]; evaluacion: EvaluacionDiaApi[] }> {
    return this.post('timbradas/mias', { desde, hasta });
  }

  timbradasEquipo(desde?: string, hasta?: string, userId?: string): Observable<{ filas: TimbradaApi[]; personas: PersonaEquipo[]; evaluacion: EvaluacionDiaApi[] }> {
    return this.post('timbradas/equipo', { desde, hasta, userId });
  }

  // ───────────────────────── Horarios ─────────────────────────

  miHorario(): Observable<HorarioPersonaApi & { ajuste: AjusteHorarioApi }> {
    return this.post('horarios/mio');
  }

  horariosEquipo(): Observable<{ personas: HorarioEquipoApi[]; ajuste: AjusteHorarioApi }> {
    return this.post('horarios/equipo');
  }

  historialHorario(userId: string): Observable<CambioHorarioApi[]> {
    return this.post('horarios/historial', { userId });
  }

  /** Activa solo por esas fechas (sábados o domingos, desde mañana) a una persona; el horario semanal no cambia. */
  activarFinesDeSemana(userId: string, fechas: string[], entrada: string, salida: string, motivo: string): Observable<{ mensaje: string; creadas: string[] }> {
    return this.post('horarios/fin-semana/activar', { userId, fechas, entrada, salida, motivo });
  }

  /** Quita un fin de semana activado mientras el día no haya llegado. */
  quitarFinDeSemana(id: string): Observable<{ mensaje: string }> {
    return this.post('horarios/fin-semana/quitar', { id });
  }

  /** El nuevo horario rige desde mañana; el servidor guarda la versión anterior intacta. */
  editarHorario(userId: string, dias: SemanaHorario, motivo: string): Observable<HorarioPersonaApi & { mensaje: string }> {
    return this.post('horarios/editar', { userId, dias, motivo });
  }

  ajustesHorario(): Observable<AjusteHorarioApi> {
    return this.post('horarios/ajustes');
  }

  historialAjustes(): Observable<CambioAjusteApi[]> {
    return this.post('horarios/ajustes/historial');
  }

  editarAjuste(toleranciaMin: number, ventanaMin: number, motivo: string): Observable<AjusteHorarioApi & { mensaje: string }> {
    return this.post('horarios/ajustes/editar', { toleranciaMin, ventanaMin, motivo });
  }

  // ───────────────────────── Tareas ─────────────────────────

  misTareas(filtro: FiltroTareas = {}): Observable<TareaApi[]> {
    return this.post('tareas/mias', filtro);
  }

  tareasAsignadas(filtro: FiltroTareas = {}): Observable<TareaApi[]> {
    return this.post('tareas/asignadas', filtro);
  }

  todasLasTareas(filtro: FiltroTareas = {}): Observable<TareaApi[]> {
    return this.post('tareas/todas', filtro);
  }

  sinResponsable(): Observable<TareaApi[]> {
    return this.post('tareas/sin-responsable');
  }

  /** Con `tareaId`, la lista de destinos para reasignar esa tarea (sin quien creó el informe). */
  asignables(tareaId?: string): Observable<PersonaAsignable[]> {
    return this.post('tareas/asignables', tareaId ? { tareaId } : {});
  }

  detalleTarea(id: string): Observable<TareaApi> {
    return this.post('tareas/detalle', { id });
  }

  crearTarea(datos: { titulo: string; descripcion: string; fechaLimite?: string; asignadoAId: string; adjuntos: ArchivoSubido[] }): Observable<TareaApi> {
    return this.post('tareas/crear', datos);
  }

  completarTarea(id: string, respuesta: string, adjuntos: ArchivoSubido[]): Observable<TareaApi> {
    return this.post('tareas/completar', { id, respuesta, adjuntos });
  }

  revisarTarea(id: string, accion: 'APROBAR' | 'DEVOLVER', motivo?: string): Observable<TareaApi> {
    return this.post('tareas/revisar', { id, accion, motivo });
  }

  cancelarTarea(id: string, motivo?: string): Observable<TareaApi> {
    return this.post('tareas/cancelar', { id, motivo });
  }

  reasignarTarea(id: string, asignadoAId: string, motivo?: string): Observable<TareaApi> {
    return this.post('tareas/reasignar', { id, asignadoAId, motivo });
  }
}
