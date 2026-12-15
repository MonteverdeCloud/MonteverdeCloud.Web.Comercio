/* ============================================================
   pdf.js
   Generación del PDF con jsPDF en formato ticket térmico 80mm,
   y render de la vista previa en HTML (ticket-sheet).

   - PDF.generar(snapshot)       → devuelve el doc jsPDF
   - PDF.mostrarPreview(doc, snapshot)
                                 → llena #ticketSheet y abre overlay
   - PDF.nombreArchivo(snapshot) → "factura-<nro>-<cliente>.pdf"

   IMPORTANTE: los valores monetarios en el PDF se formatean con
   UI.moneyPDF() → "CRC 1,234.56" (ASCII puro). El símbolo ₡
   (U+20A1) no existe en las Standard 14 fonts de jsPDF, y al
   intentar dibujarlo jsPDF rompe la cadena y espacia los dígitos.
   La vista previa HTML sí usa UI.money() con ₡ (se ve bien).
   ============================================================ */

const PDF = (function () {

    // ------------------------------------------------------------
    // Configuración del ticket
    // ------------------------------------------------------------
    const PAGE_WIDTH_MM = 80;
    const MARGIN_MM = 4;
    const CONTENT_WIDTH_MM = PAGE_WIDTH_MM - (MARGIN_MM * 2); // 72mm

    const FONT_FAMILY = "helvetica";
    const FONT_SIZE_BODY = 9;
    const FONT_SIZE_SMALL = 8;
    const FONT_SIZE_TITLE = 11;
    const FONT_SIZE_TOTAL = 13;

    const LINE_HEIGHT_MM = 3.8;
    const SPACE_AFTER_LINE_MM = 4.5;
    const SPACE_BEFORE_LINE_MM = 1.5;
    const ITEM_COLUMN_GAP_MM = 1.5;
    const ITEM_SEPARATOR_BEFORE_MM = 4.0;
    const ITEM_SEPARATOR_AFTER_MM = 5.5;
    const TABLE_HEADER_SEPARATOR_AFTER_MM = 4.0;
    const TOTAL_SEPARATOR_AFTER_MM = 4.5;

    // Referencias al doc actual y su cursor vertical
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

    function _texto(texto, opts = {}) {
        const size = opts.size || FONT_SIZE_BODY;
        const align = opts.align || "left";

        _doc.setFont(FONT_FAMILY, "normal");
        _doc.setFontSize(size);

        let x = MARGIN_MM;
        if (align === "center") x = PAGE_WIDTH_MM / 2;
        else if (align === "right") x = PAGE_WIDTH_MM - MARGIN_MM;

        const altoLinea = LINE_HEIGHT_MM * (size / FONT_SIZE_BODY);

        _doc.text(String(texto), x, _y, { align });
        _y += altoLinea;
    }

    function _linea() {
        _y += SPACE_BEFORE_LINE_MM;

        _doc.setLineDashPattern([0.5, 0.5], 0);
        _doc.setLineWidth(0.2);
        _doc.line(MARGIN_MM, _y, PAGE_WIDTH_MM - MARGIN_MM, _y);
        _doc.setLineDashPattern([], 0);

        _y += SPACE_AFTER_LINE_MM;
    }

    function _fila(label, valor) {
        const labelText = String(label);
        const valorText = String(valor);
        _doc.setFont(FONT_FAMILY, "normal");
        _doc.setFontSize(FONT_SIZE_BODY);

        const enUnaLinea = _filaCabeEnUnaLinea(_doc, labelText, valorText);
        _doc.text(labelText, MARGIN_MM, _y);
        if (enUnaLinea) {
            _doc.text(valorText, PAGE_WIDTH_MM - MARGIN_MM, _y, { align: "right" });
            _y += LINE_HEIGHT_MM;
            return;
        }

        _y += LINE_HEIGHT_MM;
        _doc.splitTextToSize(valorText, CONTENT_WIDTH_MM).forEach(linea => {
            _doc.text(linea, MARGIN_MM, _y);
            _y += LINE_HEIGHT_MM;
        });
    }

    function _filaCabeEnUnaLinea(doc, label, valor) {
        doc.setFont(FONT_FAMILY, "normal");
        doc.setFontSize(FONT_SIZE_BODY);
        return doc.getTextWidth(label) + doc.getTextWidth(valor) + 2 <= CONTENT_WIDTH_MM;
    }

    function _wrapTexto(texto, anchoMM) {
        return _doc.splitTextToSize(String(texto), anchoMM);
    }

    function _columnasItems(snapshot, doc) {
        doc.setFont(FONT_FAMILY, "normal");
        doc.setFontSize(FONT_SIZE_BODY);

        const anchoSubtotal = Math.max(
            ...snapshot.carrito.map(it => doc.getTextWidth(UI.moneyPDF(it.precio * it.cantidad))),
            doc.getTextWidth("SUBTOTAL")
        ) + 1;
        const anchoCantidad = Math.max(
            ...snapshot.carrito.map(it => doc.getTextWidth(String(it.cantidad))),
            doc.getTextWidth("CANT")
        ) + 2;
        const xSubtotal = PAGE_WIDTH_MM - MARGIN_MM;
        const xInicioSubtotal = xSubtotal - anchoSubtotal;
        const xCentroCantidad = xInicioSubtotal - ITEM_COLUMN_GAP_MM - anchoCantidad / 2;

        return {
            anchoDescripcion: xCentroCantidad - anchoCantidad / 2 - ITEM_COLUMN_GAP_MM - MARGIN_MM,
            xCantidad: xCentroCantidad,
            xSubtotal
        };
    }

    // ------------------------------------------------------------
    // Cálculo previo del alto total
    // ------------------------------------------------------------
    function _estimarAlto(snapshot) {
        _asegurarDoc();
        const { jsPDF } = window.jspdf;
        const tmp = new jsPDF({ unit: "mm", format: [PAGE_WIDTH_MM, 100] });
        tmp.setFont(FONT_FAMILY, "normal");
        tmp.setFontSize(FONT_SIZE_BODY);

        let alto = MARGIN_MM * 2;

        // Cabecera emisor
        alto += LINE_HEIGHT_MM * (FONT_SIZE_TITLE / FONT_SIZE_BODY);
        alto += LINE_HEIGHT_MM * 3;
        alto += SPACE_BEFORE_LINE_MM + SPACE_AFTER_LINE_MM;

        // Datos factura
        const f = snapshot.factura;
        [
            ["Factura N°:", f.nro || "—"],
            ["Fecha:", UI.fechaCorta(f.fecha) || "—"],
            ["Facturado por:", f.facturador || "—"],
            ["Método de pago:", f.metodoPago || "—"]
        ].forEach(([label, valor]) => {
            alto += LINE_HEIGHT_MM;
            if (!_filaCabeEnUnaLinea(tmp, label, valor)) {
                alto += tmp.splitTextToSize(String(valor), CONTENT_WIDTH_MM).length * LINE_HEIGHT_MM;
            }
        });
        alto += SPACE_BEFORE_LINE_MM + SPACE_AFTER_LINE_MM;

        // Cliente
        alto += LINE_HEIGHT_MM;
        const lineasNombreCliente = tmp.splitTextToSize(
            snapshot.cliente.nombre,
            CONTENT_WIDTH_MM
        ).length;
        alto += Math.max(lineasNombreCliente, 1) * LINE_HEIGHT_MM;
        if (snapshot.cliente.telefono) alto += LINE_HEIGHT_MM;
        if (snapshot.cliente.direccion) {
            const lineasDir = tmp.splitTextToSize(
                `Dir: ${snapshot.cliente.direccion}`,
                CONTENT_WIDTH_MM
            ).length;
            alto += lineasDir * LINE_HEIGHT_MM;
        }
        alto += SPACE_BEFORE_LINE_MM + SPACE_AFTER_LINE_MM;

        // Tabla: encabezado
        alto += LINE_HEIGHT_MM * (FONT_SIZE_SMALL / FONT_SIZE_BODY);
        alto += SPACE_BEFORE_LINE_MM * 0.5 + TABLE_HEADER_SEPARATOR_AFTER_MM;

        // Ítems
        const columnas = _columnasItems(snapshot, tmp);
        snapshot.carrito.forEach(it => {
            const lineas = tmp.splitTextToSize(it.descripcion, columnas.anchoDescripcion).length;
            alto += (Math.max(lineas, 1) - 1) * LINE_HEIGHT_MM;
            alto += ITEM_SEPARATOR_BEFORE_MM + ITEM_SEPARATOR_AFTER_MM;
        });

        // Total
        alto += SPACE_BEFORE_LINE_MM + TOTAL_SEPARATOR_AFTER_MM;
        alto += LINE_HEIGHT_MM * (FONT_SIZE_TOTAL / FONT_SIZE_BODY);
        alto += SPACE_BEFORE_LINE_MM + SPACE_AFTER_LINE_MM;

        // Pie
        alto += 2 * LINE_HEIGHT_MM * (FONT_SIZE_SMALL / FONT_SIZE_BODY);

        // Margen final
        alto += MARGIN_MM + 4;

        return Math.max(alto, 60);
    }

    // ------------------------------------------------------------
    // Generar PDF
    // ------------------------------------------------------------
    function generar(snapshot) {
        if (!snapshot || !snapshot.cliente || !snapshot.carrito || snapshot.carrito.length === 0) {
            throw new Error("Snapshot incompleto para generar PDF");
        }

        const altoTotal = _estimarAlto(snapshot);
        _crearDoc(altoTotal);

        // ---------- CABECERA EMISOR ----------
        const e = snapshot.emisor;
        _texto(e.razon_social, { size: FONT_SIZE_TITLE, align: "center" });
        _texto(e.nombre, { size: FONT_SIZE_BODY, align: "center" });
        _texto(`Cédula: ${e.cedula_fisica}`, { size: FONT_SIZE_SMALL, align: "center" });
        _texto(`Tel: ${e.telefono}`, { size: FONT_SIZE_SMALL, align: "center" });

        _linea();

        // ---------- DATOS FACTURA ----------
        const f = snapshot.factura;
        _fila("Factura N°:", f.nro || "—");
        _fila("Fecha:", UI.fechaCorta(f.fecha) || "—");
        _fila("Facturado por:", f.facturador || "—");
        _fila("Método de pago:", f.metodoPago || "—");

        _linea();

        // ---------- CLIENTE ----------
        const c = snapshot.cliente;
        _texto("CLIENTE", { size: FONT_SIZE_SMALL });
        const lineasNombreCliente = _wrapTexto(c.nombre, CONTENT_WIDTH_MM);
        lineasNombreCliente.forEach(linea => {
            _texto(linea, { size: FONT_SIZE_BODY });
        });

        if (c.telefono) {
            _texto(`Tel: ${c.telefono}`, { size: FONT_SIZE_SMALL });
        }
        if (c.direccion) {
            const lineasDir = _wrapTexto(`Dir: ${c.direccion}`, CONTENT_WIDTH_MM);
            lineasDir.forEach(l => {
                _texto(l, { size: FONT_SIZE_SMALL });
            });
        }

        _linea();

        // ---------- TABLA DE ÍTEMS ----------
        const columnas = _columnasItems(snapshot, _doc);
        _doc.setFont(FONT_FAMILY, "normal");
        _doc.setFontSize(FONT_SIZE_SMALL);
        _doc.text("DESCRIPCIÓN", MARGIN_MM, _y);
        _doc.text("CANT", columnas.xCantidad, _y, { align: "center" });
        _doc.text("SUBTOTAL", columnas.xSubtotal, _y, { align: "right" });
        _y += LINE_HEIGHT_MM * (FONT_SIZE_SMALL / FONT_SIZE_BODY);

        _y += SPACE_BEFORE_LINE_MM * 0.5;
        _doc.setLineDashPattern([0.5, 0.5], 0);
        _doc.setLineWidth(0.2);
        _doc.line(MARGIN_MM, _y, PAGE_WIDTH_MM - MARGIN_MM, _y);
        _doc.setLineDashPattern([], 0);
        _y += TABLE_HEADER_SEPARATOR_AFTER_MM;

        // Filas
        snapshot.carrito.forEach(it => {
            _doc.setFont(FONT_FAMILY, "normal");
            _doc.setFontSize(FONT_SIZE_BODY);

            const lineas = _wrapTexto(it.descripcion, columnas.anchoDescripcion);
            const yBase = _y;
            const subtotal = UI.moneyPDF(it.precio * it.cantidad);

            _doc.text(lineas, MARGIN_MM, _y);

            _doc.text(String(it.cantidad), columnas.xCantidad, yBase, { align: "center" });
            _doc.text(subtotal, columnas.xSubtotal, yBase, { align: "right" });

            _y = yBase + (Math.max(lineas.length, 1) - 1) * LINE_HEIGHT_MM + ITEM_SEPARATOR_BEFORE_MM;
            _doc.setLineDashPattern([0.3, 0.6], 0);
            _doc.setLineWidth(0.1);
            _doc.line(MARGIN_MM, _y, PAGE_WIDTH_MM - MARGIN_MM, _y);
            _doc.setLineDashPattern([], 0);
            _y += ITEM_SEPARATOR_AFTER_MM;
        });

        // ---------- TOTAL ----------
        _y += SPACE_BEFORE_LINE_MM;

        _doc.setLineWidth(0.4);
        _doc.line(MARGIN_MM, _y, PAGE_WIDTH_MM - MARGIN_MM, _y);
        _y += TOTAL_SEPARATOR_AFTER_MM;

        _doc.setFont(FONT_FAMILY, "normal");
        _doc.setFontSize(FONT_SIZE_TOTAL);
        _doc.text("TOTAL", MARGIN_MM, _y);
        _doc.text(UI.moneyPDF(snapshot.total), PAGE_WIDTH_MM - MARGIN_MM, _y, { align: "right" });
        _y += LINE_HEIGHT_MM * (FONT_SIZE_TOTAL / FONT_SIZE_BODY);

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

        window.__pdfDocActual = doc;
        window.__pdfSnapshotActual = snapshot;
    }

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