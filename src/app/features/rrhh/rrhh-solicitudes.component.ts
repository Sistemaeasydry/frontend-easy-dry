import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { ToastService } from '../../shared/services/toast.service';
import { ConfirmarService } from '../../shared/services/confirmar.service';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import { AuthService } from '../../core/services/auth.service';
import { AdjuntoTareaApi, EstadoSolicitud, FiltroSolicitudes, RrhhService, SolicitudApi, SolicitudDetalleApi, TipoSolicitud } from '../../core/services/rrhh.service';
import { AdjuntoElegido, RrhhAdjuntosComponent } from './rrhh-adjuntos.component';
import { ETIQUETA_ESTADO, ETIQUETA_TIPO, TIPOS_PERMISO, TRATAMIENTOS, conMonto, conPago, dinero, etiquetaRol, nombreTipoPermiso, nombreTratamiento, resumenSolicitud } from './rrhh-solicitudes.modelos';
import { exportarSolicitudesExcel, exportarSolicitudesPdf } from './rrhh-solicitudes-export';

type Pestana = 'mias' | 'gestion';
type Bandeja = '' | 'PENDIENTES' | 'POR_PAGAR';

const TAM_PAGINA = 20;

const mensajeDe = (e: unknown, defecto: string): string => {
  const m = (e as { error?: { message?: string | string[] } } | null)?.error?.message;
  return Array.isArray(m) ? m.join(', ') : m ? String(m) : defecto;
};

const hoyLocal = (): string => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

/**
 * RRHH · Solicitudes. Cualquier persona pide permisos, vacaciones, anticipos, préstamos, pago de vacaciones y certificados laborales
 * y ve las suyas con su historial. Talento Humano, Admin y Super Admin ven las de todo el personal, las aprueban o rechazan y, en
 * anticipos, préstamos y pago de vacaciones, registran el pago con la foto del comprobante. Nada se borra: cada cambio queda en el historial.
 */
