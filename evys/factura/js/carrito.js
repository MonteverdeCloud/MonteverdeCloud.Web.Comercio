/* ============================================================
   carrito.js
   Drawer del carrito:
     - Apertura / cierre (overlay, botón ×, Escape)
     - Render editable de ítems (precio, cantidad, eliminar)
     - Totales (ítems, total general)
     - Metadatos de factura enlazados a State:
         · N° factura (texto libre)
         · Fecha
         · Facturador
         · Método de pago (Crédito por defecto)
     - Hidratación inicial desde Storage
     - Habilitación condicional del botón "Generar PDF"
     - Sincronización con State.subscribe()
   ============================================================ */

const Carrito = (function () {

    // Referencias DOM
    let overlay, drawer;
    let btnOpen, btnClose;
    let cartList, drawerEmpty, drawerContent;
    let drawerCount, drawerTotal;
    let totalItems, totalGeneral;

    let inputFacturaNro, inputFecha, inputFacturador, selectMetodoPago;
    let btnGenerarPDF;

    let inicializado = false;

    // ------------------------------------------------------------
    // Init
    // ------------------------------------------------------------
    function init() {
        if (inicializado) return;

        overlay = UI.$("#drawerOverlay");
        drawer = UI.$("#drawerCarrito");
        btnOpen = UI.$("#btnOpenCart");
        btnClose = UI.$("#btnCloseCart");

        cartList = UI.$("#cartList");
        drawerEmpty = UI.$("#drawerEmpty");
        drawerContent = UI.$("#drawerContent");
        drawerCount = UI.$("#drawerCount");
        drawerTotal = UI.$("#drawerTotal");
        totalItems = UI.$("#totalItems");
        totalGeneral = UI.$("#totalGeneral");

        inputFacturaNro = UI.$("#inputFacturaNro");
        inputFecha = UI.$("#inputFecha");
        inputFacturador = UI.$("#inputFacturador");
        selectMetodoPago = UI.$("#selectMetodoPago");
        btnGenerarPDF = UI.$("#btnGenerarPDF");

        if (!overlay || !drawer || !cartList) {
            console.warn("[carrito] Elementos DOM no encontrados");
            return;
        }

        // Apertura/cierre
        btnOpen.addEventListener("click", abrir);
        btnClose.addEventListener("click", cerrar);
        overlay.addEventListener("click", cerrar);

        document.addEventListener("keydown", (ev) => {
            if (ev.key === "Escape" && drawer.classList.contains("is-open")) {
                ev.preventDefault();
                cerrar();
            }
        });

        // Enlazar metadatos de factura con State
        inputFacturaNro.addEventListener("input", () => {
            State.setFacturaNro(inputFacturaNro.value);
        });

        inputFecha.addEventListener("change", () => {
            State.setFacturaFecha(inputFecha.value);
        });

        inputFacturador.addEventListener("input", () => {
            State.setFacturaFacturador(inputFacturador.value);
        });

        selectMetodoPago.addEventListener("change", () => {
            State.setFacturaMetodoPago(selectMetodoPago.value);
        });

        // Generar PDF
        btnGenerarPDF.addEventListener("click", onGenerarPDF);

        // Suscripción a cambios de estado
        State.subscribe(onStateChange);

        // Hidratar metadatos de factura desde Storage (nro y facturador)
        State.hidratarFacturaDesdeStorage();

        // Primera hidratación de inputs (después de hidratarFactura)
        hidratarInputsFactura();

        // Render inicial
        render();

        inicializado = true;
    }

    // ------------------------------------------------------------
    // Abrir / cerrar drawer
    // ------------------------------------------------------------
    function abrir() {
        drawer.classList.add("is-open");
        overlay.classList.add("is-open");
        drawer.setAttribute("aria-hidden", "false");
        overlay.setAttribute("aria-hidden", "false");
        document.body.classList.add("drawer-open");

        // Refrescar valores en inputs por si cambiaron fuera
        hidratarInputsFactura();
        render();
    }

    function cerrar() {
        drawer.classList.remove("is-open");
        overlay.classList.remove("is-open");
        drawer.setAttribute("aria-hidden", "true");
        overlay.setAttribute("aria-hidden", "true");
        document.body.classList.remove("drawer-open");
    }

    // ------------------------------------------------------------
    // Reacción a cambios de estado
    // ------------------------------------------------------------
    function onStateChange() {
        render();
    }

    // ------------------------------------------------------------
    // Hidratar inputs de factura desde State
    // ------------------------------------------------------------
    function hidratarInputsFactura() {
        const f = State.getFactura();

        if (inputFacturaNro && document.activeElement !== inputFacturaNro) {
            inputFacturaNro.value = f.nro || "";
        }
        if (inputFecha && document.activeElement !== inputFecha) {
            inputFecha.value = f.fecha || "";
        }
        if (inputFacturador && document.activeElement !== inputFacturador) {
            inputFacturador.value = f.facturador || "";
        }
        if (selectMetodoPago) {
            selectMetodoPago.value = f.metodoPago || "Crédito";
        }
    }

    // ------------------------------------------------------------
    // Render
    // ------------------------------------------------------------
    function render() {
        const carrito = State.getCarrito();
        const totalUnidades = State.getTotalUnidades();
        const total = State.getTotal();

        // Badge del header (siempre visible, incluso con drawer cerrado)
        if (drawerCount) {
            drawerCount.textContent = String(totalUnidades);
        }
        const cartBadge = UI.$("#cartBadge");
        if (cartBadge) {
            cartBadge.textContent = String(totalUnidades);
            cartBadge.hidden = totalUnidades === 0;
        }

        // Estado vacío vs. contenido
        // Se usa hidden + style.display para blindar contra CSS que
        // pudiera estar mostrando/ocultando de forma indebida.
        const vacio = carrito.length === 0;

        if (drawerEmpty) {
            drawerEmpty.hidden = !vacio;
            drawerEmpty.style.display = vacio ? "" : "none";
        }
        if (drawerContent) {
            drawerContent.hidden = vacio;
            drawerContent.style.display = vacio ? "none" : "";
        }

        // Totales en el drawer
        if (drawerTotal) drawerTotal.textContent = UI.money(total);
        if (totalItems) totalItems.textContent = String(totalUnidades);
        if (totalGeneral) totalGeneral.textContent = UI.money(total);

        // Render de la lista (si hay ítems)
        if (!vacio) {
            renderItems(carrito);
        } else {
            // Limpiar la lista para que no queden nodos huérfanos
            if (cartList) cartList.innerHTML = "";
        }

        // Botón Generar PDF: habilitado solo si hay al menos 1 ítem
        if (btnGenerarPDF) {
            btnGenerarPDF.disabled = vacio;
        }
    }

    // ------------------------------------------------------------
    // Render de la lista de ítems
    // ------------------------------------------------------------
    function renderItems(carrito) {
        cartList.innerHTML = "";

        const frag = document.createDocumentFragment();

        carrito.forEach(item => {
            const el = document.createElement("div");
            el.className = "cart-item";
            el.setAttribute("data-id", item.idProducto);

            el.innerHTML = `
        <div class="cart-item__top">
          <span class="cart-item__desc">${UI.escapeHtml(item.descripcion)}</span>
          <button
            type="button"
            class="cart-item__remove"
            aria-label="Eliminar ${UI.escapeHtml(item.descripcion)}"
            title="Eliminar"
            data-action="remove"
          >×</button>
        </div>

        <div class="cart-item__controls">
          <div class="cart-item__field">
            <label class="cart-item__field-label" for="precio-${UI.escapeHtml(item.idProducto)}">Precio</label>
            <input
              type="number"
              id="precio-${UI.escapeHtml(item.idProducto)}"
              class="cart-item__input"
              inputmode="decimal"
              step="0.01"
              min="0"
              value="${item.precio}"
              data-action="precio"
            />
          </div>

          <div class="cart-item__field">
            <label class="cart-item__field-label" for="cantidad-${UI.escapeHtml(item.idProducto)}">Cantidad</label>
            <input
              type="number"
              id="cantidad-${UI.escapeHtml(item.idProducto)}"
              class="cart-item__input cart-item__input--qty"
              inputmode="numeric"
              step="1"
              min="1"
              value="${item.cantidad}"
              data-action="cantidad"
            />
          </div>
        </div>

        <div class="cart-item__subtotal">
          <span class="cart-item__subtotal-label">Subtotal</span>
          <span class="cart-item__subtotal-value">${UI.money(item.precio * item.cantidad)}</span>
        </div>
      `;

            frag.appendChild(el);
        });

        cartList.appendChild(frag);

        // Delegación de eventos para edición y eliminación
        cartList.onclick = onCartListClick;
        cartList.oninput = onCartListInput;
        cartList.onchange = onCartListChange;
    }

    // ------------------------------------------------------------
    // Eventos delegados en la lista de ítems
    // ------------------------------------------------------------
    function onCartListClick(ev) {
        const btn = ev.target.closest("[data-action='remove']");
        if (!btn) return;

        const itemEl = btn.closest(".cart-item");
        if (!itemEl) return;

        const id = itemEl.getAttribute("data-id");
        if (!id) return;

        const ok = State.removeItem(id);
        if (ok) {
            UI.toast("Producto eliminado", "info", 1500);
        }
    }

    function onCartListInput(ev) {
        const input = ev.target.closest(".cart-item__input");
        if (!input) return;

        const itemEl = input.closest(".cart-item");
        if (!itemEl) return;

        const accion = input.getAttribute("data-action");

        if (accion === "precio" || accion === "cantidad") {
            actualizarSubtotalEnVivo(itemEl);
        }
    }

    function onCartListChange(ev) {
        const input = ev.target.closest(".cart-item__input");
        if (!input) return;

        const itemEl = input.closest(".cart-item");
        if (!itemEl) return;

        const id = itemEl.getAttribute("data-id");
        const accion = input.getAttribute("data-action");

        if (accion === "precio") {
            const val = parseFloat(input.value);
            if (!Number.isFinite(val) || val <= 0) {
                UI.toast("El precio debe ser mayor a cero", "error");
                const item = State.getCarrito().find(it => it.idProducto === id);
                if (item) input.value = String(item.precio);
                return;
            }
            const ok = State.updateItem(id, { precio: val });
            if (ok) {
                // Actualizar también el precio persistido para cliente+producto
                const cliente = State.getCliente();
                if (cliente) {
                    Storage.setPrecio(cliente.id, id, val);
                }
            }
        } else if (accion === "cantidad") {
            const val = parseInt(input.value, 10);
            if (!Number.isInteger(val) || val <= 0) {
                UI.toast("La cantidad debe ser un entero mayor a cero", "error");
                const item = State.getCarrito().find(it => it.idProducto === id);
                if (item) input.value = String(item.cantidad);
                return;
            }
            State.updateItem(id, { cantidad: val });
        }
    }

    /**
     * Recalcula el subtotal de una línea mientras se teclea
     * (sin tocar el estado hasta el change/blur).
     */
    function actualizarSubtotalEnVivo(itemEl) {
        const precioInput = itemEl.querySelector("[data-action='precio']");
        const cantidadInput = itemEl.querySelector("[data-action='cantidad']");
        const subtotalEl = itemEl.querySelector(".cart-item__subtotal-value");
        if (!precioInput || !cantidadInput || !subtotalEl) return;

        const p = parseFloat(precioInput.value);
        const q = parseInt(cantidadInput.value, 10);

        const pv = Number.isFinite(p) && p > 0 ? p : 0;
        const qv = Number.isInteger(q) && q > 0 ? q : 0;

        subtotalEl.textContent = UI.money(pv * qv);
    }

    // ------------------------------------------------------------
    // Generar PDF
    // ------------------------------------------------------------
    function onGenerarPDF() {
        // Validaciones finales
        const carrito = State.getCarrito();
        if (carrito.length === 0) {
            UI.toast("Agrega al menos un producto antes de generar", "warning");
            return;
        }

        const f = State.getFactura();
        if (!f.facturador || f.facturador.trim() === "") {
            UI.toast("Falta el nombre de quien factura", "warning");
            inputFacturador.focus();
            return;
        }

        // Persistir metadatos que falten por guardar (por seguridad)
        Storage.setFacturaNro(f.nro);
        Storage.setFacturador(f.facturador);

        // Delegar la generación al módulo PDF
        try {
            const snapshot = State.getSnapshot();
            const doc = PDF.generar(snapshot);
            PDF.mostrarPreview(doc, snapshot);
        } catch (err) {
            console.error("[carrito] Error al generar PDF:", err);
            UI.toast("No se pudo generar el PDF", "error");
        }
    }

    // ------------------------------------------------------------
    // API pública
    // ------------------------------------------------------------
    return {
        init,
        abrir,
        cerrar,
        render
    };

})();