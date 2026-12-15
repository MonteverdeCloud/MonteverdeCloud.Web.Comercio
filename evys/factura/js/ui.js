/* ============================================================
   ui.js
   Helpers de DOM y utilidades de presentación:
     - Selectores $ y $$
     - Normalización de texto para búsqueda (sin acentos, minúsculas)
     - Filtro genérico sobre arrays
     - Render de listas (clientes, productos)
     - Toast
     - Modal genérico (abrir / cerrar)
     - Formateo de moneda (₡)
     - Formateo de fecha (dd/mm/yyyy)
     - Debounce
   No tiene estado propio ni conoce el modelo de negocio.
   ============================================================ */

const UI = (function () {

    // ------------------------------------------------------------
    // Selectores
    // ------------------------------------------------------------
    function $(selector, scope) {
        return (scope || document).querySelector(selector);
    }

    function $$(selector, scope) {
        return Array.prototype.slice.call((scope || document).querySelectorAll(selector));
    }

    // ------------------------------------------------------------
    // Normalización para búsqueda
    // ------------------------------------------------------------
    /**
     * Convierte "Cafetería Colibrí" → "cafeteria colibri"
     * para búsquedas insensibles a mayúsculas y acentos.
     */
    function normalizar(texto) {
        return String(texto || "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .trim();
    }

    /**
     * Filtra un array de objetos por un término de búsqueda.
     * @param {Array} lista
     * @param {string} termino
     * @param {function} getTexto  - (item) => string  (texto sobre el que buscar)
     * @returns {Array}
     */
    function filtrar(lista, termino, getTexto) {
        const q = normalizar(termino);
        if (!q) return lista.slice();
        return lista.filter(item => normalizar(getTexto(item)).includes(q));
    }

    // ------------------------------------------------------------
    // Debounce (para inputs de búsqueda)
    // ------------------------------------------------------------
    function debounce(fn, ms) {
        let t = null;
        return function (...args) {
            if (t) clearTimeout(t);
            t = setTimeout(() => fn.apply(this, args), ms);
        };
    }

    // ------------------------------------------------------------
    // Formateo
    // ------------------------------------------------------------

    /**
     * Formatea un número como moneda costarricense: ₡1,234.56
     * Usa el símbolo ₡ + separador de miles con coma, decimales con punto.
     * (Forzamos formato "en-US" para que sea consistente sin importar el locale del navegador.)
     */
    function money(n) {
        const num = Number(n) || 0;
        const formateado = num.toLocaleString("en-US", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });
        return "₡" + formateado;
    }

    /**
     * Formatea "YYYY-MM-DD" → "dd/mm/yyyy"
     */
    function fechaCorta(iso) {
        if (!iso) return "";
        const partes = String(iso).split("-");
        if (partes.length !== 3) return iso;
        const [y, m, d] = partes;
        return `${d}/${m}/${y}`;
    }

    // ------------------------------------------------------------
    // Toast
    // ------------------------------------------------------------
    /**
     * Muestra un toast temporal.
     * @param {string} mensaje
     * @param {"info"|"success"|"error"|"warning"} tipo
     * @param {number} duracionMs  - default 2500
     */
    function toast(mensaje, tipo = "info", duracionMs = 2500) {
        const cont = $("#toastContainer");
        if (!cont) return;

        const el = document.createElement("div");
        el.className = "toast";
        if (tipo === "success") el.classList.add("toast--success");
        else if (tipo === "error") el.classList.add("toast--error");
        else if (tipo === "warning") el.classList.add("toast--warning");
        el.textContent = String(mensaje);

        cont.appendChild(el);

        setTimeout(() => {
            el.style.transition = "opacity 200ms ease, transform 200ms ease";
            el.style.opacity = "0";
            el.style.transform = "translateY(8px)";
            setTimeout(() => el.remove(), 250);
        }, duracionMs);
    }

    // ------------------------------------------------------------
    // Modal genérico
    // ------------------------------------------------------------
    /**
     * Abre el modal (overlay) indicado.
     */
    function abrirModal(overlaySelector) {
        const ov = typeof overlaySelector === "string"
            ? $(overlaySelector)
            : overlaySelector;
        if (!ov) return;
        ov.hidden = false;
        ov.setAttribute("aria-hidden", "false");
        document.body.style.overflow = "hidden";
    }

    function cerrarModal(overlaySelector) {
        const ov = typeof overlaySelector === "string"
            ? $(overlaySelector)
            : overlaySelector;
        if (!ov) return;
        ov.hidden = true;
        ov.setAttribute("aria-hidden", "true");
        document.body.style.overflow = "";
    }

    // ------------------------------------------------------------
    // Render de listas
    // ------------------------------------------------------------

    /**
     * Renderiza la lista de clientes filtrada.
     * @param {Array} clientes
     * @param {HTMLElement} contenedor
     * @param {function} onSelect  - (cliente) => void
     */
    function renderListaClientes(clientes, contenedor, onSelect) {
        contenedor.innerHTML = "";

        if (clientes.length === 0) {
            contenedor.appendChild(_emptyState(
                "🔍",
                "Sin resultados",
                "Prueba con otro nombre, teléfono o dirección."
            ));
            return;
        }

        const frag = document.createDocumentFragment();
        clientes.forEach(c => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "list-item";
            btn.setAttribute("role", "option");
            btn.setAttribute("data-id", c.id);
            btn.setAttribute("aria-label", `Seleccionar cliente ${c.nombre}`);

            const meta = [];
            if (c.telefono) meta.push(`📞 ${c.telefono}`);
            if (c.direccion) meta.push(`📍 ${c.direccion}`);

            btn.innerHTML = `
        <span class="list-item__main">
          <span class="list-item__title">${_escape(c.nombre)}</span>
          ${meta.length ? `<span class="list-item__meta">${meta.map(m => `<span>${_escape(m)}</span>`).join("")}</span>` : ""}
        </span>
        <span class="list-item__action">Seleccionar</span>
      `;

            btn.addEventListener("click", () => onSelect(c));
            frag.appendChild(btn);
        });
        contenedor.appendChild(frag);
    }

    /**
     * Renderiza la lista de productos filtrada.
     * @param {Array} productos
     * @param {HTMLElement} contenedor
     * @param {function} onSelect  - (producto) => void
     * @param {function} getPrecioSugerido  - (producto) => number|null  (opcional)
     */
    function renderListaProductos(productos, contenedor, onSelect, getPrecioSugerido) {
        contenedor.innerHTML = "";

        if (productos.length === 0) {
            contenedor.appendChild(_emptyState(
                "🔍",
                "Sin resultados",
                "Prueba con otra descripción."
            ));
            return;
        }

        const frag = document.createDocumentFragment();
        productos.forEach(p => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "list-item";
            btn.setAttribute("role", "option");
            btn.setAttribute("data-id", p.id);
            btn.setAttribute("aria-label", `Agregar producto ${p.descripcion}`);

            const precioSug = typeof getPrecioSugerido === "function"
                ? getPrecioSugerido(p)
                : null;
            const precioTexto = (precioSug !== null && precioSug !== undefined)
                ? ` · ${money(precioSug)}`
                : "";

            btn.innerHTML = `
        <span class="list-item__main">
          <span class="list-item__title">${_escape(p.descripcion)}</span>
          ${precioTexto ? `<span class="list-item__meta"><span>Último precio${_escape(precioTexto)}</span></span>` : ""}
        </span>
        <span class="list-item__action">Agregar</span>
      `;

            btn.addEventListener("click", () => onSelect(p));
            frag.appendChild(btn);
        });
        contenedor.appendChild(frag);
    }

    // ------------------------------------------------------------
    // Estado vacío
    // ------------------------------------------------------------
    function _emptyState(icono, titulo, hint) {
        const el = document.createElement("div");
        el.className = "wizard-empty";
        el.innerHTML = `
      <span class="wizard-empty__icon" aria-hidden="true">${_escape(icono)}</span>
      <span class="wizard-empty__title">${_escape(titulo)}</span>
      <span class="wizard-empty__hint">${_escape(hint)}</span>
    `;
        return el;
    }

    // ------------------------------------------------------------
    // Escape HTML (para insertar texto seguro en innerHTML)
    // ------------------------------------------------------------
    function _escape(s) {
        return String(s)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    // ------------------------------------------------------------
    // API pública
    // ------------------------------------------------------------
    return {
        $,
        $$,
        normalizar,
        filtrar,
        debounce,
        money,
        fechaCorta,
        toast,
        abrirModal,
        cerrarModal,
        renderListaClientes,
        renderListaProductos,
        escapeHtml: _escape
    };

})();