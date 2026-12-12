import { Component, EventEmitter, Input, OnInit, Output, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ServicioExtra } from '../../core/models';
import { ServiciosExtrasService } from '../../core/services/servicios-extras.service';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import { ToastService } from '../../shared/services/toast.service';
import { nombreCompleto } from '../../core/utils/nombre-persona';

interface LineaReparto {
  insumoId: string;
  nombre: string;
  unidad: string;
  pendiente: number;
  anterior: number;
  /** El coordinador la escribió a mano: cambiar el porcentaje ya no la recalcula. */
  manual: boolean;
}

const redondear = (n: number) => Math.round(n * 10000) / 10000;

/** Relevo de un servicio especial en pausa: primero el avance; luego el nuevo pulidor y qué insumos se descuentan a cada uno. */
@Component({
  selector: 'app-relevo-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, ModalComponent],
  template: `
    <app-modal size="lg" [isOpen]="true" [title]="'Relevar pulidor · ' + servicio.codigoSE" icon="user" (close)="cerrar.emit()">
      <div class="space-y-4 text-xs">
        <p class="text-slate-600">
          {{ servicio.servicioNombre }} · {{ servicio.vehiculoInfo?.placa || servicio.placa }} · Lo tiene <b>{{ servicio.operadorNombre }}</b>, en pausa
          @if (servicio.motivoUltimaPausa) { ({{ servicio.motivoUltimaPausa }}) }.
        </p>

        @if (paso === 1) {
          <div class="space-y-3">
            <label for="relevo-pct" class="block font-bold text-slate-700 uppercase">¿Qué porcentaje del servicio está avanzado? *</label>
            <div class="flex flex-wrap gap-2">
              @for (op of opciones; track op) {
                <button type="button" (click)="porcentaje = op"
                  class="px-3 py-2 rounded-xl border font-extrabold cursor-pointer"
                  [ngClass]="porcentaje === op ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'">{{ op }}%</button>
              }
            </div>
            <div class="flex items-center gap-2">
              <input id="relevo-pct" type="number" [min]="minimo" max="99" step="1" [(ngModel)]="porcentaje"
                class="w-28 p-2.5 bg-white border border-slate-200 rounded-xl">
              <span class="text-slate-500">Entre {{ minimo }} y 99. Si ya está terminado, no necesita relevo.</span>
            </div>
          </div>
        } @else {
          <div class="space-y-3">
            <div>
              <label for="relevo-nuevo" class="block font-bold text-slate-700 uppercase mb-1">Pulidor que toma el relevo *</label>
              <select id="relevo-nuevo" [(ngModel)]="nuevoId" (ngModelChange)="cargarKit()" class="w-full p-2.5 bg-white border border-slate-200 rounded-xl">
                <option value="">{{ cargando ? 'Cargando pulidores…' : 'Selecciona un pulidor' }}</option>
                @for (p of pulidores; track p.id) { <option [value]="p.id">{{ nombre(p) }}</option> }
              </select>
              @if (!cargando && !pulidores.length) { <p class="text-rose-700 mt-1">No hay otro pulidor disponible en la región de esta OT.</p> }
            </div>

            @if (lineas.length) {
              <div class="space-y-2">
                <p class="font-bold text-slate-700 uppercase">Insumos (avance {{ porcentaje }}%)</p>
                <p class="text-slate-500">Lo que usó el anterior se descuenta de su kit ahora. El resto lo usa el nuevo y se le descuenta al finalizar. Ajusta las cantidades si es distinto.</p>
                @for (l of lineas; track l.insumoId) {
                  <div class="rounded-xl border border-slate-200 p-2.5 grid grid-cols-2 sm:grid-cols-[1fr_9rem_9rem] gap-2 items-center">
                    <div class="col-span-2 sm:col-span-1">
                      <p class="font-semibold text-slate-800">{{ l.nombre }}</p>
                      <p class="text-slate-500">Pendiente: {{ l.pendiente }} {{ l.unidad }}</p>
                    </div>
                    <label class="block">
                      <span class="block text-[11px] text-slate-500">Usó {{ servicio.operadorNombre }}</span>
                      <input type="number" min="0" [max]="l.pendiente" step="any" [(ngModel)]="l.anterior" (ngModelChange)="l.manual = true"
                        class="w-full p-2 bg-white border border-slate-200 rounded-lg" [class.border-rose-400]="!valida(l)">
                    </label>
                    <div>
                      <span class="block text-[11px] text-slate-500">Usará el nuevo</span>
                      <p class="font-mono font-extrabold text-indigo-900 py-1">{{ paraNuevo(l) }} {{ l.unidad }}</p>
                      @if (faltaEnKit(l)) { <p class="text-rose-700 text-[11px]">En su kit: {{ kit[l.insumoId] || 0 }}</p> }
                    </div>
                  </div>
                }
              </div>
            }

            <div>
              <label for="relevo-obs" class="block font-bold text-slate-700 uppercase mb-1">Por qué se releva (opcional)</label>
              <input id="relevo-obs" type="text" maxlength="300" [(ngModel)]="observacion" class="w-full p-2.5 bg-white border border-slate-200 rounded-xl">
            </div>
            <p class="text-slate-500">El servicio sigue en pausa hasta que el nuevo pulidor grabe su evidencia y la quite. Las evidencias de inicio y de pausa se conservan.</p>
          </div>
        }
      </div>

      <div modal-footer class="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 w-full">
        @if (paso === 1) {
          <button type="button" (click)="cerrar.emit()" class="btn btn-secondary w-full sm:w-auto">Cancelar</button>
          <button type="button" (click)="continuar()" [disabled]="!porcentajeValido"
            class="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50 cursor-pointer w-full sm:w-auto justify-center">Continuar</button>
        } @else {
          <button type="button" (click)="paso = 1" [disabled]="guardando" class="btn btn-secondary w-full sm:w-auto">Atrás</button>
          <button type="button" (click)="confirmar()" [disabled]="!puedeConfirmar"
            class="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50 cursor-pointer w-full sm:w-auto justify-center">
            {{ guardando ? 'Guardando…' : 'Confirmar relevo' }}
          </button>
        }
      </div>
    </app-modal>
  `,
})
export class RelevoModalComponent implements OnInit {
  private extras = inject(ServiciosExtrasService);
  private toast = inject(ToastService);

