import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';
import { AuthService } from '../../core/services/auth.service';
import { ComunicadoApi, PersonaAsignable, RrhhService } from '../../core/services/rrhh.service';
import { ToastService } from '../../shared/services/toast.service';
import { AdjuntoElegido, RrhhAdjuntosComponent } from './rrhh-adjuntos.component';
import { ComunicadoImagenComponent } from './comunicado-imagen.component';
import { ConfirmarService } from '../../shared/services/confirmar.service';

const TAM_PAGINA = 20;

const mensajeDe = (e: unknown, defecto: string): string => {
  const m = (e as { error?: { message?: string | string[] } } | null)?.error?.message;
  return Array.isArray(m) ? m.join(', ') : m ? String(m) : defecto;
};

const sinTildes = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * RRHH · Comunicaciones. Las ve todo el personal, sin importar su rol. Las publican Talento Humano, Admin y Super Admin, que eligen si
 * va para todo el personal o para personas concretas; a los destinatarios además les llega la notificación.
 */
@Component({
  selector: 'app-rrhh-comunicaciones',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule, RrhhAdjuntosComponent, ComunicadoImagenComponent],
  template: `
    <div class="space-y-5 animate-fade-in max-w-4xl mx-auto">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-100 shadow-easydry">
        <div>
          <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-violet-100 text-violet-800 text-xs font-bold mb-2">
            <i-lucide name="megaphone" class="w-3.5 h-3.5" aria-hidden="true"></i-lucide><span>RRHH</span>
          </div>
          <h1 class="text-2xl font-extrabold text-slate-900 font-outfit">Comunicados</h1>
          <p class="text-slate-500 text-xs mt-1 max-w-2xl">Avisos de Talento Humano y la administración. Todo el personal puede leerlos; los que van dirigidos a ti te llegan además como notificación.</p>
        </div>
        @if (puedePublicar && !redactando) {
          <button type="button" class="btn btn-cta w-full sm:w-auto" (click)="abrirFormulario()">
            <i-lucide name="plus" class="w-4 h-4" aria-hidden="true"></i-lucide> Nuevo comunicado
          </button>
        }
      </div>

      @if (puedePublicar && redactando) {
        <form class="bg-white rounded-2xl border border-slate-100 shadow-easydry p-5 sm:p-6 space-y-4" (ngSubmit)="publicar()" aria-label="Nuevo comunicado">
          <h2 class="text-lg font-extrabold font-outfit text-slate-900">Nuevo comunicado</h2>
          <div>
            <label class="field-label" for="com-titulo">Título *</label>
            <input id="com-titulo" name="titulo" class="field" [(ngModel)]="titulo" maxlength="160" placeholder="Ej. Cambio de horario del viernes" [disabled]="enviando">
          </div>
          <div>
            <label class="field-label" for="com-mensaje">Mensaje *</label>
            <textarea id="com-mensaje" name="mensaje" class="field" rows="6" [(ngModel)]="mensaje" maxlength="5000" placeholder="Escribe el comunicado…" [disabled]="enviando"></textarea>
            <p class="text-[11px] text-slate-500 mt-1 text-right">{{ mensaje.length }}/5000</p>
          </div>
          <div>
            <p class="field-label">Imagen (opcional)</p>
            <app-rrhh-adjuntos [(elegidos)]="imagen" (ocupadoChange)="imagenOcupada = $event" soloFotosTipo="FOTO_TAREA" [maximo]="1" etiqueta="Adjuntar imagen"></app-rrhh-adjuntos>
            <p class="text-[11px] text-slate-500 mt-1">Sale junto al título y el mensaje en el aviso emergente que le aparece a cada persona.</p>
          </div>

          <fieldset class="space-y-2" [disabled]="enviando">
            <legend class="field-label">¿A quién va dirigido?</legend>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2" role="radiogroup">
              <button type="button" role="radio" [attr.aria-checked]="paraTodos" (click)="paraTodos = true"
                class="min-h-12 rounded-xl border-2 px-4 text-sm font-extrabold text-left transition-colors"
                [ngClass]="paraTodos ? 'bg-violet-50 border-violet-500 text-violet-900' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'">
                <i-lucide name="users" class="w-4 h-4 inline mr-1.5" aria-hidden="true"></i-lucide> Todo el personal
              </button>
              <button type="button" role="radio" [attr.aria-checked]="!paraTodos" (click)="elegirDestinatarios()"
                class="min-h-12 rounded-xl border-2 px-4 text-sm font-extrabold text-left transition-colors"
                [ngClass]="!paraTodos ? 'bg-violet-50 border-violet-500 text-violet-900' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'">
                <i-lucide name="user-check" class="w-4 h-4 inline mr-1.5" aria-hidden="true"></i-lucide> Elegir destinatarios
              </button>
            </div>
            <p class="text-xs text-slate-500">Aunque lo dirijas a algunos, el comunicado queda visible para todo el personal en esta pantalla. El aviso emergente y la notificación le llegan solo a quienes elijas.</p>
          </fieldset>

          @if (!paraTodos) {
            <p class="text-xs font-semibold text-slate-600">Le llega a quien cumpla cualquiera de lo que elijas: su región, su agencia, su rol o ser una de las personas marcadas.</p>
            @if (opciones) {
              <div class="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
                <p class="field-label">Por región</p>
                <div class="flex flex-wrap gap-2">
                  @for (r of opciones.regiones; track r.id) {
                    <button type="button" class="px-3 min-h-9 rounded-full border text-xs font-bold" [ngClass]="regionIds.includes(r.id) ? 'bg-violet-100 border-violet-500 text-violet-900' : 'bg-white border-slate-200 text-slate-600'" (click)="alternarLista(regionIds, r.id)" [attr.aria-pressed]="regionIds.includes(r.id)">{{ r.nombre }}</button>
                  }
                </div>
                <p class="field-label">Por rol</p>
                <div class="flex flex-wrap gap-2">
                  @for (r of opciones.roles; track r) {
                    <button type="button" class="px-3 min-h-9 rounded-full border text-xs font-bold" [ngClass]="roles.includes(r) ? 'bg-violet-100 border-violet-500 text-violet-900' : 'bg-white border-slate-200 text-slate-600'" (click)="alternarLista(roles, r)" [attr.aria-pressed]="roles.includes(r)">{{ etiquetaRol(r) }}</button>
                  }
                </div>
                <p class="field-label">Por agencia</p>
                <input class="field" type="search" [(ngModel)]="busquedaAgencia" name="busquedaAgencia" placeholder="Buscar agencia…" aria-label="Buscar agencia" [disabled]="enviando">
                <ul class="max-h-40 overflow-y-auto divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
                  @for (a of agenciasVisibles; track a.id) {
                    <li>
                      <label class="flex items-center gap-3 px-3 min-h-10 cursor-pointer hover:bg-slate-50">
                        <input type="checkbox" class="w-4 h-4 accent-violet-600" [checked]="agenciaIds.includes(a.id)" (change)="alternarLista(agenciaIds, a.id)" [disabled]="enviando">
                        <span class="text-sm font-semibold text-slate-800">{{ a.nombre }}</span>
                      </label>
                    </li>
                  } @empty {
                    <li class="px-3 py-3 text-sm text-slate-500">Ninguna agencia coincide.</li>
                  }
                </ul>
                <p class="text-xs font-bold text-slate-600" role="status">{{ regionIds.length }} región(es), {{ roles.length }} rol(es) y {{ agenciaIds.length }} agencia(s) elegidas</p>
              </div>
            }
            <div class="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
              <p class="field-label">Personas sueltas</p>
              <div class="flex flex-wrap items-center gap-2">
                <input class="field flex-1 min-w-[12rem]" type="search" [(ngModel)]="busqueda" name="busqueda" placeholder="Buscar por nombre, rol o agencia…" aria-label="Buscar personal" [disabled]="enviando">
                <button type="button" class="btn btn-secondary btn-sm" (click)="marcarVisibles()" [disabled]="enviando || !visibles.length">Marcar los {{ visibles.length }} visibles</button>
                <button type="button" class="btn btn-ghost btn-sm" (click)="elegidos = []" [disabled]="enviando || !elegidos.length">Quitar todos</button>
              </div>
              <p class="text-xs font-bold text-slate-600" role="status">{{ elegidos.length }} persona{{ elegidos.length === 1 ? '' : 's' }} elegida{{ elegidos.length === 1 ? '' : 's' }}</p>
              @if (cargandoPersonal) {
                <p class="text-sm text-slate-500" role="status">Cargando personal…</p>
              } @else if (errorPersonal) {
                <p class="text-sm text-rose-700" role="alert">{{ errorPersonal }}</p>
              } @else {
                <ul class="max-h-64 overflow-y-auto divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
                  @for (p of visibles; track p.id) {
                    <li>
                      <label class="flex items-center gap-3 px-3 min-h-11 cursor-pointer hover:bg-slate-50">
                        <input type="checkbox" class="w-4 h-4 accent-violet-600" [checked]="estaElegido(p.id)" (change)="alternar(p.id)" [disabled]="enviando">
                        <span class="text-sm font-semibold text-slate-800 flex-1 min-w-0 truncate">{{ p.nombre }}</span>
                        <span class="text-[11px] text-slate-500 shrink-0">{{ etiquetaRol(p.rol) }}@if (p.agencia) { · {{ p.agencia }} }</span>
                      </label>
                    </li>
                  } @empty {
                    <li class="px-3 py-4 text-sm text-slate-500">Nadie coincide con la búsqueda.</li>
                  }
                </ul>
              }
            </div>
          }

          @if (errorFormulario) { <div class="estado-error" role="alert">{{ errorFormulario }}</div> }
          <div class="flex flex-wrap justify-end gap-2">
            <button type="button" class="btn btn-secondary min-h-11" (click)="cerrarFormulario()" [disabled]="enviando">Cancelar</button>
            <button type="submit" class="btn btn-cta min-h-11" [disabled]="enviando || imagenOcupada">
              <i-lucide [name]="enviando || imagenOcupada ? 'loader' : 'send'" class="w-4 h-4" [class.animate-spin]="enviando || imagenOcupada" aria-hidden="true"></i-lucide>
              {{ imagenOcupada ? 'Subiendo imagen…' : enviando ? 'Publicando…' : 'Publicar' }}
            </button>
          </div>
        </form>
      }

      @if (cargando) {
        <div class="bg-white rounded-2xl border border-slate-100 p-10 text-center text-sm text-slate-500" role="status">Cargando comunicados…</div>
      } @else if (errorCarga) {
        <div class="estado-error" role="alert">{{ errorCarga }}</div>
      } @else if (!items.length) {
        <div class="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500">Todavía no hay comunicados.</div>
      } @else {
        <ul class="space-y-3">
          @for (c of items; track c.id) {
            <li>
              <article class="bg-white rounded-2xl border shadow-easydry p-5 space-y-3" [ngClass]="c.paraMi && !c.paraTodos ? 'border-violet-300' : 'border-slate-100'">
                <div class="flex flex-wrap items-start justify-between gap-2">
                  <div class="min-w-0">
                    <h2 class="text-base font-extrabold text-slate-900 font-outfit break-words">{{ c.titulo }}</h2>
                    <p class="text-xs text-slate-500 mt-0.5">{{ c.creadoPorNombre }} · {{ etiquetaRol(c.creadoPorRol) }} · {{ c.createdAt | date:'dd/MM/yyyy HH:mm' }}</p>
                  </div>
                  <div class="flex items-center gap-2 shrink-0">
                    @if (c.paraTodos) {
                      <span class="badge badge-neutral">Todo el personal</span>
                    } @else {
                      <span class="badge badge-info">{{ c.cantidadDestinatarios }} persona{{ c.cantidadDestinatarios === 1 ? '' : 's' }}</span>
                      @if (c.paraMi) { <span class="badge badge-ok">Para ti</span> }
                    }
                    @if (puedePublicar) {
                      <button type="button" class="btn-icon hover:!text-rose-600" (click)="eliminar(c)" [disabled]="eliminando === c.id" aria-label="Eliminar comunicado">
                        <i-lucide name="trash-2" class="w-4 h-4" aria-hidden="true"></i-lucide>
                      </button>
                    }
                  </div>
                </div>
                @if (c.imagenKey) { <app-comunicado-imagen [clave]="c.imagenKey" [alt]="c.titulo"></app-comunicado-imagen> }
                <p class="text-sm text-slate-700 whitespace-pre-line break-words">{{ c.mensaje }}</p>
                @if (!c.paraTodos && (c.segmentos.regiones.length || c.segmentos.agencias.length || c.segmentos.roles.length)) {
                  <p class="text-xs text-slate-600">
                    <strong>Dirigido a:</strong>
                    @if (c.segmentos.regiones.length) { regiones {{ c.segmentos.regiones.join(', ') }}. }
                    @if (c.segmentos.agencias.length) { Agencias {{ c.segmentos.agencias.join(', ') }}. }
                    @if (c.segmentos.roles.length) { Roles {{ rolesTexto(c.segmentos.roles) }}. }
                  </p>
                }
                @if (!c.paraTodos && c.destinatarios.length) {
                  <details class="text-xs text-slate-600">
                    <summary class="cursor-pointer font-bold">Dirigido a</summary>
                    <p class="mt-1">{{ c.destinatarios.join(', ') }}</p>
                  </details>
                }
              </article>
            </li>
          }
        </ul>
        @if (items.length < total) {
          <div class="text-center">
            <button type="button" class="btn btn-secondary" (click)="cargarMas()" [disabled]="cargandoMas">{{ cargandoMas ? 'Cargando…' : 'Ver más antiguas' }}</button>
          </div>
        }
      }
    </div>
  `,
})
export class RrhhComunicacionesComponent implements OnInit {
  private readonly api = inject(RrhhService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly confirmar = inject(ConfirmarService);

  items: ComunicadoApi[] = [];
  total = 0;
  cargando = true;
  cargandoMas = false;
  errorCarga = '';
  eliminando = '';

  redactando = false;
  enviando = false;
  titulo = '';
  mensaje = '';
  paraTodos = true;
  elegidos: string[] = [];
  imagen: AdjuntoElegido[] = [];
  imagenOcupada = false;
  opciones: { agencias: Array<{ id: string; nombre: string }>; regiones: Array<{ id: string; nombre: string }>; roles: string[] } | null = null;
  agenciaIds: string[] = [];
  regionIds: string[] = [];
  roles: string[] = [];
  busquedaAgencia = '';
  busqueda = '';
  personal: PersonaAsignable[] = [];
  cargandoPersonal = false;
  errorPersonal = '';
  errorFormulario = '';

  get puedePublicar(): boolean { return this.auth.puede('rrhh-comunicaciones.publicar') || this.auth.puede('comunicaciones.publicar'); }

  get visibles(): PersonaAsignable[] {
    const q = sinTildes(this.busqueda.trim());
    return q ? this.personal.filter((p) => sinTildes(`${p.nombre} ${p.rol} ${p.agencia ?? ''}`).includes(q)) : this.personal;
  }

  get agenciasVisibles(): Array<{ id: string; nombre: string }> {
    const q = sinTildes(this.busquedaAgencia.trim());
    const todas = this.opciones?.agencias ?? [];
    return q ? todas.filter((a) => sinTildes(a.nombre).includes(q)) : todas;
  }

  rolesTexto = (roles: string[]) => roles.map((r) => this.etiquetaRol(r)).join(', ');

  /** Agrega o quita un valor de una de las listas elegidas (región, rol o agencia). */
  alternarLista(lista: string[], valor: string): void {
    const i = lista.indexOf(valor);
    if (i >= 0) lista.splice(i, 1); else lista.push(valor);
  }

  etiquetaRol = (rol: string) => (rol || '').replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

  ngOnInit(): void {
    this.cargar();
  }

  private cargar(): void {
    this.cargando = true;
    this.errorCarga = '';
    this.api.comunicados(1, TAM_PAGINA).subscribe({
      next: (r) => { this.items = r.items; this.total = r.total; this.cargando = false; },
      error: (e) => { this.errorCarga = mensajeDe(e, 'No se pudieron cargar los comunicados.'); this.cargando = false; },
    });
  }

  cargarMas(): void {
    if (this.cargandoMas) return;
    this.cargandoMas = true;
    this.api.comunicados(Math.floor(this.items.length / TAM_PAGINA) + 1, TAM_PAGINA).subscribe({
      next: (r) => {
        const ya = new Set(this.items.map((c) => c.id));
        this.items = [...this.items, ...r.items.filter((c) => !ya.has(c.id))];
        this.total = r.total;
        this.cargandoMas = false;
      },
      error: (e) => { this.toast.error('No se pudieron cargar más', mensajeDe(e, 'Inténtalo de nuevo.')); this.cargandoMas = false; },
    });
  }

  abrirFormulario(): void {
    this.titulo = '';
    this.mensaje = '';
    this.paraTodos = true;
    this.elegidos = [];
    this.imagen = [];
    this.agenciaIds = [];
    this.regionIds = [];
    this.roles = [];
    this.busqueda = '';
    this.busquedaAgencia = '';
    this.errorFormulario = '';
    this.redactando = true;
  }

  cerrarFormulario(): void {
    if (!this.enviando) this.redactando = false;
  }

  elegirDestinatarios(): void {
    this.paraTodos = false;
    if (!this.opciones) {
      this.api.opcionesComunicados().subscribe({ next: (o) => (this.opciones = o), error: (e) => (this.errorPersonal = mensajeDe(e, 'No se pudieron cargar las agencias, regiones y roles.')) });
    }
    if (this.personal.length || this.cargandoPersonal) return;
    this.cargandoPersonal = true;
    this.errorPersonal = '';
    this.api.personalComunicados().subscribe({
      next: (p) => { this.personal = p; this.cargandoPersonal = false; },
      error: (e) => { this.errorPersonal = mensajeDe(e, 'No se pudo cargar el personal.'); this.cargandoPersonal = false; },
    });
  }

  estaElegido(id: string): boolean { return this.elegidos.includes(id); }

  alternar(id: string): void {
    this.elegidos = this.estaElegido(id) ? this.elegidos.filter((x) => x !== id) : [...this.elegidos, id];
  }

  marcarVisibles(): void {
    this.elegidos = [...new Set([...this.elegidos, ...this.visibles.map((p) => p.id)])];
  }

  /** Un solo envío a la vez: el botón se bloquea mientras se publica, así un doble toque no repite el aviso. */
  async publicar(): Promise<void> {
    if (this.enviando) return;
    this.errorFormulario = '';
    const titulo = this.titulo.trim();
    const mensaje = this.mensaje.trim();
    if (!titulo) { this.errorFormulario = 'Escribe el título.'; return; }
    if (!mensaje) { this.errorFormulario = 'Escribe el mensaje.'; return; }
    if (this.imagenOcupada) { this.errorFormulario = 'Espera a que termine de subir la imagen.'; return; }
    const sinDestino = !this.elegidos.length && !this.agenciaIds.length && !this.regionIds.length && !this.roles.length;
    if (!this.paraTodos && sinDestino) { this.errorFormulario = 'Elige a quién va dirigido: personas, agencias, regiones o roles, o marca «Todo el personal».'; return; }
    const partes = [
      this.regionIds.length ? `${this.regionIds.length} región(es)` : '',
      this.agenciaIds.length ? `${this.agenciaIds.length} agencia(s)` : '',
      this.roles.length ? `${this.roles.length} rol(es)` : '',
      this.elegidos.length ? `${this.elegidos.length} persona(s)` : '',
    ].filter(Boolean);
    const destino = this.paraTodos ? 'a todo el personal' : `a ${partes.join(', ')}`;
    if (!(await this.confirmar.pedir({ titulo: 'Publicar comunicado', mensaje: `Se enviará ${destino}. Les saldrá un aviso con el título${this.imagen.length ? ', la imagen' : ''} y el mensaje, y les llegará una notificación. ¿Quieres publicarlo?`, textoConfirmar: 'Publicar', icono: 'send' }))) return;
    this.enviando = true;
    const imagenUrl = this.imagen.find((a) => a.remoto)?.remoto;
    this.api.crearComunicado({
      titulo,
      mensaje,
      paraTodos: this.paraTodos,
      ...(imagenUrl ? { imagenUrl } : {}),
      ...(this.paraTodos ? {} : {
        ...(this.elegidos.length ? { userIds: this.elegidos } : {}),
        ...(this.agenciaIds.length ? { agenciaIds: this.agenciaIds } : {}),
        ...(this.regionIds.length ? { regionIds: this.regionIds } : {}),
        ...(this.roles.length ? { roles: this.roles } : {}),
      }),
    }).subscribe({
      next: (r) => {
        this.enviando = false;
        this.redactando = false;
        this.toast.success('Comunicado publicado', `Se notificó a ${r.notificados} persona${r.notificados === 1 ? '' : 's'}.`);
        this.cargar();
      },
      error: (e) => { this.enviando = false; this.errorFormulario = mensajeDe(e, 'No se pudo publicar el comunicado.'); },
    });
  }

  async eliminar(c: ComunicadoApi): Promise<void> {
    if (this.eliminando) return;
    if (!(await this.confirmar.pedir({ titulo: 'Eliminar comunicado', mensaje: `Se borrará «${c.titulo}» para todos. ¿Quieres eliminarlo?`, textoConfirmar: 'Eliminar', tipo: 'peligro', icono: 'trash-2' }))) return;
    this.eliminando = c.id;
    this.api.eliminarComunicado(c.id).subscribe({
      next: () => { this.items = this.items.filter((x) => x.id !== c.id); this.total = Math.max(0, this.total - 1); this.eliminando = ''; this.toast.success('Comunicado eliminado', ''); },
      error: (e) => { this.eliminando = ''; this.toast.error('No se pudo eliminar', mensajeDe(e, 'Inténtalo de nuevo.')); },
    });
  }
}
