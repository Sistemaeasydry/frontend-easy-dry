import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { SolicitudApi } from '../../core/services/rrhh.service';
import { ETIQUETA_ESTADO, ETIQUETA_TIPO, nombreTipoPermiso, nombreTratamiento, resumenSolicitud } from './rrhh-solicitudes.modelos';

const ENCABEZADOS = ['N.º', 'Enviada', 'Persona', 'Rol', 'Tipo', 'Detalle', 'Motivo', 'Estado', 'Resuelta por', 'Resuelta', 'Comentario', 'Tratamiento', 'Monto pedido', 'Monto aprobado', 'Pagada por', 'Fecha de pago'];

const fecha = (iso: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');
const fechaHora = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

/** Las filas del exportable, en el orden de los encabezados (el dinero va como número). */
export function filasSolicitudes(filas: readonly SolicitudApi[]): Array<Array<string | number>> {
  return filas.map((s) => [
    s.numero,
    fechaHora(s.creadaEn),
    s.solicitante.nombre,
    s.solicitante.rol,
    ETIQUETA_TIPO[s.tipo],
    s.tipo === 'PERMISO' ? `${nombreTipoPermiso(s.permisoTipo)} · ${fechaHora(s.desde)} a ${fechaHora(s.hasta)}` : resumenSolicitud(s),
    s.motivo,
    ETIQUETA_ESTADO[s.estado].nombre,
    s.resueltaPor ?? '',
    fechaHora(s.resueltaEn),
    s.comentario ?? '',
    nombreTratamiento(s.tratamiento),
    s.monto ?? '',
    s.montoAprobado ?? '',
    s.pagadaPor ?? '',
    fecha(s.fechaPago),
  ]);
}

function descargar(blob: Blob, nombre: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const nombreArchivo = (ext: string) => `solicitudes_${new Date().toISOString().slice(0, 10)}.${ext}`;

export async function exportarSolicitudesExcel(filas: readonly SolicitudApi[]): Promise<void> {
  const ExcelJS = (await import('exceljs')).default;
  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet('Solicitudes');
  hoja.views = [{ showGridLines: false }];
  hoja.addRow(['Solicitudes del personal']).font = { bold: true, size: 14 };
  hoja.addRow([]);
  const encabezado = hoja.addRow([...ENCABEZADOS]);
  encabezado.font = { bold: true };
  encabezado.eachCell((c) => { c.border = { bottom: { style: 'thin' } }; });
  for (const fila of filasSolicitudes(filas)) {
    const r = hoja.addRow(fila);
    // El dinero va como número, con formato de dólares, para poder sumarlo en Excel.
    for (const col of [13, 14]) { const c = r.getCell(col); if (typeof c.value === 'number') c.numFmt = '"$"#,##0.00'; }
  }
  hoja.columns = [11, 17, 28, 18, 18, 36, 36, 12, 24, 17, 30, 26, 13, 14, 24, 13].map((width) => ({ width }));
  hoja.autoFilter = { from: { row: 3, column: 1 }, to: { row: 3, column: ENCABEZADOS.length } };
  hoja.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '3:3' };
  const buffer = await libro.xlsx.writeBuffer();
  descargar(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), nombreArchivo('xlsx'));
}

export function exportarSolicitudesPdf(filas: readonly SolicitudApi[]): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  doc.setFontSize(14);
  doc.text('Solicitudes del personal', 40, 40);
  // En papel solo lo esencial: el resto está en el Excel.
  const columnas = [0, 1, 2, 4, 5, 7, 8, 13];
  autoTable(doc, {
    startY: 58,
    head: [columnas.map((i) => ENCABEZADOS[i])],
    body: filasSolicitudes(filas).map((f) => columnas.map((i) => (typeof f[i] === 'number' ? `$${(f[i] as number).toFixed(2)}` : String(f[i])))),
    styles: { fontSize: 8, cellPadding: 3 },
    theme: 'striped',
  });
  doc.save(nombreArchivo('pdf'));
}
