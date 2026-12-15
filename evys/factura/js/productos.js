/* ============================================================
   productos.js
   Paso 2: selección de productos y modal de precio/cantidad.
     - Render inicial de todos los productos
     - Búsqueda en tiempo real (debounce)
     - Al tocar un producto:
         * Abre modal con precio precargado (si existe para ese
           cliente) y cantidad = 1
         * Valida precio > 0 y cantidad entera > 0
         * Calcula subtotal en vivo
         * Al confirmar: aplica reglas del negocio (State.addItem),
           guarda precio en localStorage y muestra toast
     - Muestra el "último precio" bajo cada producto si existe
   ============================================================ */

const Productos = (function () {

    // Referencias DOM
    let inputBusqueda;
    let listaContenedor;

    // Modal
    let modalOverlay;
    let modalTitulo;
    let modalDesc;
    let inputPrecio;
    let inputCantidad;
    let modalSubtotal;
    let btnCancelar;
    let btnAgregar;

    // Producto actualmente en edición en el modal
    let productoActual = null;

    // Estado de búsqueda
    let terminoActual = "";

    // ------------------------------------------------------------
    // Init
    // ------------------------------------------------------------
    function init() {
        inputBusqueda = UI.$("#searchProducto");
        listaContenedor = UI.$("#listaProductos");

        modalOverlay = UI.$("#modalPrecioOverlay");
        modalTitulo = UI.$("#modalPrecioTitulo");
        modalDesc = UI.$("#modalPrecioDesc");
        inputPrecio = UI.$("#inputPrecioUnit");
        inputCantidad = UI.$("#inputCantidad");
        modalSubtotal = UI.$("#modalSubtotal");
        btnCancelar = UI.$("#btnModalCancelar");
        btnAgregar = UI.$("#btnModalAgregar");

        if (!inputBusqueda || !listaContenedor || !modalOverlay) {
            console.warn("[productos] Elementos DOM no encontrados");
            return;
        }

        // Búsqueda con debounce
        const onBuscar = UI.debounce(() => {
            terminoActual = inputBusqueda.value;
            render();
        }, 200);
        inputBusqueda.addEventListener("input", onBuscar);

        // Enter: abre el primer producto visible
        inputBusqueda.addEventListener("keydown", (ev) => {
            if (ev.key === "Enter") {
                ev.preventDefault();
                const primero = listaContenedor.querySelector(".list-item");
                if (primero) primero.click();
            }
        });

        // Eventos del modal
        btnCancelar.addEventListener("click", cerrarModal);
        btnAgregar.addEventListener("click", onConfirmarModal);

        // Cierre al hacer click en el overlay (fuera del card)
        modalOverlay.addEventListener("click", (ev) => {
            if (ev.target === modalOverlay) cerrarModal();
        });

        // Escape cierra el modal
        document.addEventListener("keydown", (ev) => {
            if (ev.key === "Escape" && !modalOverlay.hidden) {
                ev.preventDefault();
                cerrarModal();
            }
        });

        // Subtotales en vivo al editar precio o cantidad
        inputPrecio.addEventListener("input", actualizarSubtotalModal);
        inputCantidad.addEventListener("input", actualizarSubtotalModal);

        // Enter dentro de los inputs del modal = confirmar
        [inputPrecio, inputCantidad].forEach(inp => {
            inp.addEventListener("keydown", (ev) => {
                if (ev.key === "Enter") {
                    ev.preventDefault();
                    onConfirmarModal();
                }
            });
        });

        render();
    }

    // ------------------------------------------------------------
    // Render de la lista
    // ------------------------------------------------------------
    function render() {
        const filtrados = UI.filtrar(
            PRODUCTOS,
            terminoActual,
            (p) => p.descripcion
        );

        UI.renderListaProductos(
            filtrados,
            listaContenedor,
            onSeleccionarProducto,
            getPrecioSugeridoParaClienteActual
        );
    }

    /**
     * Devuelve el precio guardado para el cliente actual + producto,
     * o null si no existe. Se pasa a UI.renderListaProductos para
     * mostrar "Último precio: ₡1,500.00" bajo cada producto.
     */
    function getPrecioSugeridoParaClienteActual(producto) {
        const cliente = State.getCliente();
        if (!cliente) return null;
        return Storage.getPrecio(cliente.id, producto.id);
    }

    // ------------------------------------------------------------
    // Selección de producto → abre modal
    // ------------------------------------------------------------
    function onSeleccionarProducto(producto) {
        const cliente = State.getCliente();
        if (!cliente) {
            UI.toast("Primero selecciona un cliente", "warning");
            return;
        }

        productoActual = producto;

        // Rellenar modal
        modalDesc.textContent = producto.descripcion;

        // Precargar precio si existe para este cliente+producto
        const precioGuardado = Storage.getPrecio(cliente.id, producto.id);
        inputPrecio.value = (precioGuardado !== null && precioGuardado !== undefined)
            ? String(precioGuardado)
            : "";

        // Cantidad por defecto
        inputCantidad.value = "1";

        // Título del modal: distinguir "Agregar" vs "Editar" (si ya está en carrito)
        const existenteEnCarrito = State.getCarrito().find(
            it => it.idProducto === producto.id
        );
        if (existenteEnCarrito) {
            modalTitulo.textContent = "Editar producto";
            // Precargar cantidad actual
            inputCantidad.value = String(existenteEnCarrito.cantidad);
        } else {
            modalTitulo.textContent = "Agregar producto";
        }

        actualizarSubtotalModal();

        UI.abrirModal(modalOverlay);

        // Foco en el precio si está vacío, o en cantidad si el precio ya está
        setTimeout(() => {
            if (!inputPrecio.value) {
                inputPrecio.focus();
            } else {
                inputPrecio.select();
            }
        }, 50);
    }

    // ------------------------------------------------------------
    // Subtotal en vivo dentro del modal
    // ------------------------------------------------------------
    function actualizarSubtotalModal() {
        const precio = parseFloat(inputPrecio.value);
        const cantidad = parseInt(inputCantidad.value, 10);

        const p = Number.isFinite(precio) && precio > 0 ? precio : 0;
        const q = Number.isFinite(cantidad) && cantidad > 0 ? cantidad : 0;

        modalSubtotal.textContent = UI.money(p * q);
    }

    // ------------------------------------------------------------
    // Confirmar modal → agregar al carrito
    // ------------------------------------------------------------
    function onConfirmarModal() {
        if (!productoActual) {
            cerrarModal();
            return;
        }

        const cliente = State.getCliente();
        if (!cliente) {
            UI.toast("Primero selecciona un cliente", "warning");
            return;
        }

        const precio = parseFloat(inputPrecio.value);
        const cantidad = parseInt(inputCantidad.value, 10);

        // Validaciones
        if (!Number.isFinite(precio) || precio <= 0) {
            UI.toast("El precio debe ser mayor a cero", "error");
            inputPrecio.focus();
            return;
        }
        if (!Number.isInteger(cantidad) || cantidad <= 0) {
            UI.toast("La cantidad debe ser un entero mayor a cero", "error");
            inputCantidad.focus();
            return;
        }

        // Reglas del negocio (State.addItem maneja duplicados por precio)
        const res = State.addItem(productoActual.id, precio, cantidad);

        if (!res.ok) {
            UI.toast(res.motivo || "No se pudo agregar el producto", "error");
            return;
        }

        // Guardar precio para este cliente+producto (persistencia)
        Storage.setPrecio(cliente.id, productoActual.id, precio);

        // Feedback
        UI.toast(
            `${productoActual.descripcion} × ${cantidad} agregado`,
            "success",
            1800
        );

        cerrarModal();

        // Re-render para actualizar "último precio" en la lista
        render();
    }

    // ------------------------------------------------------------
    // Cerrar modal
    // ------------------------------------------------------------
    function cerrarModal() {
        UI.cerrarModal(modalOverlay);
        productoActual = null;
    }

    // ------------------------------------------------------------
    // API pública
    // ------------------------------------------------------------
    return {
        init,
        render
    };

})();