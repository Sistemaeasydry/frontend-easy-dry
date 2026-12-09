import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { LucideAngularModule } from 'lucide-angular';
import { ComunicadoApi, RrhhService } from '../../core/services/rrhh.service';
import { ComunicadoImagenComponent } from './comunicado-imagen.component';

const CADA_MS = 5 * 60 * 1000;

/**
 * Aviso emergente de los comunicados nuevos: al entrar (y cada 5 minutos mientras la página sigue abierta) salen, uno por uno, los que le
 * llegan a la persona y todavía no vio, con su título, imagen y mensaje. Al cerrarlo se marca como visto y no vuelve a salir.
 */
@Component({
  selector: 'app-comunicado-emergente',
  standalone: true,
  imports: [CommonModule, LucideAngularModule, ComunicadoImagenComponent],
  template: `
    @if (actual; as c) {
      <div class="fixed inset-0 z-[12000] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
        <div role="dialog" aria-modal="true" aria-labelledby="com-emergente-titulo" class="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90dvh] overflow-hidden flex flex-col">
          <div class="shrink-0 px-5 py-3 bg-gradient-to-r from-easydry-blue to-easydry-blue-dark text-white on-dark flex items-center gap-2">
            <i-lucide name="megaphone" class="w-5 h-5 text-easydry-green" aria-hidden="true"></i-lucide>
            <span class="text-sm font-bold flex-1">Comunicado{{ cola.length > 1 ? ' · 1 de ' + cola.length : '' }}</span>
          </div>
          <div class="p-5 space-y-3 overflow-y-auto">
            <h2 id="com-emergente-titulo" class="text-xl font-extrabold text-slate-900 font-outfit break-words">{{ c.titulo }}</h2>
            @if (c.imagenKey) { <app-comunicado-imagen [clave]="c.imagenKey" [alt]="c.titulo"></app-comunicado-imagen> }
            <p class="text-sm text-slate-700 whitespace-pre-line break-words">{{ c.mensaje }}</p>
            <p class="text-[11px] text-slate-500">{{ c.creadoPorNombre }} · {{ c.createdAt | date:'dd/MM/yyyy HH:mm' }}</p>
          </div>
          <div class="shrink-0 px-5 py-3 border-t border-slate-100 flex justify-end">
            <button type="button" class="btn btn-cta min-h-11" (click)="cerrar()" autofocus>{{ cola.length > 1 ? 'Entendido, siguiente' : 'Entendido' }}</button>
          </div>
        </div>
      </div>
    }
  `,
})
export class ComunicadoEmergenteComponent implements OnInit, OnDestroy {
  private readonly api = inject(RrhhService);
  cola: ComunicadoApi[] = [];
  private temporizador: ReturnType<typeof setInterval> | null = null;

  get actual(): ComunicadoApi | null { return this.cola[0] ?? null; }

  ngOnInit(): void {
    this.revisar();
    this.temporizador = setInterval(() => this.revisar(), CADA_MS);
  }

  ngOnDestroy(): void {
    if (this.temporizador) clearInterval(this.temporizador);
  }

  private revisar(): void {
    if (this.cola.length) return;
    this.api.pendientesComunicados().subscribe({ next: (r) => { if (!this.cola.length) this.cola = r; }, error: () => undefined });
  }

  cerrar(): void {
    const c = this.cola[0];
    if (!c) return;
    this.cola = this.cola.slice(1);
    this.api.vistoComunicados([c.id]).subscribe({ error: () => undefined });
  }
}