  @Input({ required: true }) servicio!: ServicioExtra;
  /** Región de la OT: solo se ofrecen pulidores de ella. */
  @Input() regionId = '';
  @Output() cerrar = new EventEmitter<void>();
  @Output() relevado = new EventEmitter<void>();

  paso: 1 | 2 = 1;
  porcentaje: number | null = null;
  minimo = 0;
  opciones: number[] = [];
  nuevoId = '';
  observacion = '';
  pulidores: any[] = [];
  cargando = true;
  guardando = false;
  lineas: LineaReparto[] = [];
  kit: Record<string, number> = {};
  private kitCargado = false;
  readonly nombre = nombreCompleto;

  ngOnInit(): void {
    this.minimo = this.servicio.porcentajeAvance ?? 0;
    this.opciones = [10, 25, 50, 75, 90].filter((p) => p >= this.minimo);
    this.lineas = ((this.servicio.insumosReceta || []) as any[])
      .map((i) => ({
        insumoId: String(i.insumoId || i.productoId || ''),
        nombre: i.insumoNombre || i.productoNombre || i.nombre || 'Insumo',
        unidad: i.unidadMedida || i.unidad || '',
        pendiente: redondear(Number(i.cantidad ?? i.cantidadSugerida ?? 0)),
        anterior: 0,
        manual: false,
      }))
      .filter((l) => l.insumoId);
    this.extras.getPulidoresPorRegion(this.regionId || undefined).subscribe((lista) => {
      const agencia = String(this.servicio.agenciaId || '');
      // Móviles de la región y el fijo de la agencia de la OT, menos quien lo tiene ahora.
      this.pulidores = (lista || []).filter((p) => {
        const suya = String(p.agenciaId || p.agencia?.id || '');
        if (String(p.id) === String(this.servicio.operadorId)) return false;
        if (suya && suya !== agencia) return false;
        return !this.regionId || String(p.regionId || p.agencia?.regionId || '') === this.regionId;
      });
      this.cargando = false;
    });
  }

  get porcentajeValido(): boolean {
    const p = this.porcentaje;
    return p !== null && Number.isInteger(p) && p >= this.minimo && p <= 99;
  }

  continuar(): void {
    if (!this.porcentajeValido) return;
    const proporcion = (this.porcentaje! - this.minimo) / (100 - this.minimo);
    for (const l of this.lineas) if (!l.manual) l.anterior = redondear(l.pendiente * proporcion);
    this.paso = 2;
  }

  cargarKit(): void {
    this.kit = {};
    this.kitCargado = false;
    const id = this.nuevoId;
    if (!id) return;
    this.extras.getStockPulidor(id).subscribe((stock) => {
      if (id !== this.nuevoId) return;
      for (const s of stock) this.kit[String(s.insumoId)] = (this.kit[String(s.insumoId)] || 0) + Number(s.cantidadActual || 0);
      this.kitCargado = true;
    });
  }

  valida(l: LineaReparto): boolean {
    const n = Number(l.anterior);
    return l.anterior !== null && Number.isFinite(n) && n >= 0 && n <= l.pendiente;
  }

  paraNuevo(l: LineaReparto): number {
    return this.valida(l) ? redondear(l.pendiente - Number(l.anterior)) : 0;
  }

  faltaEnKit(l: LineaReparto): boolean {
    return this.kitCargado && this.paraNuevo(l) > (this.kit[l.insumoId] || 0);
  }

  get puedeConfirmar(): boolean {
    return !this.guardando && !!this.nuevoId && this.porcentajeValido && this.lineas.every((l) => this.valida(l));
  }

  confirmar(): void {
    if (!this.puedeConfirmar) return;
    this.guardando = true;
    this.extras
      .relevarServicioExtra(this.servicio.id, {
        nuevoOperadorId: this.nuevoId,
        porcentaje: this.porcentaje!,
        insumos: this.lineas.map((l) => ({ insumoId: l.insumoId, cantidadAnterior: Number(l.anterior) })),
        observacion: this.observacion.trim() || undefined,
      })
      .subscribe({
        next: () => {
          this.toast.success('Relevo registrado', `${this.servicio.codigoSE} pasó al nuevo pulidor.`);
          this.relevado.emit();
        },
        error: (err) => {
          this.guardando = false;
          const msg = err?.error?.message || err?.message || 'No se pudo registrar el relevo.';
          this.toast.error('No se pudo relevar', Array.isArray(msg) ? msg.join('. ') : msg);
        },
      });
  }
}
