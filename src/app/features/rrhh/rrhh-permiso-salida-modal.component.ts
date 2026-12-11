import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import { ToastService } from '../../shared/services/toast.service';
import { RrhhService } from '../../core/services/rrhh.service';

/** Qué se le pide al modal: dar un permiso de salida, registrar el regreso de uno abierto o anular uno puesto por error. */
export interface SolicitudPermiso {
  modo: 'entrada' | 'salida' | 'regreso' | 'anular';
  userId: string;
  persona: string;
  /** HH:mm de su entrada de hoy, solo para mostrarla. */
  entrada?: string | null;
  /** Horario de hoy (HH:mm–HH:mm), solo para mostrarlo en el permiso de entrada. */
  horario?: string | null;
  /** El permiso al que se refiere (regreso y anular). */
  permisoId?: string;
}

const mensajeDe = (e: unknown, defecto: string): string => {
  const m = (e as { error?: { message?: string | string[] } } | null)?.error?.message;
  return Array.isArray(m) ? m.join(', ') : m ? String(m) : defecto;
};

/** La hora de Ecuador ahora mismo, HH:mm, para proponerla en el formulario. */
const horaAhora = (): string => new Date(Date.now() - 5 * 3_600_000).toISOString().slice(11, 16);

/**
 * Modal de «Salió con permiso», «Fin de permiso» y «Anular permiso». Lo usan Timbradas del equipo y Horarios. Al guardar avisa con `guardado`
 * para que la pantalla vuelva a cargar sus datos.
 */
@Component({
  selector: 'app-rrhh-permiso-salida-modal',
  standalone: true,
  imports: [FormsModule, ModalComponent],
  template: `
    <app-modal [isOpen]="!!solicitud" [title]="titulo" icon="log-out" size="md" (close)="cerrar()">
      @if (solicitud) {
        <form class="space-y-3" (ngSubmit)="guardar()">
          @if (solicitud.modo === 'anular') {
            <p class="text-sm text-slate-700">¿Anular el permiso de salida de <strong>{{ solicitud.persona }}</strong>? Volverán a contar sus horas.</p>
          } @else {
            <p class="text-sm text-slate-700"><strong>{{ solicitud.persona }}</strong>@if (solicitud.entrada) { · entrada {{ solicitud.entrada }} }@if (solicitud.horario) { · horario {{ solicitud.horario }} }</p>
            <div>
              <label class="field-label" for="ps-hora">{{ solicitud.modo === 'entrada' ? 'Entra hoy a las' : solicitud.modo === 'salida' ? 'Tiene permiso desde las' : 'Regresó a las' }}</label>
              <input id="ps-hora" name="hora" type="time" class="field" [(ngModel)]="hora" required>
              <p class="text-[11px] text-slate-500 mt-1">
                @if (solicitud.modo === 'entrada') { Esa hora pasa a ser su hora de entrada de hoy: no se le cuenta atraso ni debe timbrar antes. Cuando llegue, timbra como siempre. }
                @else if (solicitud.modo === 'salida') { Desde esa hora deja de contar sus horas. Si no regresa, no deberá timbrar la salida; si regresa, tú registras la hora del regreso y entonces sí la timbra. }
                @else { Se descuenta el tiempo fuera y, al terminar su jornada, deberá timbrar su salida. }
              </p>
            </div>
            @if (solicitud.modo === 'salida' || solicitud.modo === 'entrada') {
              <div><label class="field-label" for="ps-motivo">Motivo (opcional)</label><input id="ps-motivo" name="motivo" type="text" class="field" maxlength="300" [(ngModel)]="motivo"></div>
            }
          }
          @if (error) { <p class="rounded-lg border border-rose-200 bg-rose-50 text-rose-800 text-xs p-2 font-semibold" role="alert">{{ error }}</p> }
          <div class="flex justify-end gap-2">
            <button type="button" class="btn btn-secondary" (click)="cerrar()">Cancelar</button>
            <button type="submit" class="btn btn-primary" [disabled]="guardando || (solicitud.modo !== 'anular' && !hora)">{{ guardando ? 'Guardando…' : solicitud.modo === 'anular' ? 'Anular permiso' : solicitud.modo === 'entrada' ? 'Dar permiso de entrada' : solicitud.modo === 'salida' ? 'Registrar permiso' : 'Registrar regreso' }}</button>
          </div>
        </form>
      }
    </app-modal>
  `,
})
export class RrhhPermisoSalidaModalComponent {
  private readonly api = inject(RrhhService);
  private readonly toast = inject(ToastService);

  private actual: SolicitudPermiso | null = null;
  @Input() set solicitud(valor: SolicitudPermiso | null) {
    this.actual = valor;
    if (valor) { this.hora = valor.modo === 'entrada' ? '' : horaAhora(); this.motivo = ''; this.error = ''; }
  }
  get solicitud(): SolicitudPermiso | null { return this.actual; }

  @Output() cerrado = new EventEmitter<void>();
  @Output() guardado = new EventEmitter<void>();

  hora = '';
  motivo = '';
  error = '';
  guardando = false;

  get titulo(): string {
    const m = this.actual?.modo;
    return !m ? '' : m === 'entrada' ? 'Permiso de entrada' : m === 'salida' ? 'Salió con permiso' : m === 'regreso' ? 'Fin de permiso' : 'Anular permiso';
  }

  cerrar(): void { if (!this.guardando) this.cerrado.emit(); }

  guardar(): void {
    const s = this.actual;
    if (!s || this.guardando) return;
    const peticion = s.modo === 'entrada' ? this.api.otorgarPermisoEntrada(s.userId, this.hora, this.motivo.trim() || undefined)
      : s.modo === 'salida' ? this.api.otorgarPermisoSalida(s.userId, this.hora, this.motivo.trim() || undefined)
      : s.modo === 'regreso' ? this.api.regresoPermisoSalida(s.permisoId!, this.hora)
      : this.api.anularPermisoSalida(s.permisoId!);
    this.guardando = true;
    this.error = '';
    peticion.subscribe({
      next: (r) => { this.guardando = false; this.toast.success('Listo', r.mensaje); this.guardado.emit(); },
      error: (e) => { this.guardando = false; this.error = mensajeDe(e, 'No se pudo guardar.'); },
    });
  }
}
