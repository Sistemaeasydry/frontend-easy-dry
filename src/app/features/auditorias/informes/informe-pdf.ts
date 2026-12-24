import { StorageUploadService } from '../../../core/services/storage-upload.service';
import {
  CALIFICACIONES,
  CATEGORIAS_NOVEDAD,
  ESTADOS_PLAN,
  InformeDetalle,

} from '../../../core/models/auditorias.model';
import { AZUL_TITULO, GRIS, PdfFlow, TEXTO, ResultadoFotos, avisoFotoNoDisponible, cargarImagen, fechaHora, fechaLarga, guardarPdf } from '../shared/pdf-flow';

const nombreDe = (lista: { id: string; nombre: string }[], id: string) => lista.find((x) => x.id === id)?.nombre ?? id;

/**
 * PDF del informe de inspección con el orden y el estilo del documento original de EasyDry: página 1 hasta las actividades,
 * página 2 desde los planes de acción hasta las firmas (capturadas en pantalla), y las fotos de evidencia como anexos. Muestra lo
 * que está guardado, sin alterar ningún registro.
 */
export async function descargarPdfInforme(i: InformeDetalle, storage: StorageUploadService): Promise<ResultadoFotos> {
  const fallos: string[] = [];
  const flow = new PdfFlow((doc) => {
    doc.setFont('helvetica', 'normal').setFontSize(7.5).setTextColor(...GRIS).text(`${i.numero} · ${i.agencia.nombre}`, 12, 292);
  });
  const { doc } = flow;

  // Encabezado: franja azul con el logo y el título
  const logo = await cargarImagen('assets/images/easydry-logo-horizontal.png');
  doc.setFillColor(169, 200, 236).rect(12, 10, flow.ancho, 16, 'F');
  if (logo) flow.imagen(logo, 15, 11, 42, 14);
  doc.setFont('helvetica', 'bold').setFontSize(20).setTextColor(...AZUL_TITULO).text('INFORME DE INSPECCIÓN', 62, 21);
  flow.y = 30;

  flow.filaEtiquetada([
    { etiqueta: 'PARA', valor: i.destinatarioNombre, ancho: 22 },
    { etiqueta: 'DE', valor: `${i.inspectorNombre} — ${i.agencia.nombre}`, ancho: 44 },
    { etiqueta: 'FECHA', valor: fechaLarga(i.fecha), ancho: 16 },
    { etiqueta: 'N.º DE VISITA', valor: `${i.numeroMensual} (${i.numero})`, ancho: 18 },
  ]);
  flow.espacio(3);
  flow.filaEtiquetaValor('ASUNTO:', i.asunto);
  flow.filaEtiquetaValor('ANTECEDENTES:', i.antecedentes);
  flow.espacio(3);

  flow.encabezado('DESARROLLO Y NOVEDADES ENCONTRADAS');
  const novedades = i.novedades
    .map((n, k) => `${k + 1}. ${n.titulo} [${nombreDe(CATEGORIAS_NOVEDAD, n.categoria)}${n.area ? ' · ' + n.area : ''}]${n.descripcion ? '\n    ' + n.descripcion : ''}`)
    .join('\n');
  flow.caja([i.desarrollo, novedades && 'Novedades registradas:\n' + novedades].filter(Boolean).join('\n\n'),{ minAlto: 60 });

  flow.encabezado('ACTIVIDADES REALIZADAS EN LA AGENCIA DURANTE LA VISITA');
  const actividades = i.actividades
    .map((a, k) => `${k + 1}. ${a.nombre}${a.descripcion ? '\n    ' + a.descripcion : ''}${a.maquinas?.length ? '\n    Mantenimiento de: ' + a.maquinas.map((m) => `${m.codigo} · ${m.nombre}`).join('; ') : ''}`)
    .join('\n');
  flow.caja([i.actividadesGeneral, actividades && 'Actividades:\n' + actividades].filter(Boolean).join('\n\n'),{ minAlto: 60 });

  // Página 2: planes de acción, observaciones y aprobación, firmas
  flow.paginaNueva();
  flow.encabezado('PLANES DE ACCIÓN PENDIENTES DE OTRAS ÁREAS');
  const planes = i.planes
    .map((p, k) => `${k + 1}. ${p.problema}\n    Acción: ${p.accionRequerida || '—'} | Responsable: ${p.personaResponsable || i.agencia.nombre}\n    Fecha: ${p.fechaCompromiso ? fechaLarga(p.fechaCompromiso) : '—'} | Estado: ${nombreDe(ESTADOS_PLAN, p.estadoEfectivo ?? p.estado)}${p.observaciones ? '\n    Obs.: ' + p.observaciones : ''}`)
    .join('\n');
  flow.caja([i.planesGeneral, planes].filter(Boolean).join('\n\n'), { minAlto: 55 });
  flow.espacio(4);

  flow.encabezado('OBSERVACIONES Y APROBACIÓN');
  flow.asegurar(52);
  const yCaja = flow.y;
  const ladoIzq = flow.ancho * 0.62;
  doc.setDrawColor(...TEXTO).setLineWidth(0.2).rect(flow.margen, yCaja, ladoIzq, 50).rect(flow.margen + ladoIzq, yCaja, flow.ancho - ladoIzq, 50);
  doc.setFont('helvetica', 'bold').setFontSize(8.5).setTextColor(...TEXTO).text('OBSERVACIONES DEL JEFE DE TALLER', flow.margen + 4, yCaja + 6);
  doc.setFont('helvetica', 'normal').setFontSize(9).text(doc.splitTextToSize(i.observacionesJefeTaller, ladoIzq - 8).slice(0, 10), flow.margen + 4, yCaja + 12);
  doc.setFont('helvetica', 'bold').setFontSize(8.5).text('CALIFIQUE NUESTRO SERVICIO', flow.margen + ladoIzq + 4, yCaja + 6);
  CALIFICACIONES.forEach((c, k) => {
    const y = yCaja + 14 + k * 8.5;
    doc.setFillColor(i.calificacion === c.id ? 11 : 169, i.calificacion === c.id ? 79 : 200, i.calificacion === c.id ? 156 : 236).setDrawColor(...TEXTO).rect(flow.margen + ladoIzq + 5, y, 8, 6, 'FD');
    if (i.calificacion === c.id) doc.setTextColor(255, 255, 255).setFont('helvetica', 'bold').setFontSize(9).text('X', flow.margen + ladoIzq + 9, y + 4.5, { align: 'center' });
    doc.setTextColor(...TEXTO).setFont('helvetica', 'bold').setFontSize(8.5).text(c.nombre.toUpperCase(), flow.margen + ladoIzq + 16, y + 4.5);
  });
  if (i.calificadoPorNombre) {
    doc.setFont('helvetica', 'normal').setFontSize(6.5).setTextColor(...GRIS).text(`Registrada por ${i.calificadoPorNombre}, ${fechaHora(i.calificadoEn)}`, flow.margen + ladoIzq + 4, yCaja + 47, { maxWidth: flow.ancho - ladoIzq - 6 });
  }
  flow.y = yCaja + 50;
  flow.espacio(8);

  // Firmas capturadas en pantalla. La del jefe de taller lleva por debajo, tenue, el logo de su sello como marca de agua.
  flow.asegurar(40);
  flow.espacio(4);
  const mitad = flow.ancho / 2;
  const logoJefe = i.sello?.logo ? await cargarImagen(i.sello.logo) : null;
  for (let fila = 0; fila < 2; fila++) {
    flow.asegurar(38);
    const yTrazo = flow.y;
    const yLinea = yTrazo + 22;
    for (let col = 0; col < 2; col++) {
      const f = i.firmas[fila * 2 + col];
      if (!f) continue;
      const x0 = flow.margen + col * mitad + 10;
      const ancho = mitad - 20;
      if (f.tipo === 'JEFE_TALLER' && logoJefe && f.requerida !== false) {
        doc.saveGraphicsState();
        const GState = (doc as unknown as { GState: new (o: { opacity: number }) => never }).GState;
        doc.setGState(new GState({ opacity: 0.16 }));
        flow.imagen(logoJefe, x0, yTrazo, ancho, 22);
        doc.restoreGraphicsState();
      }
      const firma = f.imagen ? await cargarImagen(f.imagen) : null;
      if (firma) flow.imagen(firma, x0, yTrazo, ancho, 22);
      doc.setDrawColor(...TEXTO).setLineWidth(0.3).line(x0, yLinea, x0 + ancho, yLinea);
      doc.setFont('helvetica', 'bold').setFontSize(8.5).setTextColor(...TEXTO).text(f.etiqueta, x0 + ancho / 2, yLinea + 4.5, { align: 'center' });
      if (f.firmada) doc.setFont('helvetica', 'normal').setFontSize(7.5).setTextColor(...GRIS).text(f.nombre, x0 + ancho / 2, yLinea + 8.5, { align: 'center', maxWidth: ancho });
      else if (f.tipo === 'RECEPCION') doc.setFont('helvetica', 'italic').setFontSize(7.5).setTextColor(...GRIS).text('Pendiente de aprobación', x0 + ancho / 2, yLinea + 8.5, { align: 'center', maxWidth: ancho });
      else if (f.requerida === false) doc.setFont('helvetica', 'italic').setFontSize(7.5).setTextColor(...GRIS).text('No estuvo presente en la visita', x0 + ancho / 2, yLinea + 8.5, { align: 'center', maxWidth: ancho });
    }
    flow.y = yLinea + 12;
  }

  // Anexos: fotografías de evidencia (novedades, actividades y cumplimiento de planes)
  const grupos: { titulo: string; fotos: string[] }[] = [
    ...i.novedades.filter((n) => n.fotos.length).map((n) => ({ titulo: `Novedad: ${n.titulo}`, fotos: n.fotos })),
    ...i.actividades.filter((a) => a.fotos.length).map((a) => ({ titulo: `Actividad: ${a.nombre}`, fotos: a.fotos })),
    ...i.planes.filter((p) => p.evidenciaCumplimiento.length).map((p) => ({ titulo: `Cumplimiento del plan: ${p.problema.slice(0, 60)}`, fotos: p.evidenciaCumplimiento })),
  ];
  if (grupos.length) {
    flow.paginaNueva();
    flow.encabezado('ANEXOS — EVIDENCIA FOTOGRÁFICA');
    flow.espacio(3);
    for (const g of grupos) {
      flow.asegurar(60);
      doc.setFont('helvetica', 'bold').setFontSize(9).setTextColor(...TEXTO).text(doc.splitTextToSize(g.titulo, flow.ancho)[0], flow.margen, flow.y + 3);
      flow.y += 6;
      let x = flow.margen;
      for (const url of g.fotos) {
        let motivo = '';
        const img = await cargarImagen(url, storage, (m) => { motivo = m; fallos.push(m); });
        if (x + 56 > flow.margen + flow.ancho + 1) { x = flow.margen; flow.y += 52; }
        flow.asegurar(52);
        if (img) flow.imagen(img, x, flow.y, 56, 48);
        else avisoFotoNoDisponible(flow, x, flow.y, motivo);
        x += 58;
      }
      flow.y += 54;
    }
  }

  guardarPdf(flow, `Informe_inspeccion_${i.numero}`);
  return { fotosFallidas: fallos.length, motivo: fallos[0] ?? '' };
}