@Component({
  selector: 'app-rrhh-solicitudes',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule, ModalComponent, RrhhAdjuntosComponent],
  template: `
    <div class="space-y-5 animate-fade-in">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-100 shadow-easydry">
        <div>
          <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-violet-100 text-violet-800 text-xs font-bold mb-2">
            <i-lucide name="file-text" class="w-3.5 h-3.5" aria-hidden="true"></i-lucide><span>RRHH</span>
          </div>
          <h1 class="text-2xl font-extrabold text-slate-900 font-outfit">Solicitudes</h1>
          <p class="text-slate-500 text-xs mt-1 max-w-2xl">
            @if (pestana === 'gestion') { Las solicitudes de todo el personal. Aprueba o rechaza las pendientes y registra el pago, con la foto del comprobante, de los anticipos, préstamos y pagos de vacaciones aprobados. }
            @else { Pide un permiso, vacaciones, un anticipo de sueldo, un préstamo, el pago de tus vacaciones o un certificado laboral. Talento Humano te responde y aquí queda todo el historial. }
          </p>
        </div>
        @if (pestana === 'mias') {
          <button type="button" class="btn btn-cta w-full sm:w-auto" (click)="abrirNueva()"><i-lucide name="plus" class="w-4 h-4" aria-hidden="true"></i-lucide> Nueva solicitud</button>
        }
      </div>

      @if (gestiona) {
        <div class="flex gap-1 border-b border-slate-200" role="tablist" aria-label="Solicitudes">
          <button type="button" role="tab" [attr.aria-selected]="pestana === 'mias'" class="px-4 min-h-11 text-sm font-bold border-b-2 -mb-px transition-colors" [ngClass]="pestana === 'mias' ? 'border-violet-600 text-violet-800' : 'border-transparent text-slate-500 hover:text-slate-800'" (click)="irA('mias')">Mis solicitudes</button>
          <button type="button" role="tab" [attr.aria-selected]="pestana === 'gestion'" class="px-4 min-h-11 text-sm font-bold border-b-2 -mb-px transition-colors" [ngClass]="pestana === 'gestion' ? 'border-violet-600 text-violet-800' : 'border-transparent text-slate-500 hover:text-slate-800'" (click)="irA('gestion')">
            Gestión
            @if (resumen.pendientes + resumen.porPagar > 0) { <span class="ml-1.5 inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-rose-600 text-white text-[11px] font-extrabold">{{ resumen.pendientes + resumen.porPagar }}</span> }
          </button>
        </div>
      }

      <!-- Filtros -->
      <section class="bg-white rounded-2xl border border-slate-100 shadow-easydry p-4 space-y-3">
        @if (pestana === 'gestion') {
          <div class="flex flex-wrap gap-2" role="group" aria-label="Bandejas">
            <button type="button" class="px-3 min-h-10 rounded-xl text-xs font-bold border" [ngClass]="bandeja === 'PENDIENTES' ? 'bg-amber-100 border-amber-400 text-amber-900' : 'bg-white border-slate-200 text-slate-600'" (click)="elegirBandeja('PENDIENTES')">Pendientes ({{ resumen.pendientes }})</button>
            <button type="button" class="px-3 min-h-10 rounded-xl text-xs font-bold border" [ngClass]="bandeja === 'POR_PAGAR' ? 'bg-sky-100 border-sky-400 text-sky-900' : 'bg-white border-slate-200 text-slate-600'" (click)="elegirBandeja('POR_PAGAR')">Aprobadas por pagar ({{ resumen.porPagar }})</button>
            <button type="button" class="px-3 min-h-10 rounded-xl text-xs font-bold border" [ngClass]="bandeja === '' ? 'bg-violet-100 border-violet-400 text-violet-900' : 'bg-white border-slate-200 text-slate-600'" (click)="elegirBandeja('')">Todas</button>
          </div>
        }
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label class="field-label" for="f-tipo">Tipo</label>
            <select id="f-tipo" class="field" [(ngModel)]="filtroTipo" (ngModelChange)="cargar()">
              <option value="">Todos</option>
              @for (t of tipos; track t.id) { <option [value]="t.id">{{ t.nombre }}</option> }
            </select>
          </div>
          @if (!bandeja) {
            <div>
              <label class="field-label" for="f-estado">Estado</label>
              <select id="f-estado" class="field" [(ngModel)]="filtroEstado" (ngModelChange)="cargar()">
                <option value="">Todos</option>
                @for (e of estados; track e.id) { <option [value]="e.id">{{ e.nombre }}</option> }
              </select>
            </div>
          }
          @if (pestana === 'gestion') {
            <div>
              <label class="field-label" for="f-q">Persona</label>
              <input id="f-q" class="field" type="search" [(ngModel)]="filtroTexto" (keyup.enter)="cargar()" (blur)="cargar()" placeholder="Nombre o apellido">
            </div>
            <div>
              <label class="field-label" for="f-desde">Enviadas desde</label>
              <input id="f-desde" class="field" type="date" [(ngModel)]="filtroDesde" (ngModelChange)="cargar()">
            </div>
            <div>
              <label class="field-label" for="f-hasta">Hasta</label>
              <input id="f-hasta" class="field" type="date" [(ngModel)]="filtroHasta" (ngModelChange)="cargar()">
            </div>
          }
        </div>
        @if (pestana === 'gestion') {
          <div class="flex flex-wrap gap-2 justify-end">
            <button type="button" class="btn btn-secondary btn-sm" (click)="exportar('excel')" [disabled]="exportando || !total"><i-lucide name="download" class="w-3.5 h-3.5" aria-hidden="true"></i-lucide> Excel</button>
            <button type="button" class="btn btn-secondary btn-sm" (click)="exportar('pdf')" [disabled]="exportando || !total"><i-lucide name="download" class="w-3.5 h-3.5" aria-hidden="true"></i-lucide> PDF</button>
          </div>
        }
      </section>

      @if (cargando) {
        <div class="bg-white rounded-2xl border border-slate-100 p-10 text-center text-sm text-slate-500" role="status">Cargando solicitudes…</div>
      } @else if (errorCarga) {
        <div class="estado-error" role="alert">{{ errorCarga }}</div>
      } @else if (!items.length) {
        <div class="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500">No hay solicitudes con estos filtros.</div>
      } @else {
        <ul class="space-y-2">
          @for (s of items; track s.id) {
            <li>
              <button type="button" class="w-full text-left bg-white rounded-2xl border border-slate-100 shadow-easydry p-4 hover:border-violet-300 transition-colors" (click)="abrirDetalle(s.id)">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="min-w-0">
                    <p class="text-sm font-extrabold text-slate-900"><span class="font-mono text-easydry-blue">{{ s.numero }}</span> · {{ etiquetaTipo[s.tipo] }}@if (pestana === 'gestion') { · {{ s.solicitante.nombre }} }</p>
                    <p class="text-xs text-slate-600 mt-0.5">{{ resumen2(s) }}</p>
                    <p class="text-[11px] text-slate-500 mt-0.5">Enviada el {{ s.creadaEn | date:'dd/MM/yyyy HH:mm' }}@if (pestana === 'gestion') { · {{ rol(s.solicitante.rol) }} }</p>
                  </div>
                  <span class="badge" [ngClass]="estadoDe[s.estado].clase">{{ s.estado === 'APROBADA' && conPago(s.tipo) ? 'Aprobada, por pagar' : estadoDe[s.estado].nombre }}</span>
                </div>
              </button>
            </li>
          }
        </ul>
        @if (items.length < total) {
          <div class="text-center"><button type="button" class="btn btn-secondary" (click)="cargarMas()" [disabled]="cargandoMas">{{ cargandoMas ? 'Cargando…' : 'Ver más' }}</button></div>
        }
      }

      <!-- Nueva solicitud -->
      <app-modal [isOpen]="nueva.abierta" title="Nueva solicitud" icon="file-text" size="lg" (close)="cerrarNueva()">
        <form class="space-y-4" (ngSubmit)="enviar()" autocomplete="off">
          <div>
            <label class="field-label" for="n-tipo">¿Qué necesitas? *</label>
            <select id="n-tipo" name="tipo" class="field" [(ngModel)]="nueva.tipo" [disabled]="enviando">
              @for (t of tipos; track t.id) { <option [value]="t.id">{{ t.nombre }}</option> }
            </select>
          </div>

          @if (nueva.tipo === 'PERMISO') {
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label class="field-label" for="n-pt">Tipo de permiso *</label>
                <select id="n-pt" name="permisoTipo" class="field" [(ngModel)]="nueva.permisoTipo" [disabled]="enviando">
                  @for (t of tiposPermiso; track t.id) { <option [value]="t.id">{{ t.nombre }}</option> }
                </select>
              </div>
              <div><label class="field-label" for="n-pd">Desde *</label><input id="n-pd" name="pd" type="datetime-local" class="field" [(ngModel)]="nueva.desdeHora" [disabled]="enviando"></div>
              <div><label class="field-label" for="n-ph">Hasta *</label><input id="n-ph" name="ph" type="datetime-local" class="field" [(ngModel)]="nueva.hastaHora" [disabled]="enviando"></div>
            </div>
            <div><label class="field-label" for="n-mp">Motivo *</label><textarea id="n-mp" name="mp" class="field" rows="3" [(ngModel)]="nueva.motivo" maxlength="2000" [disabled]="enviando"></textarea></div>
          }
          @if (nueva.tipo === 'VACACIONES') {
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div><label class="field-label" for="n-vd">Primer día *</label><input id="n-vd" name="vd" type="date" class="field" [(ngModel)]="nueva.desde" [min]="hoy" [disabled]="enviando"></div>
              <div><label class="field-label" for="n-vh">Último día *</label><input id="n-vh" name="vh" type="date" class="field" [(ngModel)]="nueva.hasta" [min]="nueva.desde || hoy" [disabled]="enviando"></div>
            </div>
            @if (diasNueva > 0) { <p class="text-sm font-bold text-violet-800">{{ diasNueva }} día{{ diasNueva === 1 ? '' : 's' }} de vacaciones</p> }
            <div><label class="field-label" for="n-ov">Observación (opcional)</label><textarea id="n-ov" name="ov" class="field" rows="3" [(ngModel)]="nueva.motivo" maxlength="2000" [disabled]="enviando"></textarea></div>
          }
          @if (nueva.tipo === 'PAGO_VACACIONES') {
            <div class="max-w-xs"><label class="field-label" for="n-dp">Días de vacaciones que quieres cobrar *</label><input id="n-dp" name="dp" type="number" min="1" max="60" class="field" [(ngModel)]="nueva.dias" [disabled]="enviando"></div>
            <div><label class="field-label" for="n-op">Observación (opcional)</label><textarea id="n-op" name="op" class="field" rows="3" [(ngModel)]="nueva.motivo" maxlength="2000" [disabled]="enviando"></textarea></div>
          }
          @if (conMonto(nueva.tipo)) {
            <div class="max-w-xs"><label class="field-label" for="n-m">Monto en dólares *</label><input id="n-m" name="monto" type="number" min="0.01" step="0.01" class="field" [(ngModel)]="nueva.monto" [disabled]="enviando"></div>
            <div><label class="field-label" for="n-ma">Motivo *</label><textarea id="n-ma" name="ma" class="field" rows="3" [(ngModel)]="nueva.motivo" maxlength="2000" [disabled]="enviando"></textarea></div>
          }
          @if (nueva.tipo === 'CERTIFICADO_LABORAL') {
            <div><label class="field-label" for="n-oc">¿Para qué lo necesitas? (opcional)</label><textarea id="n-oc" name="oc" class="field" rows="3" [(ngModel)]="nueva.motivo" maxlength="2000" [disabled]="enviando"></textarea></div>
          }

          <div>
            <p class="field-label">Adjunto * (obligatorio: foto o documento de respaldo{{ nueva.tipo === 'PERMISO' ? ', por ejemplo el certificado médico' : '' }})</p>
            <app-rrhh-adjuntos [(elegidos)]="nueva.adjuntos" (ocupadoChange)="nueva.ocupado = $event" etiqueta="Adjuntar archivo"></app-rrhh-adjuntos>
          </div>

          @if (errorNueva) { <p class="text-sm font-semibold text-rose-700" role="alert">{{ errorNueva }}</p> }
          <div class="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <button type="button" class="btn btn-secondary" (click)="cerrarNueva()" [disabled]="enviando">Cancelar</button>
            <button type="submit" class="btn btn-cta" [disabled]="enviando || nueva.ocupado">{{ nueva.ocupado ? 'Subiendo archivos…' : enviando ? 'Enviando…' : 'Enviar solicitud' }}</button>
          </div>
        </form>
      </app-modal>

      <!-- Detalle -->
      <app-modal [isOpen]="!!detalle || cargandoDetalle" [title]="detalle ? detalle.numero + ' · ' + etiquetaTipo[detalle.tipo] : 'Solicitud'" icon="file-text" size="lg" (close)="cerrarDetalle()">
        @if (cargandoDetalle && !detalle) {
          <p class="text-sm text-slate-500" role="status">Cargando…</p>
        } @else if (detalle) {
          <div class="space-y-4">
            <div class="flex flex-wrap items-center gap-2">
              <span class="badge" [ngClass]="estadoDe[detalle.estado].clase">{{ detalle.estado === 'APROBADA' && conPago(detalle.tipo) ? 'Aprobada, por pagar' : estadoDe[detalle.estado].nombre }}</span>
              <span class="text-xs text-slate-500">Enviada el {{ detalle.creadaEn | date:'dd/MM/yyyy HH:mm' }}</span>
            </div>

            <dl class="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
              <div><dt class="text-[11px] font-bold uppercase text-slate-500">Persona</dt><dd class="font-semibold">{{ detalle.solicitante.nombre }} · {{ rol(detalle.solicitante.rol) }}@if (detalle.solicitante.agencia) { · {{ detalle.solicitante.agencia }} }</dd></div>
              <div><dt class="text-[11px] font-bold uppercase text-slate-500">Pide</dt><dd class="font-semibold">{{ resumen2(detalle) }}</dd></div>
              @if (detalle.tipo === 'PERMISO') {
                <div><dt class="text-[11px] font-bold uppercase text-slate-500">Desde</dt><dd>{{ detalle.desde | date:'dd/MM/yyyy HH:mm' }}</dd></div>
                <div><dt class="text-[11px] font-bold uppercase text-slate-500">Hasta</dt><dd>{{ detalle.hasta | date:'dd/MM/yyyy HH:mm' }}</dd></div>
              }
              @if (detalle.tratamiento) { <div><dt class="text-[11px] font-bold uppercase text-slate-500">Tratamiento</dt><dd>{{ nombreTratamiento(detalle.tratamiento) }}</dd></div> }
              @if (detalle.montoAprobado !== null) { <div><dt class="text-[11px] font-bold uppercase text-slate-500">Monto aprobado</dt><dd class="font-bold">{{ dinero(detalle.montoAprobado) }}</dd></div> }
              @if (detalle.fechaPago) { <div><dt class="text-[11px] font-bold uppercase text-slate-500">Fecha de pago</dt><dd>{{ detalle.fechaPago | date:'dd/MM/yyyy' }}</dd></div> }
            </dl>
            @if (detalle.motivo) { <p class="text-sm text-slate-700 whitespace-pre-line bg-slate-50 rounded-xl p-3"><strong>{{ detalle.tipo === 'PERMISO' || conMonto(detalle.tipo) ? 'Motivo' : 'Observación' }}:</strong> {{ detalle.motivo }}</p> }

            @if (detalle.avisos.length) {
              <p class="text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-2.5" role="status">
                Se cruza con otra solicitud de esta persona en esas fechas: {{ avisosTexto(detalle) }}.
              </p>
            }

            @if (adjuntosDe('RESPALDO').length) {
              <div><p class="field-label">Respaldo</p><app-rrhh-adjuntos [editable]="false" [guardados]="adjuntosDe('RESPALDO')"></app-rrhh-adjuntos></div>
            }
            @if (adjuntosDe('PAGO').length) {
              <div><p class="field-label">Comprobante de pago</p><app-rrhh-adjuntos [editable]="false" [guardados]="adjuntosDe('PAGO')"></app-rrhh-adjuntos></div>
            }

            <section aria-label="Historial">
              <h3 class="text-sm font-extrabold text-slate-800 mb-2">Historial</h3>
              <ol class="space-y-2 border-l-2 border-slate-200 pl-4">
                @for (h of detalle.historial; track h.id) {
                  <li class="relative">
                    <span class="absolute -left-[22px] top-1.5 w-2.5 h-2.5 rounded-full bg-violet-600"></span>
                    <p class="text-sm font-bold text-slate-900">{{ accion(h.accion) }} <span class="font-normal text-slate-500">· {{ h.usuarioNombre }} ({{ rol(h.rol) }})</span></p>
                    <p class="text-[11px] text-slate-500">{{ h.createdAt | date:'dd/MM/yyyy HH:mm' }}</p>
                    @if (h.detalle) { <p class="text-xs text-slate-700 whitespace-pre-line mt-0.5">{{ h.detalle }}</p> }
                  </li>
                }
              </ol>
            </section>

            @if (errorAccion) { <p class="text-sm font-semibold text-rose-700" role="alert">{{ errorAccion }}</p> }
            <div class="flex flex-wrap justify-end gap-2">
              @if (detalle.permisos.puedeCancelar) {
                <button type="button" class="btn btn-secondary" (click)="cancelar()" [disabled]="trabajando">Cancelar solicitud</button>
              }
              @if (puedeGestionar && detalle.permisos.puedeResolver) {
                <button type="button" class="btn btn-secondary" (click)="abrirRechazo()" [disabled]="trabajando">Rechazar</button>
                <button type="button" class="btn btn-cta" (click)="abrirAprobacion()" [disabled]="trabajando">Aprobar</button>
              }
              @if (puedeGestionar && detalle.permisos.puedePagar) {
                <button type="button" class="btn btn-cta" (click)="abrirPago()" [disabled]="trabajando">Registrar pago</button>
              }
            </div>
          </div>
        }
      </app-modal>

      <!-- Aprobar -->
      <app-modal [isOpen]="aprobacion.abierta" title="Aprobar solicitud" icon="check-circle" size="md" (close)="aprobacion.abierta = false">
        @if (detalle) {
          <form class="space-y-4" (ngSubmit)="aprobar()" autocomplete="off">
            @if (detalle.tipo === 'PERMISO') {
              <div>
                <label class="field-label" for="a-tr">¿Cómo se trata el permiso? *</label>
                <select id="a-tr" name="tr" class="field" [(ngModel)]="aprobacion.tratamiento" [disabled]="trabajando">
                  <option value="">Elige…</option>
                  @for (t of tratamientos; track t.id) { <option [value]="t.id">{{ t.nombre }}</option> }
                </select>
              </div>
            }
            @if (conPago(detalle.tipo)) {
              <div class="max-w-xs">
                <label class="field-label" for="a-m">{{ conMonto(detalle.tipo) ? 'Monto aprobado (USD)' : 'Monto a pagar (USD) *' }}</label>
                <input id="a-m" name="m" type="number" min="0.01" step="0.01" class="field" [(ngModel)]="aprobacion.monto" [disabled]="trabajando">
                @if (conMonto(detalle.tipo)) { <p class="text-[11px] text-slate-500 mt-1">Pidió {{ dinero(detalle.monto) }}. Puedes aprobar otro monto.</p> }
              </div>
            }
            <div><label class="field-label" for="a-c">Comentario (opcional)</label><textarea id="a-c" name="c" class="field" rows="3" [(ngModel)]="aprobacion.comentario" maxlength="1000" [disabled]="trabajando"></textarea></div>
            @if (errorAccion) { <p class="text-sm font-semibold text-rose-700" role="alert">{{ errorAccion }}</p> }
            <div class="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
              <button type="button" class="btn btn-secondary" (click)="aprobacion.abierta = false" [disabled]="trabajando">Volver</button>
              <button type="submit" class="btn btn-cta" [disabled]="trabajando">{{ trabajando ? 'Aprobando…' : 'Aprobar' }}</button>
            </div>
          </form>
        }
      </app-modal>

      <!-- Rechazar -->
      <app-modal [isOpen]="rechazo.abierto" title="Rechazar solicitud" icon="x-circle" size="md" (close)="rechazo.abierto = false">
        <form class="space-y-4" (ngSubmit)="rechazar()" autocomplete="off">
          <div><label class="field-label" for="r-m">Motivo del rechazo *</label><textarea id="r-m" name="m" class="field" rows="4" [(ngModel)]="rechazo.motivo" maxlength="1000" [disabled]="trabajando"></textarea><p class="text-[11px] text-slate-500 mt-1">La persona lo verá en su historial y en la notificación.</p></div>
          @if (errorAccion) { <p class="text-sm font-semibold text-rose-700" role="alert">{{ errorAccion }}</p> }
          <div class="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <button type="button" class="btn btn-secondary" (click)="rechazo.abierto = false" [disabled]="trabajando">Volver</button>
            <button type="submit" class="btn btn-danger" [disabled]="trabajando">{{ trabajando ? 'Rechazando…' : 'Rechazar' }}</button>
          </div>
        </form>
      </app-modal>

      <!-- Registrar pago -->
      <app-modal [isOpen]="pago.abierto" title="Registrar pago" icon="check-circle" size="md" (close)="pago.abierto = false">
        @if (detalle) {
          <form class="space-y-4" (ngSubmit)="pagar()" autocomplete="off">
            <p class="text-sm text-slate-700">Se pagó <strong>{{ dinero(detalle.montoAprobado) }}</strong> a {{ detalle.solicitante.nombre }}.</p>
            <div class="max-w-xs"><label class="field-label" for="p-f">Fecha del pago *</label><input id="p-f" name="f" type="date" class="field" [(ngModel)]="pago.fecha" [max]="hoy" [disabled]="trabajando"></div>
            <div>
              <p class="field-label">Foto del comprobante * (transferencia o recibo)</p>
              <app-rrhh-adjuntos [(elegidos)]="pago.evidencias" (ocupadoChange)="pago.ocupado = $event" etiqueta="Adjuntar comprobante"></app-rrhh-adjuntos>
            </div>
            <div><label class="field-label" for="p-n">Nota (opcional)</label><textarea id="p-n" name="n" class="field" rows="2" [(ngModel)]="pago.nota" maxlength="1000" [disabled]="trabajando"></textarea></div>
            @if (errorAccion) { <p class="text-sm font-semibold text-rose-700" role="alert">{{ errorAccion }}</p> }
            <div class="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
              <button type="button" class="btn btn-secondary" (click)="pago.abierto = false" [disabled]="trabajando">Volver</button>
              <button type="submit" class="btn btn-cta" [disabled]="trabajando || pago.ocupado">{{ pago.ocupado ? 'Subiendo comprobante…' : trabajando ? 'Registrando…' : 'Registrar pago' }}</button>
            </div>
          </form>
        }
      </app-modal>
    </div>
  `,
})
export class RrhhSolicitudesComponent implements OnInit {
  private readonly api = inject(RrhhService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly confirmar = inject(ConfirmarService);
  private readonly route = inject(ActivatedRoute);

  readonly etiquetaTipo = ETIQUETA_TIPO;
  readonly estadoDe = ETIQUETA_ESTADO;
  readonly tipos = (Object.keys(ETIQUETA_TIPO) as TipoSolicitud[]).map((id) => ({ id, nombre: ETIQUETA_TIPO[id] }));
  readonly estados = (Object.keys(ETIQUETA_ESTADO) as EstadoSolicitud[]).map((id) => ({ id, nombre: ETIQUETA_ESTADO[id].nombre }));
  readonly tiposPermiso = TIPOS_PERMISO;
  readonly tratamientos = TRATAMIENTOS;
  readonly hoy = hoyLocal();
  readonly dinero = dinero;
  readonly nombreTratamiento = nombreTratamiento;
  readonly rol = etiquetaRol;
  readonly conPago = conPago;
  readonly conMonto = conMonto;
  resumen2 = (s: SolicitudApi) => (s.tipo === 'PERMISO' ? `${nombreTipoPermiso(s.permisoTipo)} · ${s.motivo}` : resumenSolicitud(s));

  get puedeGestionar(): boolean { return this.gestiona; }
  get gestiona(): boolean { return this.auth.puede('rrhh-solicitudes.gestionar') || this.auth.puede('solicitudes.gestionar'); }

  pestana: Pestana = 'mias';
  bandeja: Bandeja = '';
  filtroTipo = '';
  filtroEstado = '';
  filtroTexto = '';
  filtroDesde = '';
  filtroHasta = '';

  items: SolicitudApi[] = [];
  total = 0;
  resumen = { pendientes: 0, porPagar: 0 };
  cargando = true;
  cargandoMas = false;
  errorCarga = '';
  exportando = false;

  nueva = { abierta: false, tipo: 'PERMISO' as TipoSolicitud, permisoTipo: 'PERSONAL', desdeHora: '', hastaHora: '', desde: '', hasta: '', dias: null as number | null, monto: null as number | null, motivo: '', adjuntos: [] as AdjuntoElegido[], ocupado: false };
  errorNueva = '';
  enviando = false;

  detalle: SolicitudDetalleApi | null = null;
  cargandoDetalle = false;
  trabajando = false;
  errorAccion = '';
  aprobacion = { abierta: false, tratamiento: '', monto: null as number | null, comentario: '' };
  rechazo = { abierto: false, motivo: '' };
  pago = { abierto: false, fecha: hoyLocal(), nota: '', evidencias: [] as AdjuntoElegido[], ocupado: false };

  get diasNueva(): number {
    if (!this.nueva.desde || !this.nueva.hasta) return 0;
    const d = Math.round((Date.parse(`${this.nueva.hasta}T00:00:00Z`) - Date.parse(`${this.nueva.desde}T00:00:00Z`)) / 86_400_000) + 1;
    return Number.isFinite(d) && d > 0 ? d : 0;
  }

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('solicitud');
    if (id) this.abrirDetalle(id);
    if (this.gestiona) { this.cargarResumen(); }
    this.cargar();
  }

