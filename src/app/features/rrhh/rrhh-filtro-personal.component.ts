import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';

export interface FiltroPersonal {
  departamento: '' | 'OPERADOR' | 'ADMINISTRACION';
  nivel: '' | 'JUNIOR' | 'SENIOR';
  /** Nombre de la región (Sierra, Costa…); vacío = todas. */
  region?: string;
  /** Nombre de la agencia; vacío = todas. */
  agencia?: string;
}

export const sinFiltroPersonal = (): FiltroPersonal => ({ departamento: '', nivel: '', region: '', agencia: '' });

/** ¿La persona cumple los filtros de departamento (categoría de su rol) y nivel? */
export function pasaFiltroPersonal(persona: { departamento?: string | null; nivel?: string | null; region?: string | null; agencia?: string | null }, filtro: FiltroPersonal): boolean {
  return (!filtro.departamento || persona.departamento === filtro.departamento) && (!filtro.nivel || persona.nivel === filtro.nivel) && (!filtro.region || persona.region === filtro.region) && (!filtro.agencia || persona.agencia === filtro.agencia);
}

let siguienteId = 0;

/** Filtros «Departamento» y «Nivel» de Timbradas, Horarios y Tareas. */
@Component({
  selector: 'app-rrhh-filtro-personal',
  standalone: true,
  imports: [FormsModule],
  host: { class: 'contents' },
  template: `
    <div>
      <label class="field-label" [attr.for]="uid + '-dep'">Departamento</label>
      <select [id]="uid + '-dep'" class="field" [ngModel]="filtro.departamento" (ngModelChange)="cambiar({ departamento: $event })">
        <option value="">Todos</option>
        <option value="OPERADOR">Operativo</option>
        <option value="ADMINISTRACION">Administrativo</option>
      </select>
    </div>
    <div>
      <label class="field-label" [attr.for]="uid + '-niv'">Nivel</label>
      <select [id]="uid + '-niv'" class="field" [ngModel]="filtro.nivel" (ngModelChange)="cambiar({ nivel: $event })">
        <option value="">Todos</option>
        <option value="JUNIOR">Junior</option>
        <option value="SENIOR">Senior</option>
      </select>
    </div>
    @if (regiones.length) {
      <div>
        <label class="field-label" [attr.for]="uid + '-reg'">Región</label>
        <select [id]="uid + '-reg'" class="field" [ngModel]="filtro.region ?? ''" (ngModelChange)="cambiar({ region: $event })">
          <option value="">Todas</option>
          @for (r of regiones; track r) { <option [value]="r">{{ r }}</option> }
        </select>
      </div>
    }
    @if (agencias.length) {
      <div>
        <label class="field-label" [attr.for]="uid + '-age'">Agencia</label>
        <select [id]="uid + '-age'" class="field" [ngModel]="filtro.agencia ?? ''" (ngModelChange)="cambiar({ agencia: $event })">
          <option value="">Todas</option>
          @for (a of agencias; track a) { <option [value]="a">{{ a }}</option> }
        </select>
      </div>
    }
  `,
})
export class RrhhFiltroPersonalComponent {
  readonly uid = `filtro-personal-${siguienteId++}`;
  @Input({ required: true }) filtro!: FiltroPersonal;
  /** Regiones a ofrecer; sin ellas el filtro de región no se muestra. */
  @Input() regiones: readonly string[] = [];
  /** Agencias a ofrecer; sin ellas el filtro de agencia no se muestra. */
  @Input() agencias: readonly string[] = [];
  @Output() filtroChange = new EventEmitter<FiltroPersonal>();

  cambiar(cambio: Partial<FiltroPersonal>): void {
    // Al cambiar de región la agencia elegida puede ya no pertenecer a ella: se limpia.
    this.filtroChange.emit({ ...this.filtro, ...(cambio.region !== undefined ? { agencia: '' } : {}), ...cambio });
  }
}
