import type { EstadoSolicitud, SolicitudApi, TipoSolicitud } from '../../core/services/rrhh.service';

export const ETIQUETA_TIPO: Record<TipoSolicitud, string> = {
  PERMISO: 'Permiso',
  VACACIONES: 'Vacaciones',
  ADELANTO: 'Anticipo sueldo',
  PRESTAMO: 'Préstamo',
  PAGO_VACACIONES: 'Pago Vacaciones',
  CERTIFICADO_LABORAL: 'Certificado Laboral',
};

/** Las que piden un monto en dólares, y las que terminan en un pago. */
export const conMonto = (t: TipoSolicitud) => t === 'ADELANTO' || t === 'PRESTAMO';
export const conPago = (t: TipoSolicitud) => conMonto(t) || t === 'PAGO_VACACIONES';

export const ETIQUETA_ESTADO: Record<EstadoSolicitud, { nombre: string; clase: string }> = {
  PENDIENTE: { nombre: 'Pendiente', clase: 'badge-warn' },
  APROBADA: { nombre: 'Aprobada', clase: 'badge-info' },
  PAGADA: { nombre: 'Pagada', clase: 'badge-ok' },
  RECHAZADA: { nombre: 'Rechazada', clase: 'badge-danger' },
  CANCELADA: { nombre: 'Cancelada', clase: 'badge-neutral' },
};

export const TIPOS_PERMISO: Array<{ id: string; nombre: string }> = [
  { id: 'MEDICO', nombre: 'Médico' },
  { id: 'PERSONAL', nombre: 'Personal' },
  { id: 'CALAMIDAD', nombre: 'Calamidad doméstica' },
  { id: 'OTRO', nombre: 'Otro' },
];

export const TRATAMIENTOS: Array<{ id: string; nombre: string }> = [
  { id: 'CON_CARGO_VACACIONES', nombre: 'Con cargo a vacaciones' },
  { id: 'RECUPERABLE', nombre: 'Recuperable (se compensa con horas)' },
  { id: 'SIN_SUELDO', nombre: 'Sin sueldo' },
];

export const nombreTipoPermiso = (id: string | null) => TIPOS_PERMISO.find((t) => t.id === id)?.nombre ?? id ?? '';
export const nombreTratamiento = (id: string | null) => TRATAMIENTOS.find((t) => t.id === id)?.nombre ?? id ?? '';
export const etiquetaRol = (rol: string) => (rol || '').replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
export const dinero = (v: number | null) => (v === null || v === undefined ? '' : `$${v.toFixed(2)}`);

/** Lo que pide la solicitud, en una línea («5 días · del 10/12/2026 al 14/12/2026», «$200.00»…). */
export function resumenSolicitud(s: Pick<SolicitudApi, 'tipo' | 'desde' | 'hasta' | 'dias' | 'monto' | 'montoAprobado' | 'permisoTipo'>): string {
  const dia = (d: string | null) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : '');
  switch (s.tipo) {
    case 'VACACIONES': return `${s.dias} día${s.dias === 1 ? '' : 's'} · del ${dia(s.desde)} al ${dia(s.hasta)}`;
    case 'PAGO_VACACIONES': return `Cobrar ${s.dias} día${s.dias === 1 ? '' : 's'}${s.montoAprobado !== null ? ` · ${dinero(s.montoAprobado)}` : ''}`;
    case 'CERTIFICADO_LABORAL': return 'Certificado de trabajo';
    case 'PRESTAMO':
    case 'ADELANTO': return `${dinero(s.monto)}${s.montoAprobado !== null && s.montoAprobado !== s.monto ? ` (aprobado ${dinero(s.montoAprobado)})` : ''}`;
    default: return nombreTipoPermiso(s.permisoTipo);
  }
}