  accion = (a: string): string => ({ ENVIADA: 'Enviada', APROBADA: 'Aprobada', RECHAZADA: 'Rechazada', PAGADA: 'Pagada', CANCELADA: 'Cancelada' } as Record<string, string>)[a] ?? a;

  avisosTexto(d: SolicitudDetalleApi): string {
    return d.avisos.map((a) => `${a.numero} (${ETIQUETA_TIPO[a.tipo].toLowerCase()}, ${ETIQUETA_ESTADO[a.estado].nombre.toLowerCase()})`).join(', ');
  }

  adjuntosDe(etapa: 'RESPALDO' | 'PAGO'): AdjuntoTareaApi[] {
    return (this.detalle?.adjuntos ?? []).filter((a) => a.etapa === etapa).map((a) => ({ ...a, etapa: 'ASIGNACION' as const }));
  }

  irA(p: Pestana): void {
    if (this.pestana === p) return;
    this.pestana = p;
    this.bandeja = p === 'gestion' ? 'PENDIENTES' : '';
    this.filtroTipo = '';
    this.filtroEstado = '';
    this.filtroTexto = '';
    this.filtroDesde = '';
    this.filtroHasta = '';
    this.cargar();
  }

  elegirBandeja(b: Bandeja): void {
    this.bandeja = b;
    this.filtroEstado = '';
    this.cargar();
  }

