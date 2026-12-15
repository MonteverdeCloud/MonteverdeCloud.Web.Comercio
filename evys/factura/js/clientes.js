/* ============================================================
   clientes.js
   Paso 1: selección de cliente.
     - Render inicial de todos los clientes
     - Búsqueda en tiempo real (debounce) por nombre, teléfono
       y dirección
     - Al seleccionar un cliente:
         * Guarda en State
         * Si había carrito y el cliente cambia, State lo vacía
           y aquí se avisa con un toast
         * Actualiza el contexto visible en paso 2
         * Habilita "Continuar"
   ============================================================ */

const Clientes = (function () {

    // Referencias DOM
    let inputBusqueda;
    let listaContenedor;
    let terminoActual = "";

    // ------------------------------------------------------------
    // Init
    // ------------------------------------------------------------
    function init() {
        inputBusqueda = UI.$("#searchCliente");
        listaContenedor = UI.$("#listaClientes");

        if (!inputBusqueda || !listaContenedor) {
            console.warn("[clientes] Elementos DOM no encontrados");
            return;
        }

        const onBuscar = UI.debounce(() => {
            terminoActual = inputBusqueda.value;
            render();
        }, 200);

        inputBusqueda.addEventListener("input", onBuscar);

        inputBusqueda.addEventListener("keydown", (ev) => {
            if (ev.key === "Enter") {
                ev.preventDefault();
                const primero = listaContenedor.querySelector(".list-item");
                if (primero) primero.click();
            }
        });

        render();
    }

    // ------------------------------------------------------------
    // Render
    // ------------------------------------------------------------
    function render() {
        const filtrados = UI.filtrar(
            CLIENTES,
            terminoActual,
            (c) => `${c.nombre} ${c.telefono} ${c.direccion}`
        );

        UI.renderListaClientes(filtrados, listaContenedor, onSeleccionar);
    }

    // ------------------------------------------------------------
    // Selección
    // ------------------------------------------------------------
    function onSeleccionar(cliente) {
        const res = State.setCliente(cliente.id);

        if (!res.ok) {
            UI.toast("No se pudo seleccionar el cliente", "error");
            return;
        }

        if (res.carritoLimpiado) {
            UI.toast(
                "Se vació el carrito porque cambiaste de cliente",
                "warning",
                3000
            );
        }

        // Actualizar contexto visible en paso 2
        actualizarContextos(cliente);

        // Limpiar búsqueda
        terminoActual = "";
        if (inputBusqueda) inputBusqueda.value = "";

        UI.toast(`Cliente: ${cliente.nombre}`, "success", 1800);

        // Avanzar al paso 2
        State.setPaso(2);
    }

    // ------------------------------------------------------------
    // Contexto (nombre del cliente en paso 2)
    // ------------------------------------------------------------
    function actualizarContextos(cliente) {
        if (!cliente) return;

        const el2 = UI.$("#contextoClienteNombre");
        if (el2) el2.textContent = cliente.nombre;

        const ctx2 = UI.$("#contextoClientePaso2");
        if (ctx2) ctx2.hidden = false;
    }

    // ------------------------------------------------------------
    // API pública
    // ------------------------------------------------------------
    return {
        init,
        render,
        actualizarContextos
    };

})();