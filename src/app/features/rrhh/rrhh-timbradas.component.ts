import { Component, ElementRef, OnDestroy, OnInit, ViewChild, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';
import { ToastService } from '../../shared/services/toast.service';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import { AuthService } from '../../core/services/auth.service';
import { StorageUploadService } from '../../core/services/storage-upload.service';
import { AjusteHorarioApi, EstadoTimbrada, EvaluacionDiaApi, HorarioPersonaApi, PersonaEquipo, Puntualidad, ResultadoTimbrada, RrhhService, TimbradaApi } from '../../core/services/rrhh.service';
import { FiltroPersonal, RrhhFiltroPersonalComponent, pasaFiltroPersonal, sinFiltroPersonal } from './rrhh-filtro-personal.component';
import { ESTADOS_NOVEDAD, ETIQUETA_ESTADO_DIA, ETIQUETA_PUNTUALIDAD, ETIQUETA_PUNTUALIDAD_SALIDA, FILTROS_DIA, pasaFiltroDia, type FiltroDia, contarPuntualidad, type ConteoPuntualidad, ETIQUETA_VERIFICACION, FilaDia, ZONA_ECUADOR, filasDelRango, resumenSemana, textoHorasMinutos } from './rrhh.modelos';
import { RrhhHorariosComponent } from './rrhh-horarios.component';
import { RrhhPermisoSalidaModalComponent, SolicitudPermiso } from './rrhh-permiso-salida-modal.component';
import { MarcaElegida, RrhhHistorialComponent, RrhhMarcaCeldaComponent, RrhhMarcaDetalleComponent } from './rrhh-marcas.component';
import { exportarCumplimientoExcel, exportarCumplimientoPdf } from './rrhh-horarios-export';

type Pestana = 'marcar' | 'equipo' | 'horarios';

/** Resultado de la última timbrada para mostrar la alerta de aceptada o rechazada. */
interface Alerta { aceptada: boolean; advertencia?: boolean; titulo: string; mensaje: string }

const mensajeDe = (e: unknown, defecto: string): string => {
  const m = (e as { error?: { message?: string | string[] } } | null)?.error?.message;
  return Array.isArray(m) ? m.join(', ') : m ? String(m) : defecto;
};

const FILAS_POR_PAGINA = 40;

const aDia = (d: Date): string => {
  const ecuador = new Date(d.getTime() - 5 * 3_600_000);
  return ecuador.toISOString().slice(0, 10);
};

/**
 * RRHH · Timbradas. «Timbrar»: la persona toma una foto con la cámara; al guardar se lee su ubicación y el servidor valida que esté dentro
 * del radio de su sitio. Se puede timbrar a cualquier hora (la del servidor): la primera marca del día es la entrada y la segunda, la
 * salida. «Equipo»: el cumplimiento del horario de las personas del alcance de quien consulta.
 * «Horarios»: el horario de cada persona, con su historial; solo ADMIN y SUPER_ADMIN lo editan.
 */
@Component({
  selector: 'app-rrhh-timbradas',
  standalone: true,
  imports: [RrhhHistorialComponent, RrhhMarcaCeldaComponent, RrhhMarcaDetalleComponent, RrhhFiltroPersonalComponent, CommonModule, FormsModule, LucideAngularModule, ModalComponent, RrhhHorariosComponent, RrhhPermisoSalidaModalComponent],
  template: `
    <div class="space-y-5 animate-fade-in">
      <div class="bg-white p-6 rounded-2xl border border-slate-100 shadow-easydry">
        <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-violet-100 text-violet-800 text-xs font-bold mb-2">
          <i-lucide name="clock" class="w-3.5 h-3.5" aria-hidden="true"></i-lucide><span>RRHH</span>
        </div>
        <h1 class="text-2xl font-extrabold text-slate-900 font-outfit">Timbradas</h1>
        <p class="text-slate-500 text-xs mt-1 max-w-2xl">La primera marca del día es la entrada y la segunda, la salida; puedes timbrar a cualquier hora. Tu horario dice si fue a tiempo, muy antes o atrasada; en la salida, pasarte de la hora cuenta como extras. La hora la pone el servidor. La foto es siempre de la cámara.</p>
      </div>

      @if (verMarcar || verEquipo) {
        <div class="flex gap-1 border-b border-slate-200" role="tablist" aria-label="Timbradas">
          @if (verMarcar) {
            <button type="button" role="tab" [attr.aria-selected]="pestana === 'marcar'" class="px-4 min-h-11 text-sm font-bold border-b-2 -mb-px transition-colors" [ngClass]="pestana === 'marcar' ? 'border-easydry-blue text-easydry-blue' : 'border-transparent text-slate-500 hover:text-slate-800'" (click)="pestana = 'marcar'">Timbrar</button>
          }
          @if (verEquipo) {
            <button type="button" role="tab" [attr.aria-selected]="pestana === 'equipo'" class="px-4 min-h-11 text-sm font-bold border-b-2 -mb-px transition-colors" [ngClass]="pestana === 'equipo' ? 'border-easydry-blue text-easydry-blue' : 'border-transparent text-slate-500 hover:text-slate-800'" (click)="pestana = 'equipo'">Timbradas del equipo</button>
            <button type="button" role="tab" [attr.aria-selected]="pestana === 'horarios'" class="px-4 min-h-11 text-sm font-bold border-b-2 -mb-px transition-colors" [ngClass]="pestana === 'horarios' ? 'border-easydry-blue text-easydry-blue' : 'border-transparent text-slate-500 hover:text-slate-800'" (click)="pestana = 'horarios'">Horarios</button>
          }
        </div>
      }

      @if (pestana === 'marcar' && verMarcar) {
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <section class="bg-white rounded-2xl border border-slate-100 shadow-easydry p-5 space-y-4" aria-label="Registrar timbrada">
            <h2 class="font-extrabold text-slate-900">Registrar timbrada</h2>
            @if (estado) {
              <div class="rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-xs space-y-1">
                <p>Ahora son las <strong>{{ estado.ahora | date:'HH:mm':zona }}</strong> (hora del servidor).
                  @if (estado.puedeTimbrar) { Se registraría una <strong>{{ estado.tipoActual === 'ENTRADA' ? 'entrada' : 'salida' }}</strong>. }
                </p>
                @if (!estado.obligatoria) {
                  <p>Para tu rol timbrar <strong>no es obligatorio</strong>: se registra la hora y si marcaste antes de tu horario ({{ estado.horario.entrada }} a {{ estado.horario.salida }}).</p>
                } @else if (estado.horario.trabaja && estado.ventanas) {
                  <p>Tu horario de hoy: <strong>{{ estado.horario.entrada }} a {{ estado.horario.salida }}</strong>. Tienes {{ estado.toleranciaMin }} min antes y después de cada hora para estar a tiempo.</p>
                  @if (estado.entradaOriginal) { <p class="text-emerald-700 font-semibold">Tienes un permiso aprobado: tu entrada de hoy pasó de {{ estado.entradaOriginal }} a {{ estado.horario.entrada }}. No debes timbrar a las {{ estado.entradaOriginal }}.</p> }
                  <p>Puedes timbrar a cualquier hora: la primera marca es la <strong>entrada</strong> y la segunda, la <strong>salida</strong>.</p>
                } @else { <p>Hoy es tu <strong>día libre</strong>. Si timbras, se cuenta el tiempo.</p> }
                @if (!estado.puedeTimbrar && estado.motivoBloqueo) {
                  <p class="rounded-lg border border-amber-200 bg-amber-50 text-amber-900 p-2 font-semibold" role="status">{{ estado.motivoBloqueo }}</p>
                }
                @for (s of estado.sitios; track s.nombre) {
                  <p>{{ s.tipo === 'AGENCIA' ? 'Agencia' : 'Bodega' }}: <strong>{{ s.nombre }}</strong> · radio {{ s.radioM }} m@if (!s.tieneUbicacion) { <span class="badge badge-warn ml-1">Sin ubicación configurada</span> }</p>
                }
                <p class="text-slate-600">
                  @if (estado.modo === 'CUALQUIER_AGENCIA') { Solo puedes timbrar dentro de una agencia: debes estar a {{ estado.radioM }} m o menos de una. }
                  @else { Solo puedes timbrar dentro de tu {{ estado.modo === 'BODEGA' ? 'bodega' : 'agencia' }}: debes estar a {{ estado.radioM }} m o menos. }
                  El GPS debe tener una precisión de {{ estado.precisionMaxM }} m o mejor.
                </p>
                @for (p of estado.permisosSalida; track p.id) {
                  <p class="rounded-lg border border-sky-200 bg-sky-50 text-sky-900 p-2 font-semibold">Salida con permiso: {{ p.desde }} → {{ p.hasta ?? 'sin regreso' }}</p>
                }
                @if (estado.marcasHoy.length) {
                  <p class="pt-1 font-bold text-slate-700">Hoy ya marcaste:
                    @for (m of estado.marcasHoy; track m.id) { <span class="badge badge-ok ml-1">{{ m.tipo === 'ENTRADA' ? 'Entrada' : 'Salida' }} {{ m.marcadaEn | date:'HH:mm':zona }}</span> }
                  </p>
                }
              </div>
            }

            <div class="space-y-2">
              <p class="field-label">Foto *</p>
              @if (foto) {
                <img [src]="fotoVista" alt="Foto de la timbrada" class="w-full max-w-sm rounded-xl border border-slate-200">
                <button type="button" class="btn btn-secondary btn-sm" (click)="repetirFoto()"><i-lucide name="rotate-ccw" class="w-3.5 h-3.5" aria-hidden="true"></i-lucide> Repetir foto</button>
              } @else if (camaraActiva) {
                <video #video class="w-full max-w-sm rounded-xl bg-slate-900 -scale-x-100" autoplay playsinline muted></video>
                <div class="flex gap-2">
                  <button type="button" class="btn btn-primary btn-sm" (click)="tomarFoto()"><i-lucide name="camera" class="w-4 h-4" aria-hidden="true"></i-lucide> Tomar foto</button>
                  <button type="button" class="btn btn-secondary btn-sm" (click)="detenerCamara()">Cancelar</button>
                </div>
              } @else {
                <button type="button" class="btn btn-secondary" (click)="abrirCamara()"><i-lucide name="camera" class="w-4 h-4" aria-hidden="true"></i-lucide> Abrir cámara</button>
              }
              @if (errorCamara) {
                <div class="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900" role="status">
                  <p class="font-semibold">{{ errorCamara }}</p>
                  <p class="text-[11px] mt-1">La foto debe tomarse con la cámara en ese momento. Si esta computadora no tiene cámara, timbra desde la app en tu celular.</p>
                </div>
              }
              <canvas #lienzo class="hidden"></canvas>
            </div>

            <button type="button" class="btn btn-cta w-full sm:w-auto" (click)="timbrar()" [disabled]="!foto || procesando || (estado && !estado.puedeTimbrar)">
              <i-lucide name="map-pin" class="w-4 h-4" aria-hidden="true"></i-lucide> {{ procesando ? paso : 'Guardar timbrada' }}
            </button>

            @if (alerta) {
              <div class="rounded-xl border-2 p-3 flex items-start gap-3" [ngClass]="!alerta.aceptada ? 'border-rose-300 bg-rose-50 text-rose-900' : alerta.advertencia ? 'border-amber-300 bg-amber-50 text-amber-900' : 'border-emerald-300 bg-emerald-50 text-emerald-900'" role="alert">
                <i-lucide [name]="!alerta.aceptada ? 'x-circle' : alerta.advertencia ? 'alert-triangle' : 'check-circle'" class="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true"></i-lucide>
                <div><p class="font-extrabold text-sm">{{ alerta.titulo }}</p><p class="text-xs">{{ alerta.mensaje }}</p></div>
              </div>
            }
          </section>

          <section class="bg-white rounded-2xl border border-slate-100 shadow-easydry p-5 space-y-3" aria-label="Mis timbradas">
            @if (miHorario) {
              <div class="rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-xs space-y-1">
                <p class="font-extrabold text-slate-900">Mi horario</p>
                @for (l of resumen(miHorario.semana); track l) { <p class="font-mono">{{ l }}</p> }
                @if (miHorario.porDefecto) { <span class="badge badge-neutral">Horario por defecto</span> }
                @if (miHorario.proximoCambio) {
                  <p class="pt-1 font-bold text-easydry-blue">Desde el {{ miHorario.proximoCambio.vigenteDesde | date:'dd/MM/yyyy' }}:</p>
                  @for (l of resumen(miHorario.proximoCambio.semana); track l) { <p class="font-mono">{{ l }}</p> }
                }
                @if (ajuste) { <p class="text-slate-500 pt-1">Puntual dentro de ±{{ ajuste.toleranciaMin }} min de tu hora.</p> }
              </div>
            }
          </section>
        </div>

        <section class="bg-white rounded-2xl border border-slate-100 shadow-easydry p-5 space-y-3" aria-label="Mi historial de timbradas">
          <div class="flex flex-wrap items-end justify-between gap-3">
            <h2 class="font-extrabold text-slate-900">Mi historial de timbradas</h2>
            <div class="flex flex-wrap items-end gap-3">
              <div><label class="field-label" for="mh-desde">Desde</label><input id="mh-desde" type="date" class="field" [(ngModel)]="misDesde" [max]="misHasta"></div>
              <div><label class="field-label" for="mh-hasta">Hasta</label><input id="mh-hasta" type="date" class="field" [(ngModel)]="misHasta" [min]="misDesde"></div>
              <button type="button" class="btn btn-primary" (click)="cargarMias()">Consultar</button>
            </div>
          </div>
          <app-rrhh-historial [filas]="misFilas" (ver)="verMarca($event)"></app-rrhh-historial>
        </section>
      }

      @if (pestana === 'equipo' && verEquipo) {
        <section class="bg-white rounded-2xl border border-slate-100 shadow-easydry p-5 space-y-3" aria-label="Timbradas del equipo">
          <div class="flex flex-wrap items-end justify-between gap-3">
            <h2 class="font-extrabold text-slate-900">Resumen por día</h2>
            <div class="flex flex-wrap gap-3 items-end">
              <div>
                <label class="field-label" for="rs-desde">Desde</label>
                <input id="rs-desde" type="date" class="field" [(ngModel)]="desde" [max]="hasta">
              </div>
              <div>
                <label class="field-label" for="rs-hasta">Hasta</label>
                <input id="rs-hasta" type="date" class="field" [(ngModel)]="hasta" [min]="desde">
              </div>
              <app-rrhh-filtro-personal [filtro]="filtroPersonal" [regiones]="regiones" [agencias]="agencias" (filtroChange)="filtroPersonal = $event"></app-rrhh-filtro-personal>
              <div>
                <label class="field-label" for="rs-op">Persona</label>
                <select id="rs-op" class="field" [(ngModel)]="filtroPersona">
                  <option value="">Todas</option>
                  @for (p of personasFiltradas; track p.id) { <option [value]="p.id">{{ p.nombre }}</option> }
                </select>
              </div>
              <div>
                <label class="field-label" for="rs-est-ent">Estado de entrada</label>
                <select id="rs-est-ent" class="field" [(ngModel)]="filtroEntrada">
                  <option value="">Todos</option>
                  @for (o of opcionesPuntualidad; track o.id) { <option [value]="o.id">{{ o.nombre }}</option> }
                </select>
              </div>
              <div>
                <label class="field-label" for="rs-est-sal">Estado de salida</label>
                <select id="rs-est-sal" class="field" [(ngModel)]="filtroSalida">
                  <option value="">Todos</option>
                  @for (o of opcionesPuntualidadSalida; track o.id) { <option [value]="o.id">{{ o.nombre }}</option> }
                </select>
              </div>
              <div>
                <label class="field-label" for="rs-est-dia">Estado del día</label>
                <select id="rs-est-dia" class="field" [(ngModel)]="filtroDia">
                  @for (o of filtrosDia; track o.id) { <option [value]="o.id">{{ o.nombre }}</option> }
                </select>
              </div>
              <label class="inline-flex items-center gap-2 text-xs font-bold text-slate-700 min-h-11">
                <input type="checkbox" [(ngModel)]="soloNovedades"> Solo con novedades
              </label>
              <button type="button" class="btn btn-primary" (click)="cargarEquipo()" [disabled]="cargandoEquipo">{{ cargandoEquipo ? 'Cargando…' : 'Consultar' }}</button>
              @if (puedeExportar) {
                <button type="button" class="btn btn-secondary" (click)="exportar('excel')" [disabled]="!filasEquipo.length"><i-lucide name="download" class="w-4 h-4" aria-hidden="true"></i-lucide> Excel</button>
                <button type="button" class="btn btn-secondary" (click)="exportar('pdf')" [disabled]="!filasEquipo.length"><i-lucide name="download" class="w-4 h-4" aria-hidden="true"></i-lucide> PDF</button>
              }
            </div>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3" aria-label="Conteo de puntualidad del periodo">
            <button type="button" class="text-left rounded-xl border p-3 transition-colors" [ngClass]="filtroEntrada === 'ATRASADO' ? 'border-rose-500 bg-rose-50' : 'border-slate-200 hover:border-slate-300'" (click)="alternarFiltroEntrada('ATRASADO')" [attr.aria-pressed]="filtroEntrada === 'ATRASADO'">
              <p class="text-[11px] font-bold uppercase tracking-wider text-slate-500">Atrasos</p>
              <p id="rs-total-atrasos" class="text-2xl font-extrabold font-outfit text-rose-700">{{ conteo.atrasos }}</p>
              <p class="text-[11px] text-slate-500">{{ conteo.minutosAtraso }} min acumulados</p>
            </button>
            <button type="button" class="text-left rounded-xl border p-3 transition-colors" [ngClass]="filtroEntrada === 'A_TIEMPO' ? 'border-emerald-500 bg-emerald-50' : 'border-slate-200 hover:border-slate-300'" (click)="alternarFiltroEntrada('A_TIEMPO')" [attr.aria-pressed]="filtroEntrada === 'A_TIEMPO'">
              <p class="text-[11px] font-bold uppercase tracking-wider text-slate-500">Entradas a tiempo</p>
              <p class="text-2xl font-extrabold font-outfit text-emerald-700">{{ conteo.entradasATiempo }}</p>
            </button>
            <button type="button" class="text-left rounded-xl border p-3 transition-colors" [ngClass]="filtroEntrada === 'MUY_ANTES' ? 'border-sky-500 bg-sky-50' : 'border-slate-200 hover:border-slate-300'" (click)="alternarFiltroEntrada('MUY_ANTES')" [attr.aria-pressed]="filtroEntrada === 'MUY_ANTES'">
              <p class="text-[11px] font-bold uppercase tracking-wider text-slate-500">Entradas muy antes</p>
              <p class="text-2xl font-extrabold font-outfit text-sky-700">{{ conteo.entradasMuyAntes }}</p>
            </button>
          </div>
          @if (conteo.porPersona.length) {
            <details class="rounded-xl border border-slate-200 p-3" open>
              <summary class="cursor-pointer text-sm font-extrabold text-slate-800">Resumen por persona ({{ conteo.porPersona.length }}) · cuántas veces se atrasó cada una</summary>
              <div class="max-h-80 overflow-auto mt-2">
                <table id="rs-resumen" class="w-full text-sm">
                  <thead><tr class="text-left text-xs text-slate-500 border-b border-slate-200"><th class="py-1 pr-3 font-bold">Persona</th><th class="py-1 pr-3 font-bold text-right">Veces atrasado</th><th class="py-1 pr-3 font-bold text-right">Min. de atraso</th><th class="py-1 pr-3 font-bold text-right">A tiempo</th><th class="py-1 pr-3 font-bold text-right">Muy antes</th><th class="py-1 pr-3 font-bold text-right">Salió muy antes</th><th class="py-1 pr-3 font-bold text-right">Incompletos</th><th class="py-1 pr-3 font-bold text-right">Sin marca</th><th></th></tr></thead>
                  <tbody>
                    @for (p of conteo.porPersona; track p.userId) {
                      <tr class="border-b border-slate-100">
                        <td class="py-1 pr-3 font-semibold text-slate-900">{{ p.persona }}</td>
                        <td class="py-1 pr-3 text-right font-extrabold" [ngClass]="p.atrasos ? 'text-rose-700' : 'text-slate-400'">{{ p.atrasos }}</td>
                        <td class="py-1 pr-3 text-right font-mono">{{ p.minutos }}</td>
                        <td class="py-1 pr-3 text-right">{{ p.aTiempo }}</td>
                        <td class="py-1 pr-3 text-right">{{ p.muyAntes }}</td>
                        <td class="py-1 pr-3 text-right">{{ p.salidasMuyAntes }}</td>
                        <td class="py-1 pr-3 text-right">{{ p.incompletos }}</td>
                        <td class="py-1 pr-3 text-right">{{ p.sinMarca }}</td>
                        <td class="py-1 text-right"><button type="button" class="btn btn-secondary btn-sm whitespace-nowrap" (click)="verHistorial(p.userId, p.persona)">Ver historial</button></td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </details>
          }
          <div class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead><tr class="text-left text-xs text-slate-500 border-b border-slate-200">
                <th class="py-2 pr-3 font-bold">Fecha</th><th class="py-2 pr-3 font-bold">Persona</th><th class="py-2 pr-3 font-bold">Horario</th><th class="py-2 pr-3 font-bold">Entrada</th><th class="py-2 pr-3 font-bold">Salida</th><th class="py-2 pr-3 font-bold">Horas programadas</th><th class="py-2 pr-3 font-bold">Horas trabajadas</th><th class="py-2 pr-3 font-bold">Horas extras</th><th class="py-2 pr-3 font-bold">Permiso de salida</th><th class="py-2 font-bold">Estado</th>
              </tr></thead>
              <tbody>
                @for (d of filasPagina; track d.dia + d.userId) {
                  <tr class="border-b border-slate-100 align-top">
                    <td class="py-2 pr-3 whitespace-nowrap">{{ d.dia | date:'EEE dd/MM' }}</td>
                    <td class="py-2 pr-3"><button type="button" class="text-left font-semibold text-slate-900 hover:text-easydry-blue hover:underline" (click)="verHistorial(d.userId, d.persona)" title="Ver su historial">{{ d.persona }}</button></td>
                    <td class="py-2 pr-3 font-mono text-xs whitespace-nowrap">{{ d.horario ? d.horario.entrada + '–' + d.horario.salida : '—' }}</td>
                    <td class="py-2 pr-3"><app-rrhh-marca-celda [marca]="d.entrada" [puntualidad]="d.puntualidadEntrada" [minutos]="d.minutosEntrada" (ver)="verMarca($event)"></app-rrhh-marca-celda></td>
                    <td class="py-2 pr-3"><app-rrhh-marca-celda [marca]="d.salida" [puntualidad]="d.puntualidadSalida" [minutos]="d.minutosSalida" (ver)="verMarca($event)"></app-rrhh-marca-celda></td>
                    <td class="py-2 pr-3 font-mono">{{ d.horasProgramadas !== null ? (d.horasProgramadas | number:'1.1-2') + ' h' : '—' }}</td>
                    <td class="py-2 pr-3 font-mono">{{ d.horasReales !== null ? (d.horasReales | number:'1.1-2') + ' h' : '—' }}</td>
                    <td class="py-2 pr-3 font-mono">{{ d.minutosDespuesSalida !== null ? horasMinutos(d.minutosDespuesSalida) : '—' }}</td>
                    <td class="py-2 pr-3 text-xs">
                      @if (d.permisoEntrada; as pe) {
                        <p class="whitespace-nowrap font-mono">Entra a las {{ pe.hasta }}
                          @if (puedePermisos && d.dia === hoy && !d.entrada) { <button type="button" class="ml-1 text-rose-700 font-sans font-bold hover:underline" (click)="abrirPermiso('anular', d, pe.id)" [attr.aria-label]="'Anular el permiso de entrada de ' + d.persona">Anular</button> }
                        </p>
                      }
                      @for (p of permisosDe(d); track p.id ?? p.desde) {
                        <p class="whitespace-nowrap font-mono">{{ p.desde }} → {{ p.hasta ?? 'sin regreso' }}
                          @if (puedePermisos && d.dia === hoy && p.id && !d.salida) { <button type="button" class="ml-1 text-rose-700 font-sans font-bold hover:underline" (click)="abrirPermiso('anular', d, p.id)" [attr.aria-label]="'Anular el permiso de ' + d.persona">Anular</button> }
                        </p>
                      }
                      @if (puedePermisos && d.dia === hoy) {
                        @let abierto = permisoAbierto(d);
                        @if (!d.entrada) {
                          @if (d.permisoEntrada) { <span class="text-slate-400">Sin entrada hoy</span> }
                          @else { <button type="button" class="btn btn-secondary btn-sm whitespace-nowrap" (click)="abrirPermiso('entrada', d)">Permiso de entrada</button> }
                        } @else if (d.salida) {
                          <span class="text-slate-400">Ya marcó su salida</span>
                        } @else if (abierto) {
                          <button type="button" class="btn btn-secondary btn-sm whitespace-nowrap mt-1" (click)="abrirPermiso('regreso', d, abierto.id!)">Fin de permiso</button>
                        } @else {
                          <button type="button" class="btn btn-secondary btn-sm whitespace-nowrap mt-1" (click)="abrirPermiso('salida', d)">Salió con permiso</button>
                        }
                      }
                    </td>
                    <td class="py-2">
                      <span class="badge" [ngClass]="etiqueta(d.estado).clase">{{ etiqueta(d.estado).nombre }}</span>
                      @if (d.observaciones.length > 1) { <span class="block text-[11px] text-slate-500">{{ observaciones(d) }}</span> }
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="10" class="py-8 text-center text-sm text-slate-500">{{ cargandoEquipo ? 'Cargando…' : 'No hay días con esos filtros.' }}</td></tr>
                }
              </tbody>
            </table>
          </div>
          @if (totalPaginas > 1) {
            <div class="flex items-center justify-between gap-3 text-xs">
              <span class="text-slate-500">{{ filasEquipo.length }} filas · página {{ paginaActual }} de {{ totalPaginas }}</span>
              <span class="flex gap-2">
                <button type="button" class="btn btn-secondary btn-sm" (click)="irAPagina(paginaActual - 1)" [disabled]="paginaActual === 1">Anterior</button>
                <button type="button" class="btn btn-secondary btn-sm" (click)="irAPagina(paginaActual + 1)" [disabled]="paginaActual === totalPaginas">Siguiente</button>
              </span>
            </div>
          }
          <p class="text-[11px] text-slate-500">«Sin marca» es un día de trabajo sin ninguna timbrada; puede deberse a un permiso o a vacaciones, que este módulo aún no registra. «Incompleto» es un día con una sola marca: no se calculan horas. Al contar las horas, una marca dentro de ±{{ ajuste?.toleranciaMin ?? 10 }} min vale como la hora exacta del horario. A todos se les descuenta 1 hora de almuerzo (de 13:00 a 14:00): un horario de 08:00 a 17:00 son 8 horas. Las horas programadas son las del horario de ese día, sin el almuerzo; las horas extras son el tiempo marcado después de la hora de salida. «Salió con permiso» deja de contar horas desde la hora del permiso: si no regresó no debe timbrar la salida; si regresó, el tiempo fuera se descuenta y sí debe timbrarla.</p>
        </section>
      }

      @if (pestana === 'horarios' && verEquipo) { <app-rrhh-horarios></app-rrhh-horarios> }

      <app-rrhh-permiso-salida-modal [solicitud]="permiso" (cerrado)="permiso = null" (guardado)="permiso = null; cargarEquipo()"></app-rrhh-permiso-salida-modal>

      <app-modal [isOpen]="!!historialDe" [title]="historialDe ? 'Historial · ' + historialDe.persona : ''" icon="history" size="xl" (close)="historialDe = null">
        @if (historialDe) {
          <p class="text-xs text-slate-500 mb-3">Del {{ desde | date:'dd/MM/yyyy' }} al {{ hasta | date:'dd/MM/yyyy' }} (el periodo consultado en «Timbradas del equipo»).</p>
          <app-rrhh-historial [filas]="filasDe(historialDe.userId)" (ver)="verMarca($event)"></app-rrhh-historial>
        }
      </app-modal>

      <app-modal [isOpen]="!!elegida" [title]="elegida ? (elegida.marca.tipo === 'ENTRADA' ? 'Entrada' : 'Salida') + ' · ' + elegida.marca.persona : ''" icon="camera" size="lg" (close)="elegida = null">
        @if (elegida) { <app-rrhh-marca-detalle [elegida]="elegida"></app-rrhh-marca-detalle> }
      </app-modal>
    </div>
  `,
})
export class RrhhTimbradasComponent implements OnInit, OnDestroy {
  private readonly api = inject(RrhhService);
  private readonly auth = inject(AuthService);
  private readonly almacenamiento = inject(StorageUploadService);
  private readonly toast = inject(ToastService);

  readonly zona = ZONA_ECUADOR;
  verMarcar = false;
  verEquipo = false;
  readonly resumen = resumenSemana;
  pestana: Pestana = 'marcar';

  estado: EstadoTimbrada | null = null;
  foto: Blob | null = null;
  fotoVista = '';
  camaraActiva = false;
  errorCamara = '';
  procesando = false;
  paso = '';
  alerta: Alerta | null = null;
  misMarcas: TimbradaApi[] = [];
  misEvaluacion: EvaluacionDiaApi[] = [];
  miHorario: HorarioPersonaApi | null = null;
  ajuste: AjusteHorarioApi | null = null;
  nombreMio = '';

  desde = aDia(new Date(Date.now() - 13 * 86_400_000));
  hasta = aDia(new Date());
  filtroPersona = '';
  soloNovedades = false;
  filtroDia: FiltroDia = '';
  readonly filtrosDia = FILTROS_DIA;
  misDesde = aDia(new Date(Date.now() - 29 * 86_400_000));
  misHasta = aDia(new Date());
  private pagina = 1;
  filtroEntrada: Puntualidad | '' = '';
  filtroSalida: Puntualidad | '' = '';
  readonly puntual = ETIQUETA_PUNTUALIDAD;
  readonly opcionesPuntualidad = (Object.keys(ETIQUETA_PUNTUALIDAD) as Puntualidad[]).map((id) => ({ id, nombre: ETIQUETA_PUNTUALIDAD[id].nombre }));
  readonly opcionesPuntualidadSalida = (Object.keys(ETIQUETA_PUNTUALIDAD_SALIDA) as Puntualidad[]).map((id) => ({ id, nombre: ETIQUETA_PUNTUALIDAD_SALIDA[id].nombre }));
  filtroPersonal: FiltroPersonal = sinFiltroPersonal();
  cargandoEquipo = false;
  marcasEquipo: TimbradaApi[] = [];
  evaluacionEquipo: EvaluacionDiaApi[] = [];
  personas: PersonaEquipo[] = [];

  puedePermisos = false;
  readonly hoy = aDia(new Date());
  permiso: SolicitudPermiso | null = null;

  elegida: MarcaElegida | null = null;
  historialDe: { userId: string; persona: string } | null = null;

  private cacheHistorial: { userId: string; origen: EvaluacionDiaApi[]; filas: FilaDia[] } | null = null;
  private flujo: MediaStream | null = null;
  @ViewChild('video') private video?: ElementRef<HTMLVideoElement>;
  @ViewChild('lienzo') private lienzo?: ElementRef<HTMLCanvasElement>;

  ngOnInit(): void {
    this.verMarcar = this.auth.puede('rrhh.timbrar');
    this.verEquipo = this.auth.puede('rrhh.timbradas.ver');
    this.puedePermisos = this.auth.puede('rrhh-timbradas.equipo.permisos');
    this.pestana = this.verMarcar ? 'marcar' : 'equipo';
    if (this.verMarcar) { this.cargarEstado(); this.cargarMias(); this.cargarHorario(); }
    if (this.verEquipo) this.cargarEquipo();
  }

  ngOnDestroy(): void { this.detenerCamara(); this.soltarFoto(); }

  get misFilas(): FilaDia[] {
    const yo = this.misEvaluacion[0]?.userId ?? '';
    return filasDelRango(this.misEvaluacion, this.misMarcas, new Map([[yo, this.nombreMio]])).filter((f) => f.estado !== 'SIN_HORARIO');
  }

  /** Las regiones de las personas a la vista (Sierra, Costa…), para el filtro. */
  get regiones(): string[] {
    return [...new Set(this.personas.map((p) => p.region).filter((r): r is string => !!r))].sort((a, b) => a.localeCompare(b, 'es'));
  }

  /** Las agencias de las personas a la vista (de la región elegida, si hay una), para el filtro. */
  get agencias(): string[] {
    const region = this.filtroPersonal.region;
    return [...new Set(this.personas.filter((p) => !region || p.region === region).map((p) => p.agencia).filter((a): a is string => !!a))].sort((a, b) => a.localeCompare(b, 'es'));
  }

  get personasFiltradas(): PersonaEquipo[] {
    return this.personas.filter((p) => pasaFiltroPersonal(p, this.filtroPersonal));
  }

  /** Los días del periodo de las personas que pasan los filtros de persona: sobre esto se cuentan los atrasos. */
  private get filasDelPeriodo(): FilaDia[] {
    const visibles = new Set(this.personasFiltradas.map((p) => p.id));
    const nombres = new Map(this.personas.map((p) => [p.id, p.nombre] as const));
    return filasDelRango(this.evaluacionEquipo, this.marcasEquipo, nombres).filter((f) => f.estado !== 'SIN_HORARIO' && visibles.has(f.userId));
  }

  get conteo(): ConteoPuntualidad {
    return contarPuntualidad(this.filasDelPeriodo);
  }

  get filasEquipo(): FilaDia[] {
    return this.filasDelPeriodo
      .filter((f) => !this.filtroEntrada || f.puntualidadEntrada === this.filtroEntrada)
      .filter((f) => !this.filtroSalida || f.puntualidadSalida === this.filtroSalida)
      .filter((f) => pasaFiltroDia(f, this.filtroDia))
      .filter((f) => !this.soloNovedades || ESTADOS_NOVEDAD.has(f.estado) || f.observaciones.includes('ATRASO'));
  }

  /** La tabla va por páginas: cada fila puede traer dos fotos. */
  get totalPaginas(): number { return Math.max(1, Math.ceil(this.filasEquipo.length / FILAS_POR_PAGINA)); }
  get paginaActual(): number { return Math.min(this.pagina, this.totalPaginas); }
  get filasPagina(): FilaDia[] { return this.filasEquipo.slice((this.paginaActual - 1) * FILAS_POR_PAGINA, this.paginaActual * FILAS_POR_PAGINA); }
  irAPagina(n: number): void { this.pagina = Math.min(Math.max(1, n), this.totalPaginas); }

  alternarFiltroEntrada(estado: Puntualidad): void {
    this.filtroEntrada = this.filtroEntrada === estado ? '' : estado;
  }

  get misAtrasos(): number {
    return contarPuntualidad(this.misFilas).atrasos;
  }

  etiqueta(e: EvaluacionDiaApi['estado']) { return ETIQUETA_ESTADO_DIA[e]; }
  readonly horasMinutos = textoHorasMinutos;
  observaciones(d: FilaDia): string { return d.observaciones.map((o) => ETIQUETA_ESTADO_DIA[o].nombre).join(' · '); }

  get puedeExportar(): boolean { return this.auth.puede('rrhh-timbradas.equipo.exportar'); }

  exportar(formato: 'excel' | 'pdf'): void {
    const filas = this.filasEquipo;
    if (formato === 'excel') void exportarCumplimientoExcel(filas, this.desde, this.hasta, contarPuntualidad(filas).porPersona);
    else exportarCumplimientoPdf(filas, this.desde, this.hasta);
  }

  verificacion(v: string): string { return ETIQUETA_VERIFICACION[v] ?? v; }

  private cargarEstado(): void { this.api.estadoTimbrada().subscribe({ next: (e) => (this.estado = e) }); }
  cargarMias(): void {
    this.api.misTimbradas(this.misDesde, this.misHasta).subscribe({
      next: (r) => { this.misMarcas = r.filas; this.misEvaluacion = r.evaluacion; this.nombreMio = r.filas[0]?.persona ?? this.nombreMio; },
      error: (e) => this.toast.error('No se pudo cargar tu historial', mensajeDe(e, 'Inténtalo de nuevo.')),
    });
  }
  private cargarHorario(): void { this.api.miHorario().subscribe({ next: (h) => { this.miHorario = h; this.ajuste = h.ajuste; } }); }

  cargarEquipo(): void {
    this.cargandoEquipo = true;
    this.api.timbradasEquipo(this.desde, this.hasta, this.filtroPersona || undefined).subscribe({
      next: (r) => { this.marcasEquipo = r.filas; this.personas = r.personas; this.evaluacionEquipo = r.evaluacion; this.cargandoEquipo = false; },
      error: () => { this.cargandoEquipo = false; },
    });
  }

  // ───────────────────────── Salida con permiso ─────────────────────────

  /** Tolera respuestas de un servidor que aún no trae los permisos. */
  permisosDe(d: FilaDia) { return d.permisos ?? []; }
  permisoAbierto(d: FilaDia) { return this.permisosDe(d).find((p) => !p.hasta) ?? null; }

  abrirPermiso(modo: SolicitudPermiso['modo'], fila: FilaDia, permisoId?: string): void {
    this.permiso = { modo, userId: fila.userId, persona: fila.persona, entrada: fila.entradaReal, horario: fila.horario ? `${fila.horario.entrada}–${fila.horario.salida}` : null, permisoId };
  }

  // ───────────────────────── Ver una marca ─────────────────────────

  verMarca(elegida: MarcaElegida): void {
    this.elegida = elegida;
  }

  verHistorial(userId: string, persona: string): void {
    this.historialDe = { userId, persona };
  }

  /** Los días de una persona en el periodo consultado, sin los filtros de la tabla. */
  filasDe(userId: string): FilaDia[] {
    if (this.cacheHistorial?.userId !== userId || this.cacheHistorial.origen !== this.evaluacionEquipo) {
      this.cacheHistorial = { userId, origen: this.evaluacionEquipo, filas: this.filasDelPeriodo.filter((f) => f.userId === userId) };
    }
    return this.cacheHistorial.filas;
  }

  // ───────────────────────── Cámara ─────────────────────────

  async abrirCamara(): Promise<void> {
    this.errorCamara = '';
    if (!navigator.mediaDevices?.getUserMedia) {
      this.errorCamara = 'Este navegador no permite usar la cámara.';
      return;
    }
    try {
      this.flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
      this.camaraActiva = true;
      setTimeout(() => { if (this.video) this.video.nativeElement.srcObject = this.flujo; });
    } catch {
      this.errorCamara = 'No se pudo abrir la cámara: no hay una disponible o no diste el permiso.';
    }
  }

  tomarFoto(): void {
    const v = this.video?.nativeElement;
    const c = this.lienzo?.nativeElement;
    if (!v || !c || !v.videoWidth) { this.errorCamara = 'La cámara aún no está lista. Espera un segundo e inténtalo de nuevo.'; return; }
    c.width = Math.min(1024, v.videoWidth);
    c.height = Math.round((c.width * v.videoHeight) / v.videoWidth);
    const dibujo = c.getContext('2d')!;
    // Como un espejo: la foto queda igual que lo que la persona vio al tomarla.
    dibujo.setTransform(-1, 0, 0, 1, c.width, 0);
    dibujo.drawImage(v, 0, 0, c.width, c.height);
    c.toBlob((blob) => {
      if (!blob) { this.errorCamara = 'No se pudo guardar la foto. Inténtalo de nuevo.'; return; }
      this.soltarFoto();
      this.foto = blob;
      this.fotoVista = URL.createObjectURL(blob);
      this.detenerCamara();
    }, 'image/jpeg', 0.85);
  }

  repetirFoto(): void { this.soltarFoto(); this.alerta = null; void this.abrirCamara(); }

  private soltarFoto(): void {
    if (this.fotoVista) URL.revokeObjectURL(this.fotoVista);
    this.foto = null;
    this.fotoVista = '';
  }

  detenerCamara(): void {
    this.flujo?.getTracks().forEach((t) => t.stop());
    this.flujo = null;
    this.camaraActiva = false;
  }

  // ───────────────────────── Timbrar ─────────────────────────

  /** Lee el GPS del dispositivo. Devuelve null si no se pudo (el servidor decide si eso es motivo de rechazo). */
  private leerUbicacion(): Promise<GeolocationPosition | null> {
    return new Promise((ok) => {
      if (!navigator.geolocation) { ok(null); return; }
      navigator.geolocation.getCurrentPosition((p) => ok(p), () => ok(null), { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
    });
  }

  async timbrar(): Promise<void> {
    if (!this.foto || this.procesando) return;
    this.procesando = true;
    this.alerta = null;
    try {
      this.paso = 'Tomando ubicación…';
      const pos = await this.leerUbicacion();
      this.paso = 'Subiendo foto…';
      const fotoUrl = await this.almacenamiento.uploadMedia(this.foto, { category: 'RRHH', type: 'FOTO_TIMBRADA', fileName: `timbrada_${Date.now()}.jpg`, contentType: 'image/jpeg' });
      this.paso = 'Registrando…';
      const r = await this.registrar(fotoUrl, pos);
      const marcaTxt = r.tipo === 'ENTRADA' ? 'Entrada' : 'Salida';
      this.alerta = { aceptada: true, advertencia: !!r.alerta, titulo: `${marcaTxt} registrada`, mensaje: r.alerta ? `${r.alerta} ${r.mensaje}` : r.mensaje };
      if (r.alerta) this.toast.warning(`${marcaTxt} registrada antes de la hora`, r.alerta);
      else this.toast.success(`${marcaTxt} registrada`, r.mensaje);
      this.soltarFoto();
      this.cargarEstado();
      this.cargarMias();
      if (this.verEquipo) this.cargarEquipo();
    } catch (e) {
      const mensaje = mensajeDe(e, 'No se pudo registrar la timbrada.');
      this.alerta = { aceptada: false, titulo: 'No se registró', mensaje };
    } finally {
      this.procesando = false;
      this.paso = '';
    }
  }

  private registrar(fotoUrl: string, pos: GeolocationPosition | null): Promise<ResultadoTimbrada> {
    return new Promise<ResultadoTimbrada>((ok, mal) =>
      this.api
        .timbrar({
          fotoUrl,
          origen: 'WEB',
          horaDispositivo: new Date().toISOString(),
          ...(pos ? { latitud: pos.coords.latitude, longitud: pos.coords.longitude, precisionM: pos.coords.accuracy } : {}),
        })
        .subscribe({ next: ok, error: mal }),
    );
  }
}