  private filtro(page: number): FiltroSolicitudes {
    return {
      page,
      pageSize: TAM_PAGINA,
      ...(this.filtroTipo ? { tipo: this.filtroTipo as TipoSolicitud } : {}),
      ...(!this.bandeja && this.filtroEstado ? { estado: this.filtroEstado as EstadoSolicitud } : {}),
      ...(this.pestana === 'gestion' && this.bandeja ? { bandeja: this.bandeja } : {}),
      ...(this.pestana === 'gestion' && this.filtroTexto.trim() ? { q: this.filtroTexto.trim() } : {}),
      ...(this.pestana === 'gestion' && this.filtroDesde ? { desde: this.filtroDesde } : {}),
      ...(this.pestana === 'gestion' && this.filtroHasta ? { hasta: this.filtroHasta } : {}),
    };
  }

  private cargarResumen(): void {
    this.api.gestionSolicitudes({ bandeja: 'PENDIENTES', pageSize: 1 }).subscribe({ next: (r) => { if (r.resumen) this.resumen = r.resumen; }, error: () => undefined });
  }

  cargar(): void {
    this.cargando = true;
    this.errorCarga = '';
    const consulta = this.pestana === 'gestion' ? this.api.gestionSolicitudes(this.filtro(1)) : this.api.misSolicitudes(this.filtro(1));
    consulta.subscribe({
      next: (r) => { this.items = r.items; this.total = r.total; if (r.resumen) this.resumen = r.resumen; this.cargando = false; },
      error: (e) => { this.errorCarga = mensajeDe(e, 'No se pudieron cargar las solicitudes.'); this.cargando = false; },
    });
  }

