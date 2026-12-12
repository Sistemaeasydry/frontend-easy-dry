import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ServicioExtra } from '../../core/models';

/** Lo que pasó con un servicio relevado: quién lo empezó y quién lo sigue, el avance, los insumos de cada uno y los tiempos de cada pausa. */
@Component({
  selector: 'app-relevo-resumen',
  standalone: true,
  imports: [CommonModule],
  template: `
    @if (servicio.relevos?.length) {
      <div class="p-3 bg-indigo-50 rounded-xl border border-indigo-200 text-xs space-y-2">
        <p class="font-extrabold text-indigo-950">
          Relevo · avance {{ servicio.porcentajeAvance }}% · Empezó: {{ servicio.iniciadoPorNombre }} ·
          {{ servicio.estado === 'Completado' ? 'Terminó' : 'Continúa' }}: {{ servicio.operadorNombre }}
        </p>
        @for (r of servicio.relevos; track r.id) {
          <div class="bg-white rounded-lg border border-indigo-100 p-2.5 space-y-1.5">
            <p class="text-slate-700">
              <b>{{ r.anteriorNombre }}</b> avanzó hasta el {{ r.porcentaje }}% ({{ minutos(r.tiempoTrabajadoSeg) }} de trabajo) y lo continúa
              <b>{{ r.nuevoNombre }}</b>.
              <span class="text-slate-500">Relevado el {{ r.fecha | date:'dd/MM/yyyy HH:mm' }} por {{ r.coordinadorNombre }}.</span>
            </p>
            @if (r.observacion) { <p class="text-slate-600">Motivo: {{ r.observacion }}</p> }
            @if (r.insumos.length) {
              <table class="w-full text-[11px]">
                <thead class="text-slate-500 text-left">
                  <tr><th class="font-bold py-0.5">Insumo</th><th class="font-bold text-right">Usó el anterior</th><th class="font-bold text-right">Falta usar</th></tr>
                </thead>
                <tbody>
                  @for (i of r.insumos; track i.insumoId) {
                    <tr class="border-t border-slate-100">
                      <td class="py-0.5 text-slate-700">{{ i.nombre }}</td>
                      <td class="text-right font-mono text-slate-600">{{ i.anterior }} {{ i.unidad }}</td>
                      <td class="text-right font-mono font-extrabold text-indigo-900">{{ i.nuevo }} {{ i.unidad }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            }
          </div>
        }
        <ul class="space-y-0.5 text-slate-600 font-mono">
          @for (p of servicio.historialPausas; track $index) {
            <li>Pausa {{ $index + 1 }}: {{ p.fechaInicio | date:'dd/MM HH:mm' }} · Reanudado: {{ p.fechaFin ? (p.fechaFin | date:'dd/MM HH:mm') : 'aún en pausa' }}</li>
          }
        </ul>
      </div>
    }
  `,
})
export class RelevoResumenComponent {
  @Input({ required: true }) servicio!: ServicioExtra;

  minutos(seg: number): string {
    const m = Math.floor((seg || 0) / 60);
    return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}min` : `${m} min`;
  }
}
