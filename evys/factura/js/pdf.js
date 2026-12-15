/* ============================================================
   pdf.js
   Generación del PDF con jsPDF en formato ticket térmico 80mm,
   y render de la vista previa en HTML (ticket-sheet).

   - PDF.generar(snapshot)      → devuelve el doc jsPDF
   - PDF.mostrarPreview(doc, snapshot)
                                 → llena #ticketSheet y abre overlay
   - PDF.nombreArchivo(snapshot) → "factura-<nro>-<cliente>.pdf"
   ============================================================ */

const PDF = (function () {

    // ------------------------------------------------------------
    // Configuración del ticket
    // ------------------------------------------------------------
    const PAGE_WIDTH_MM = 80;
    const MARGIN_MM = 4;
    const CONTENT_WIDTH_MM = PAGE_WIDTH_MM - (MARGIN_MM * 2); // 72mm

    const FONT_FAMILY = "courier";   // monoespaciada, look térmico
    const FONT_SIZE_BODY = 8;         // pt
    const FONT_SIZE_SMALL = 7;         // pt
    const FONT_SIZE_TITLE = 10;        // pt
    const FONT_SIZE_TOTAL = 12;        // pt

    const LINE_HEIGHT_MM = 3.6;

    // Referencias al doc actual y su estado
    let _doc = null;
    let _y = MARGIN_MM;

    // ------------------------------------------------------------
    // Helpers internos
    // ------------------------------------------------------------

    function _asegurarDoc() {
        if (!window.jspdf || !window.jspdf.jsPDF) {
            throw new Error("jsPDF no está cargado");
        }
    }

    /**
     * Crea un doc jsPDF con alto dinámico.
     * El alto se calcula con una estimación previa; luego se ajusta
     * con setPage si es necesario. jsPDF no permite "redimensionar"
     * una página ya creada con contenido, así que calculamos primero.
     */
    function _crearDoc(altoMM) {
        _asegurarDoc();
        const { jsPDF } = window.jspdf;
        _doc = new jsPDF({
            orientation: "portrait",
            unit: "mm",
            format: [PAGE_WIDTH_MM, altoMM],
            compress: true
        });
        _y = MARGIN_MM;
        _doc.setFont(FONT_FAMILY, "normal");
        _doc.setFontSize(FONT_SIZE_BODY);
        _doc.setTextColor(0, 0, 0);
    }

    /**
     * Dibuja texto en la posición actual y avanza _y.
     * @param {string} texto
     * @param {object} opts { bold, size, align, x }
     */
    function _texto(texto, opts = {}) {
        const size = opts.size || FONT_SIZE_BODY;
        const bold = !!opts.bold;
        const align = opts.align || "left";

        _doc.setFont(FONT_FAMILY, bold ? "bold" : "normal");
        _doc.setFontSize(size);

        let x = MARGIN_MM;
        if (align === "center") x = PAGE_WIDTH_MM / 2;
        else if (align === "right") x = PAGE_WIDTH_MM - MARGIN_MM;

        _doc.text(String(texto), x, _y, { align });
        _y += LINE_HEIGHT_MM;
    }

    /**
     * Dibuja una línea horizontal punteada.
     */
    function _linea() {
        _doc.setLineDashPattern([0.5, 0.5], 0);
        _doc.setLineWidth(0.2);
        _doc.line(MARGIN_MM, _y, PAGE_WIDTH_MM - MARGIN_MM, _y);
        _doc.setLineDashPattern([], 0);
        _y += 1.5;
    }

    /**
     * Dibuja una fila "label: valor" alineada a izquierda/derecha.
     */
    function _fila(label, valor) {
        _doc.setFont(FONT_FAMILY, "normal");
        _doc.setFontSize(FONT_SIZE_BODY);
        _doc.text(String(label), MARGIN_MM, _y);
        _doc.text(String(valor), PAGE_WIDTH_MM - MARGIN_MM, _y, { align: "right" });
        _y += LINE_HEIGHT_MM;
    }

    /**
     * Divide un texto en varias líneas que quepan en el ancho dado,
     * usando la fuente y tamaño actuales del doc.
     */
    function _wrapTexto(texto, anchoMM) {
        return _doc.splitTextToSize(String(texto), anchoMM);
    }

    /**
     * Estima cuántas líneas ocupará un bloque de texto con la fuente actual.
     */
    function _contarLineas(texto, anchoMM) {
        return _wrapTexto(texto, anchoMM).length;
    }

    // ------------------------------------------------------------
    // Cálculo previo del alto total
    // ------------------------------------------------------------
    function _estimarAlto(snapshot) {
        // Sumamos una estimación generosa; luego el contenido real
        // podría ser un poco menor, pero así no se corta.
        let alto = MARGIN_MM * 2;

        // Cabecera emisor (~8 líneas)
        alto += 8 * LINE_HEIGHT_MM + 4;

        // Datos factura / cliente (~10 líneas)
        alto += 10 * LINE_HEIGHT_MM + 2;

        // Encabezado de tabla (~2 líneas)
        alto += 2 * LINE_HEIGHT_MM;

        // Ítems (wrap por descripción)
        const anchoDesc = CONTENT_WIDTH_MM - 22; // reservamos 22mm para cant+subtotal
        snapshot.carrito.forEach(it => {
            _doc.setFont(FONT_FAMILY, "normal");
            _doc.setFontSize(FONT_SIZE_BODY);
            const lineas = _contarLineas(it.descripcion, anchoDesc);
            alto += Math.max(lineas, 1) * LINE_HEIGHT_MM + 1.5;
        });

        // Total y pie (~8 líneas)
        alto += 8 * LINE_HEIGHT_MM;

        // Un poco de margen extra
        alto += 6;

        return Math.max(alto, 60); // mínimo 60mm
    }

    // ------------------------------------------------------------
    // Generar PDF
    // ------------------------------------------------------------
    function generar(snapshot) {
        // Validaciones básicas
        if (!snapshot || !snapshot.cliente || !snapshot.carrito || snapshot.carrito.length === 0) {
            throw new Error("Snapshot incompleto para generar PDF");
        }

        // Necesitamos el doc antes de medir wraps
        _asegurarDoc();
        const { jsPDF } = window.jspdf;
        // Doc temporal solo para medir con la fuente correcta
        const _tmpDoc = new jsPDF({ unit: "mm", format: [PAGE_WIDTH_MM, 100] });
        _tmpDoc.setFont(FONT_FAMILY, "normal");
        _tmpDoc.setFontSize(FONT_SIZE_BODY);
        // Intercambiamos doc temporal para el cálculo
        const _prev = _doc;
        _doc = _tmpDoc;

        const altoTotal = _estimarAlto(snapshot);

        _doc = _prev;

        // Doc definitivo con alto dinámico
        _crearDoc(altoTotal);

        // ---------- CABECERA EMISOR ----------
        const e = snapshot.emisor;
        _texto(e.razon_social, { bold: true, size: FONT_SIZE_TITLE, align: "center" });
        _texto(e.nombre, { size: FONT_SIZE_BODY, align: "center" });
        _texto(`Cédula: ${e.cedula_fisica}`, { size: FONT_SIZE_SMALL, align: "center" });
        _texto(`Tel: ${e.telefono}`, { size: FONT_SIZE_SMALL, align: "center" });

        _y += 1;
        _linea();

        // ---------- DATOS FACTURA ----------
        const f = snapshot.factura;
        _fila("Factura N°:", f.nro || "—");
        _fila("Fecha:", UI.fechaCorta(f.fecha) || "—");
        _fila("Facturado por:", f.facturador || "—");
        _fila("Método de pago:", f.metodoPago || "—");

        _y += 1;
        _linea();

        // ---------- CLIENTE ----------
        const c = snapshot.cliente;
        _texto("CLIENTE", { bold: true, size: FONT_SIZE_SMALL });
        _texto(c.nombre, { size: FONT_SIZE_BODY, bold: true });

        if (c.telefono) {
            _texto(`Tel: ${c.telefono}`, { size: FONT_SIZE_SMALL });
        }
        if (c.direccion) {
            // Envolver la dirección si es larga
            const lineasDir = _wrapTexto(`Dir: ${c.direccion}`, CONTENT_WIDTH_MM);
            lineasDir.forEach(l => {
                _texto(l, { size: FONT_SIZE_SMALL });
            });
        }

        _y += 1;
        _linea();

        // ---------- TABLA DE ÍTEMS ----------
        // Encabezado: descripción (izq) | cant (centro) | subtotal (der)
        _doc.setFont(FONT_FAMILY, "bold");
        _doc.setFontSize(FONT_SIZE_SMALL);
        _doc.text("DESCRIPCIÓN", MARGIN_MM, _y);
        _doc.text("CANT", MARGIN_MM + CONTENT_WIDTH_MM - 16, _y, { align: "center" });
        _doc.text("SUBTOTAL", PAGE_WIDTH_MM - MARGIN_MM, _y, { align: "right" });
        _y += LINE_HEIGHT_MM;

        _doc.setLineDashPattern([0.5, 0.5], 0);
        _doc.line(MARGIN_MM, _y, PAGE_WIDTH_MM - MARGIN_MM, _y);
        _doc.setLineDashPattern([], 0);
        _y += 1.2;

        // Filas
        const anchoDesc = CONTENT_WIDTH_MM - 22;

        snapshot.carrito.forEach(it => {
            _doc.setFont(FONT_FAMILY, "normal");
            _doc.setFontSize(FONT_SIZE_BODY);

            const lineas = _wrapTexto(it.descripcion, anchoDesc);
            const yBase = _y;
            const subtotal = UI.money(it.precio * it.cantidad);

            // Descripción (puede ser multilínea)
            _doc.text(lineas, MARGIN_MM, _y);
            _y += Math.max(lineas.length, 1) * LINE_HEIGHT_MM;

            // Cantidad y subtotal alineados a la primera línea de la descripción
            _doc.text(String(it.cantidad), MARGIN_MM + CONTENT_WIDTH_MM - 16, yBase, { align: "center" });
            _doc.text(subtotal, PAGE_WIDTH_MM - MARGIN_MM, yBase, { align: "right" });

            // Línea punteada suave entre ítems
            _doc.setLineDashPattern([0.3, 0.6], 0);
            _doc.setLineWidth(0.1);
            _doc.line(MARGIN_MM, _y - 0.4, PAGE_WIDTH_MM - MARGIN_MM, _y - 0.4);
            _doc.setLineDashPattern([], 0);

            _y += 1.0;
        });

        // ---------- TOTAL ----------
        _y += 1;
        _doc.setLineWidth(0.4);
        _doc.line(MARGIN_MM, _y, PAGE_WIDTH_MM - MARGIN_MM, _y);
        _y += 2;

        _doc.setFont(FONT_FAMILY, "bold");
        _doc.setFontSize(FONT_SIZE_TOTAL);
        _doc.text("TOTAL", MARGIN_MM, _y);
        _doc.text(UI.money(snapshot.total), PAGE_WIDTH_MM - MARGIN_MM, _y, { align: "right" });
        _y += LINE_HEIGHT_MM + 1;

        // ---------- PIE ----------
        _linea();
        _texto("¡Gracias por su compra!", { size: FONT_SIZE_SMALL, align: "center" });
        _texto("Documento generado electrónicamente", { size: FONT_SIZE_SMALL, align: "center" });

        return _doc;
    }

    // ------------------------------------------------------------
    // Nombre de archivo
    // ------------------------------------------------------------
    function nombreArchivo(snapshot) {
        const nro = (snapshot.factura.nro || "sin-numero")
            .toString()
            .replace(/[^a-zA-Z0-9-_]/g, "_");
        const cliente = (snapshot.cliente.nombre || "cliente")
            .toString()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[^a-zA-Z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "")
            .slice(0, 30);
        const fecha = snapshot.factura.fecha || "sin-fecha";
        return `factura-${nro}-${cliente}-${fecha}.pdf`;
    }

    // ------------------------------------------------------------
    // Vista previa en HTML (#ticketSheet)
    // ------------------------------------------------------------
    function mostrarPreview(doc, snapshot) {
        const sheet = UI.$("#ticketSheet");
        const overlay = UI.$("#ticketPreview");
        if (!sheet || !overlay) return;

        sheet.innerHTML = _construirHTMLTicket(snapshot);

        overlay.hidden = false;
        overlay.setAttribute("aria-hidden", "false");
        document.body.style.overflow = "hidden";

        // Guardar referencias para que share.js pueda usar el doc y el snapshot
        window.__pdfDocActual = doc;
        window.__pdfSnapshotActual = snapshot;
    }

    /**
     * Construye el HTML del ticket-sheet (para la vista previa en pantalla).
     * No es el PDF, sino una representación visual equivalente.
     */
    function _construirHTMLTicket(snapshot) {
        const e = snapshot.emisor;
        const f = snapshot.factura;
        const c = snapshot.cliente;
        const esc = UI.escapeHtml;

        const filasItems = snapshot.carrito.map(it => `
      <tr>
        <td>${esc(it.descripcion)}</td>
        <td>${it.cantidad}</td>
        <td>${esc(UI.money(it.precio * it.cantidad))}</td>
      </tr>
    `).join("");

        const clienteLineas = [];
        if (c.telefono) clienteLineas.push(`<div>Tel: ${esc(c.telefono)}</div>`);
        if (c.direccion) clienteLineas.push(`<div>Dir: ${esc(c.direccion)}</div>`);

        return `
      <div class="ticket-sheet__title">${esc(e.razon_social)}</div>
      <div class="ticket-sheet__subtitle">${esc(e.nombre)}</div>
      <div class="ticket-sheet__subtitle">Cédula: ${esc(e.cedula_fisica)}</div>
      <div class="ticket-sheet__subtitle">Tel: ${esc(e.telefono)}</div>

      <hr class="ticket-sheet__line" />

      <div class="ticket-sheet__row">
        <span class="ticket-sheet__label">Factura N°:</span>
        <span class="ticket-sheet__value">${esc(f.nro || "—")}</span>
      </div>
      <div class="ticket-sheet__row">
        <span class="ticket-sheet__label">Fecha:</span>
        <span class="ticket-sheet__value">${esc(UI.fechaCorta(f.fecha) || "—")}</span>
      </div>
      <div class="ticket-sheet__row">
        <span class="ticket-sheet__label">Facturado por:</span>
        <span class="ticket-sheet__value">${esc(f.facturador || "—")}</span>
      </div>
      <div class="ticket-sheet__row">
        <span class="ticket-sheet__label">Método de pago:</span>
        <span class="ticket-sheet__value">${esc(f.metodoPago || "—")}</span>
      </div>

      <hr class="ticket-sheet__line" />

      <div class="ticket-sheet__bold">CLIENTE</div>
      <div>${esc(c.nombre)}</div>
      ${clienteLineas.join("")}

      <hr class="ticket-sheet__line" />

      <table class="ticket-sheet__items">
        <thead>
          <tr>
            <th>Descripción</th>
            <th>Cant</th>
            <th>Subtotal</th>
          </tr>
        </thead>
        <tbody>
          ${filasItems}
        </tbody>
      </table>

      <div class="ticket-sheet__total">
        <span>TOTAL</span>
        <span>${esc(UI.money(snapshot.total))}</span>
      </div>

      <hr class="ticket-sheet__line" />

      <div class="ticket-sheet__footer">
        ¡Gracias por su compra!<br>
        Documento generado electrónicamente
      </div>
    `;
    }

    // ------------------------------------------------------------
    // API pública
    // ------------------------------------------------------------
    return {
        generar,
        mostrarPreview,
        nombreArchivo
    };

})();