  cargarMas(): void {
    if (this.cargandoMas) return;
    this.cargandoMas = true;
    const pagina = Math.floor(this.items.length / TAM_PAGINA) + 1;
    const consulta = this.pestana === 'gestion' ? this.api.gestionSolicitudes(this.filtro(pagina)) : this.api.misSolicitudes(this.filtro(pagina));
    consulta.subscribe({
      next: (r) => { const ya = new Set(this.items.map((s) => s.id)); this.items = [...this.items, ...r.items.filter((s) => !ya.has(s.id))]; this.total = r.total; this.cargandoMas = false; },
      error: (e) => { this.toast.error('No se pudieron cargar más', mensajeDe(e, 'Inténtalo de nuevo.')); this.cargandoMas = false; },
    });
  }

  exportar(formato: 'excel' | 'pdf'): void {
    if (this.exportando) return;
    this.exportando = true;
    const { page: _p, pageSize: _s, ...sinPagina } = this.filtro(1);
    this.api.exportarSolicitudes(sinPagina).subscribe({
      next: async (r) => {
        try {
          if (formato === 'excel') await exportarSolicitudesExcel(r.filas); else exportarSolicitudesPdf(r.filas);
          if (r.truncado) this.toast.warning('Exportación parcial', 'Se exportaron las primeras 5000 solicitudes. Filtra por fechas para ver el resto.');
        } catch (e) {
          this.toast.error('No se pudo exportar', mensajeDe(e, 'Inténtalo de nuevo.'));
        } finally {
          this.exportando = false;
        }
      },
      error: (e) => { this.exportando = false; this.toast.error('No se pudo exportar', mensajeDe(e, 'Inténtalo de nuevo.')); },
    });
  }

