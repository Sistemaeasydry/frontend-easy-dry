import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { ETIQUETA_ESTADO_DIA, ETIQUETA_PUNTUALIDAD, ETIQUETA_PUNTUALIDAD_SALIDA, FilaDia, ResumenPersona, textoHorasMinutos } from './rrhh.modelos';

/**
 * Exportable de cumplimiento de horario: una fila por persona y día con el horario, las marcas reales, los minutos de atraso o adelanto,
 * las horas programadas, las horas trabajadas y las horas extras. Sin columnas fijas ni colores de relleno que estorben al imprimir.
 */

const ENCABEZADOS = ['Fecha', 'Persona', 'Horario', 'Entrada', 'Salida', 'Min. entrada', 'Min. salida', 'Horas programadas', 'Horas trabajadas', 'Horas extras', 'Estado entrada', 'Estado salida', 'Lugar entrada', 'Lugar salida', 'Estado del día', 'Observaciones'] as const;

const fecha = (dia: string): string => `${dia.slice(8, 10)}/${dia.slice(5, 7)}/${dia.slice(0, 4)}`;
const minutos = (m: number | null): string => (m === null ? '' : `${m > 0 ? '+' : ''}${m}`);

/** Las filas del exportable como texto, en el orden de los encabezados. */
export function filasParaExportar(filas: readonly FilaDia[]): string[][] {
  return filas.map((f) => [
    fecha(f.dia),
    f.persona,
    f.horario ? `${f.horario.entrada}–${f.horario.salida}` : '',
    f.entradaReal ?? '',
    f.salidaReal ?? '',
    minutos(f.minutosEntrada),
    minutos(f.minutosSalida),
    f.horasProgramadas === null ? '' : String(f.horasProgramadas),
    f.horasReales === null ? '' : String(f.horasReales),
    f.minutosDespuesSalida === null ? '' : textoHorasMinutos(f.minutosDespuesSalida),
    f.puntualidadEntrada ? ETIQUETA_PUNTUALIDAD[f.puntualidadEntrada].nombre : '',
    f.puntualidadSalida ? ETIQUETA_PUNTUALIDAD_SALIDA[f.puntualidadSalida].nombre : '',
    f.entrada?.sitio?.nombre ?? '',
    f.salida?.sitio?.nombre ?? '',
    ETIQUETA_ESTADO_DIA[f.estado].nombre,
    f.observaciones.map((o) => ETIQUETA_ESTADO_DIA[o].nombre).join(', '),
  ]);
}

const ENCABEZADOS_RESUMEN = ['Persona', 'Veces atrasado', 'Min. de atraso', 'A tiempo', 'Muy antes', 'Salió muy antes', 'Incompletos', 'Sin marca'] as const;

/** El resumen por persona como filas de números, de más a menos atrasos. */
export function filasResumen(resumen: readonly ResumenPersona[]): Array<Array<string | number>> {
  return resumen.map((p) => [p.persona, p.atrasos, p.minutos, p.aTiempo, p.muyAntes, p.salidasMuyAntes, p.incompletos, p.sinMarca]);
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

const nombreArchivo = (desde: string, hasta: string, ext: string) => `cumplimiento-horario_${desde}_${hasta}.${ext}`;

export async function exportarCumplimientoExcel(filas: readonly FilaDia[], desde: string, hasta: string, resumen: readonly ResumenPersona[] = []): Promise<void> {
  const ExcelJS = (await import('exceljs')).default;
  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet('Cumplimiento de horario');
  hoja.views = [{ showGridLines: false }];
  hoja.addRow([`Cumplimiento de horario del ${fecha(desde)} al ${fecha(hasta)}`]).font = { bold: true, size: 14 };
  hoja.addRow([]);
  const encabezado = hoja.addRow([...ENCABEZADOS]);
  encabezado.font = { bold: true };
  encabezado.alignment = { vertical: 'middle', wrapText: true };
  encabezado.eachCell((c) => { c.border = { bottom: { style: 'thin' } }; });
  for (const fila of filasParaExportar(filas)) {
    const r = hoja.addRow(fila);
    // Las cifras van como número para poder sumarlas y filtrarlas en Excel.
    for (const col of [8, 9]) { const v = fila[col - 1]; if (v !== '') r.getCell(col).value = Number(v); }
  }
  hoja.columns = [12, 28, 14, 9, 9, 12, 12, 15, 14, 13, 14, 14, 24, 24, 20, 40].map((width) => ({ width }));
  hoja.autoFilter = { from: { row: 3, column: 1 }, to: { row: 3, column: ENCABEZADOS.length } };
  hoja.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '3:3' };
  if (resumen.length) {
    // Cuántas veces se atrasó cada persona en el periodo (las mismas filas que la hoja anterior).
    const h2 = libro.addWorksheet('Resumen por persona');
    h2.views = [{ showGridLines: false }];
    h2.addRow([`Atrasos por persona del ${fecha(desde)} al ${fecha(hasta)}`]).font = { bold: true, size: 14 };
    h2.addRow([]);
    const enc = h2.addRow([...ENCABEZADOS_RESUMEN]);
    enc.font = { bold: true };
    enc.alignment = { vertical: 'middle', wrapText: true };
    enc.eachCell((c) => { c.border = { bottom: { style: 'thin' } }; });
    for (const fila of filasResumen(resumen)) h2.addRow(fila);
    h2.columns = [32, 14, 14, 10, 10, 15, 12, 10].map((width) => ({ width }));
    h2.autoFilter = { from: { row: 3, column: 1 }, to: { row: 3, column: ENCABEZADOS_RESUMEN.length } };
  }
  const buffer = await libro.xlsx.writeBuffer();
  descargar(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), nombreArchivo(desde, hasta, 'xlsx'));
}

export function exportarCumplimientoPdf(filas: readonly FilaDia[], desde: string, hasta: string): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  doc.setFontSize(14);
  doc.text(`Cumplimiento de horario del ${fecha(desde)} al ${fecha(hasta)}`, 40, 40);
  autoTable(doc, {
    startY: 58,
    head: [[...ENCABEZADOS]],
    body: filasParaExportar(filas),
    styles: { fontSize: 8, cellPadding: 3 },
    headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
    columnStyles: { 5: { halign: 'right' }, 6: { halign: 'right' }, 7: { halign: 'right' }, 8: { halign: 'right' }, 9: { halign: 'right' } },
    margin: { left: 40, right: 40 },
  });
  doc.save(nombreArchivo(desde, hasta, 'pdf'));
}
