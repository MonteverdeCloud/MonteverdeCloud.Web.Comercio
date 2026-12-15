/* ============================================================
   share.js
   Descarga y compartición del PDF:
     - Botón "Descargar PDF": usa doc.save(nombre)
     - Botón "Compartir PDF":
         * Detecta soporte de Web Share API con archivos
         * Crea un File con el PDF (blob de jsPDF)
         * Comparte vía navigator.share({ files }) → WhatsApp, email, etc.
         * Fallback a descarga si no está soportado o el usuario cancela
     - Cierre del overlay de vista previa
   ============================================================ */

const Share = (function () {

    let btnDescargar, btnCompartir, btnCerrarPreview, overlayPreview;
    let inicializado = false;

    // ------------------------------------------------------------
    // Init
    // ------------------------------------------------------------
    function init() {
        if (inicializado) return;

        btnDescargar = UI.$("#btnDescargarPDF");
        btnCompartir = UI.$("#btnCompartirPDF");
        btnCerrarPreview = UI.$("#btnCerrarPreview");
        overlayPreview = UI.$("#ticketPreview");

        if (!btnDescargar || !btnCompartir || !overlayPreview) {
            console.warn("[share] Elementos DOM no encontrados");
            return;
        }

        btnDescargar.addEventListener("click", onDescargar);
        btnCompartir.addEventListener("click", onCompartir);
        if (btnCerrarPreview) btnCerrarPreview.addEventListener("click", cerrarPreview);

        // Click en overlay (fuera del card) cierra el preview
        overlayPreview.addEventListener("click", (ev) => {
            if (ev.target === overlayPreview) cerrarPreview();
        });

        // Escape cierra el preview
        document.addEventListener("keydown", (ev) => {
            if (ev.key === "Escape" && !overlayPreview.hidden) {
                ev.preventDefault();
                cerrarPreview();
            }
        });

        // Ajustar visibilidad del botón "Compartir" según soporte del navegador
        actualizarBotonCompartir();

        inicializado = true;
    }

    // ------------------------------------------------------------
    // Estado actual (doc + snapshot guardados por pdf.js)
    // ------------------------------------------------------------
    function _getContexto() {
        return {
            doc: window.__pdfDocActual || null,
            snapshot: window.__pdfSnapshotActual || null
        };
    }

    // ------------------------------------------------------------
    // Botón "Descargar PDF"
    // ------------------------------------------------------------
    function onDescargar() {
        const { doc, snapshot } = _getContexto();
        if (!doc || !snapshot) {
            UI.toast("No hay PDF generado", "error");
            return;
        }

        try {
            const nombre = PDF.nombreArchivo(snapshot);
            doc.save(nombre);
            UI.toast("PDF descargado", "success", 1800);
        } catch (err) {
            console.error("[share] Error al descargar:", err);
            UI.toast("No se pudo descargar el PDF", "error");
        }
    }

    // ------------------------------------------------------------
    // Botón "Compartir PDF"
    // ------------------------------------------------------------
    async function onCompartir() {
        const { doc, snapshot } = _getContexto();
        if (!doc || !snapshot) {
            UI.toast("No hay PDF generado", "error");
            return;
        }

        // Verificamos soporte de Web Share con archivos
        if (!_puedeCompartirArchivos()) {
            // Fallback: descarga directa
            UI.toast("Tu navegador no permite compartir archivos. Se descargará el PDF.", "warning", 3000);
            onDescargar();
            return;
        }

        try {
            const nombre = PDF.nombreArchivo(snapshot);
            const blob = doc.output("blob");
            const file = new File([blob], nombre, { type: "application/pdf" });

            // Verificación adicional: canShare con el archivo concreto
            if (navigator.canShare && !navigator.canShare({ files: [file] })) {
                UI.toast("No se puede compartir este archivo. Se descargará el PDF.", "warning", 3000);
                onDescargar();
                return;
            }

            await navigator.share({
                files: [file],
                title: `Factura ${snapshot.factura.nro || ""}`.trim(),
                text: `Factura de ${snapshot.emisor.razon_social}`
            });

            // El usuario completó la acción (o la canceló; navigator.share no distingue éxito real)
            UI.toast("Listo", "success", 1500);

        } catch (err) {
            // AbortError = usuario canceló. No lo tratamos como error real.
            if (err && err.name === "AbortError") {
                return;
            }
            console.error("[share] Error al compartir:", err);
            UI.toast("No se pudo compartir. Se descargará el PDF.", "warning", 3000);
            onDescargar();
        }
    }

    // ------------------------------------------------------------
    // Detección de soporte
    // ------------------------------------------------------------
    function _puedeCompartirArchivos() {
        // Requiere: navigator.share Y navigator.canShare
        // canShare con files es el indicador más fiable
        if (typeof navigator.share !== "function") return false;
        if (typeof navigator.canShare !== "function") return false;

        // Test rápido con un archivo PDF de prueba
        try {
            const testFile = new File(["test"], "test.pdf", { type: "application/pdf" });
            return navigator.canShare({ files: [testFile] });
        } catch (e) {
            return false;
        }
    }

    /**
     * Oculta el botón "Compartir" si el navegador no soporta archivos,
     * o lo deja visible si sí. Alternativa: dejarlo visible siempre
     * y que el fallback haga la descarga (más simple para el usuario).
     *
     * Decisión: dejarlo SIEMPRE visible; si no hay soporte, al pulsar
     * simplemente descarga. Es más predecible para el usuario final.
     */
    function actualizarBotonCompartir() {
        // No ocultamos nada por ahora. Si algún día se quiere:
        // if (!_puedeCompartirArchivos()) btnCompartir.hidden = true;
    }

    // ------------------------------------------------------------
    // Cerrar preview
    // ------------------------------------------------------------
    function cerrarPreview() {
        if (!overlayPreview) return;
        overlayPreview.hidden = true;
        overlayPreview.setAttribute("aria-hidden", "true");
        document.body.style.overflow = "";

        // Limpiar referencias
        window.__pdfDocActual = null;
        window.__pdfSnapshotActual = null;

        // Limpiar hoja del ticket (opcional, para no dejar HTML colgado)
        const sheet = UI.$("#ticketSheet");
        if (sheet) sheet.innerHTML = "";
    }

    // ------------------------------------------------------------
    // API pública
    // ------------------------------------------------------------
    return {
        init,
        cerrarPreview,
        puedeCompartirArchivos: _puedeCompartirArchivos
    };

})();