  // ───────────── Pedir ─────────────

  abrirNueva(): void {
    this.nueva = { abierta: true, tipo: 'PERMISO', permisoTipo: 'PERSONAL', desdeHora: '', hastaHora: '', desde: '', hasta: '', dias: null, monto: null, motivo: '', adjuntos: [], ocupado: false };
    this.errorNueva = '';
  }

  cerrarNueva(): void {
    if (!this.enviando) this.nueva.abierta = false;
  }

  enviar(): void {
    if (this.enviando) return;
    const n = this.nueva;
    this.errorNueva = '';
    const datos: Parameters<RrhhService['crearSolicitud']>[0] = { tipo: n.tipo, motivo: n.motivo.trim() };
    if (n.tipo === 'PERMISO') {
      if (!n.desdeHora || !n.hastaHora) { this.errorNueva = 'Indica desde y hasta cuándo es el permiso.'; return; }
      if (new Date(n.hastaHora).getTime() <= new Date(n.desdeHora).getTime()) { this.errorNueva = 'El fin del permiso debe ser posterior al inicio.'; return; }
      if (datos.motivo!.length < 3) { this.errorNueva = 'Escribe el motivo del permiso.'; return; }
      Object.assign(datos, { permisoTipo: n.permisoTipo, desde: new Date(n.desdeHora).toISOString(), hasta: new Date(n.hastaHora).toISOString() });
    } else if (n.tipo === 'VACACIONES') {
      if (!n.desde || !n.hasta) { this.errorNueva = 'Indica el primer y el último día.'; return; }
      if (this.diasNueva < 1) { this.errorNueva = 'El último día no puede ser anterior al primero.'; return; }
      Object.assign(datos, { desde: n.desde, hasta: n.hasta });
    } else if (n.tipo === 'PAGO_VACACIONES') {
      if (!n.dias || n.dias < 1) { this.errorNueva = 'Indica cuántos días quieres cobrar.'; return; }
      Object.assign(datos, { dias: Number(n.dias) });
    } else if (conMonto(n.tipo)) {
      const nombre = n.tipo === 'PRESTAMO' ? 'préstamo' : 'anticipo';
      if (!n.monto || n.monto <= 0) { this.errorNueva = `Indica el monto del ${nombre}.`; return; }
      if (datos.motivo!.length < 3) { this.errorNueva = `Escribe el motivo del ${nombre}.`; return; }
      Object.assign(datos, { monto: Number(n.monto) });
    }
    const adjuntos = n.adjuntos.filter((a) => a.remoto).map((a) => ({ url: a.remoto, nombre: a.nombre }));
    if (!adjuntos.length) { this.errorNueva = 'Adjunta al menos un archivo de respaldo (foto o documento).'; return; }
    Object.assign(datos, { adjuntos });
    this.enviando = true;
    this.api.crearSolicitud(datos).subscribe({
      next: (s) => {
        this.enviando = false;
        this.nueva.abierta = false;
        this.toast.success('Solicitud enviada', `${s.numero} quedó pendiente. Te avisaremos cuando se resuelva.`);
        if (s.avisos.length) this.toast.warning('Se cruza con otra solicitud', this.avisosTexto(s));
        this.cargar();
        if (this.gestiona) this.cargarResumen();
      },
      error: (e) => { this.enviando = false; this.errorNueva = mensajeDe(e, 'No se pudo enviar la solicitud.'); },
    });
  }

