import { ChangeDetectorRef, Component, Input, OnChanges, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { StorageUploadService } from '../../core/services/storage-upload.service';

/** La imagen de un comunicado: se guarda como archivo privado, así que se pide con una URL firmada. */
@Component({
  selector: 'app-comunicado-imagen',
  standalone: true,
  imports: [CommonModule],
  template: `
    @if (url) {
      <a [href]="url" target="_blank" rel="noopener" class="block"><img [src]="url" [alt]="alt" [class]="clase" loading="lazy"></a>
    } @else if (fallo) {
      <div class="rounded-xl bg-slate-100 text-slate-500 text-xs font-semibold p-6 text-center">No se pudo cargar la imagen.</div>
    } @else {
      <div class="rounded-xl bg-slate-100 animate-pulse h-40" aria-hidden="true"></div>
    }
  `,
})
export class ComunicadoImagenComponent implements OnChanges {
  private readonly almacenamiento = inject(StorageUploadService);
  private readonly cdr = inject(ChangeDetectorRef);

  @Input({ required: true }) clave = '';
  @Input() alt = 'Imagen del comunicado';
  @Input() clase = 'w-full max-h-96 object-contain rounded-xl bg-slate-50';
  url = '';
  fallo = false;

  async ngOnChanges(): Promise<void> {
    this.url = '';
    this.fallo = false;
    const url = await this.almacenamiento.resolveMediaUrl(this.clave);
    if (url) this.url = url; else this.fallo = true;
    this.cdr.markForCheck();
  }
}