  // ───────────── Detalle y acciones ─────────────

  abrirDetalle(id: string): void {
    this.cargandoDetalle = true;
    this.errorAccion = '';
    this.api.detalleSolicitud(id).subscribe({
      next: (d) => { this.detalle = d; this.cargandoDetalle = false; },
      error: (e) => { this.cargandoDetalle = false; this.toast.error('No se pudo abrir la solicitud', mensajeDe(e, 'Inténtalo de nuevo.')); },
    });
  }

  cerrarDetalle(): void {
    if (this.trabajando) return;
    this.detalle = null;
    this.cargandoDetalle = false;
  }

  /** Tras un cambio: el detalle se actualiza y la lista y las bandejas se vuelven a pedir. */
  private actualizado(d: SolicitudDetalleApi, mensaje: string): void {
    this.detalle = d;
    this.trabajando = false;
    this.aprobacion.abierta = false;
    this.rechazo.abierto = false;
    this.pago.abierto = false;
    this.toast.success(mensaje, d.numero);
    this.cargar();
    if (this.gestiona) this.cargarResumen();
  }

  private fallo(e: unknown, defecto: string): void {
    this.trabajando = false;
    this.errorAccion = mensajeDe(e, defecto);
  }

  async cancelar(): Promise<void> {
    if (!this.detalle || this.trabajando) return;
    const ok = await this.confirmar.pedir({ titulo: 'Cancelar solicitud', mensaje: 'La solicitud se cancelará y quedará en el historial. Si quieres pedir algo distinto tendrás que enviar otra. ¿Quieres cancelarla?', textoConfirmar: 'Sí, cancelar', tipo: 'peligro', icono: 'x-circle' });
    if (!ok) return;
    this.trabajando = true;
    this.errorAccion = '';
    this.api.cancelarSolicitud(this.detalle.id).subscribe({ next: (d) => this.actualizado(d, 'Solicitud cancelada'), error: (e) => this.fallo(e, 'No se pudo cancelar.') });
  }

  abrirAprobacion(): void {
    if (!this.detalle) return;
    this.aprobacion = { abierta: true, tratamiento: '', monto: conMonto(this.detalle.tipo) ? this.detalle.monto : null, comentario: '' };
    this.errorAccion = '';
  }

  aprobar(): void {
    const d = this.detalle;
    if (!d || this.trabajando) return;
    const a = this.aprobacion;
    this.errorAccion = '';
    if (d.tipo === 'PERMISO' && !a.tratamiento) { this.errorAccion = 'Indica cómo se trata el permiso.'; return; }
    if (d.tipo === 'PAGO_VACACIONES' && (!a.monto || a.monto <= 0)) { this.errorAccion = 'Indica el monto a pagar.'; return; }
    if (conMonto(d.tipo) && (!a.monto || a.monto <= 0)) { this.errorAccion = 'Indica el monto aprobado.'; return; }
    this.trabajando = true;
    this.api.aprobarSolicitud({
      id: d.id,
      ...(a.comentario.trim() ? { comentario: a.comentario.trim() } : {}),
      ...(d.tipo === 'PERMISO' ? { tratamiento: a.tratamiento } : {}),
      ...(conPago(d.tipo) ? { montoAprobado: Number(a.monto) } : {}),
    }).subscribe({ next: (r) => this.actualizado(r, 'Solicitud aprobada'), error: (e) => this.fallo(e, 'No se pudo aprobar.') });
  }

  abrirRechazo(): void {
    this.rechazo = { abierto: true, motivo: '' };
    this.errorAccion = '';
  }

  rechazar(): void {
    const d = this.detalle;
    if (!d || this.trabajando) return;
    const motivo = this.rechazo.motivo.trim();
    if (!motivo) { this.errorAccion = 'Escribe el motivo del rechazo.'; return; }
    this.errorAccion = '';
    this.trabajando = true;
    this.api.rechazarSolicitud(d.id, motivo).subscribe({ next: (r) => this.actualizado(r, 'Solicitud rechazada'), error: (e) => this.fallo(e, 'No se pudo rechazar.') });
  }

  abrirPago(): void {
    this.pago = { abierto: true, fecha: hoyLocal(), nota: '', evidencias: [], ocupado: false };
    this.errorAccion = '';
  }

  pagar(): void {
    const d = this.detalle;
    if (!d || this.trabajando) return;
    const evidencias = this.pago.evidencias.filter((a) => a.remoto).map((a) => ({ url: a.remoto, nombre: a.nombre }));
    if (!evidencias.length) { this.errorAccion = 'Adjunta la foto del comprobante del pago.'; return; }
    this.errorAccion = '';
    this.trabajando = true;
    this.api.pagarSolicitud({ id: d.id, fechaPago: this.pago.fecha || undefined, ...(this.pago.nota.trim() ? { nota: this.pago.nota.trim() } : {}), evidencias }).subscribe({
      next: (r) => this.actualizado(r, 'Pago registrado'),
      error: (e) => this.fallo(e, 'No se pudo registrar el pago.'),
    });
  }
}
