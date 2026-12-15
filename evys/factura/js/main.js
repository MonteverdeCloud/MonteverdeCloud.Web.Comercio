/* ============================================================
   main.js
   Orquestador principal:
     - Inicializa todos los módulos en orden
     - Maneja la navegación entre los 2 pasos del wizard
     - Actualiza el indicador de pasos (activo/completado/bloqueado)
     - En paso 2, "Continuar" se transforma en "Abrir carrito y generar PDF"
     - Muestra/oculta paneles con hidden
     - Sincroniza contexto (nombre cliente) en paso 2
     - Detecta localStorage no disponible y avisa al usuario
   ============================================================ */

const Main = (function () {

    // Referencias DOM
    let btnAtras, btnSiguiente;
    let pasoIndicadores; // NodeList de .wizard-step
    let paneles;         // NodeList de .wizard-panel

    // ------------------------------------------------------------
    // Init
    // ------------------------------------------------------------
    function init() {
        btnAtras = UI.$("#btnAtras");
        btnSiguiente = UI.$("#btnSiguiente");
        pasoIndicadores = UI.$$(".wizard-step");
        paneles = UI.$$(".wizard-panel");

        if (!btnAtras || !btnSiguiente) {
            console.error("[main] Botones de navegación no encontrados");
            return;
        }

        if (!Storage.isDisponible()) {
            UI.toast(
                "Este navegador no permite guardar datos. Los precios no se recordarán entre sesiones.",
                "warning",
                5000
            );
        }

        // Inicializar módulos (el orden importa)
        Clientes.init();
        Productos.init();
        Carrito.init();
        Share.init();

        // Eventos de navegación
        btnAtras.addEventListener("click", onAtras);
        btnSiguiente.addEventListener("click", onSiguiente);

        // Click en indicador de paso completado o activo → saltar a ese paso
        pasoIndicadores.forEach(el => {
            el.addEventListener("click", () => {
                const paso = Number(el.getAttribute("data-step"));
                if (el.classList.contains("wizard-step--done") ||
                    el.classList.contains("wizard-step--active")) {
                    State.setPaso(paso);
                }
            });
        });

        State.subscribe(onStateChange);
        renderWizard();
    }

    // ------------------------------------------------------------
    // Navegación
    // ------------------------------------------------------------
    function onAtras() {
        const paso = State.getPaso();
        if (paso <= 1) return;
        State.setPaso(paso - 1);
    }

    function onSiguiente() {
        const paso = State.getPaso();

        // En paso 2 el botón "Continuar" se comporta como
        // "Abrir carrito y generar PDF"
        if (paso === 2) {
            if (State.getCarrito().length === 0) {
                UI.toast("Agrega al menos un producto antes de abrir el carrito", "warning");
                return;
            }
            Carrito.abrir();
            return;
        }

        // Paso 1 → Paso 2
        if (!State.puedeAvanzar()) {
            mostrarMotivoBloqueo(paso);
            return;
        }

        State.setPaso(paso + 1);
    }

    /**
     * Mensaje contextual de por qué no puede avanzar.
     */
    function mostrarMotivoBloqueo(paso) {
        switch (paso) {
            case 1:
                UI.toast("Selecciona un cliente para continuar", "warning");
                break;
            case 2:
                UI.toast("Agrega al menos un producto antes de abrir el carrito", "warning");
                break;
        }
    }

    // ------------------------------------------------------------
    // Reacción a cambios de estado
    // ------------------------------------------------------------
    function onStateChange() {
        renderWizard();

        // Si el cliente cambió y estamos en paso 2, refrescar la lista
        // de productos para actualizar los "últimos precios" mostrados
        if (State.getPaso() === 2) {
            Productos.render();
        }
    }

    // ------------------------------------------------------------
    // Render del wizard
    // ------------------------------------------------------------
    function renderWizard() {
        const pasoActual = State.getPaso();

        // 1) Paneles: mostrar solo el del paso actual
        paneles.forEach(panel => {
            const p = Number(panel.getAttribute("data-step"));
            panel.hidden = (p !== pasoActual);
        });

        // 2) Indicadores: clases según estado
        pasoIndicadores.forEach(el => {
            const p = Number(el.getAttribute("data-step"));
            el.classList.remove(
                "wizard-step--active",
                "wizard-step--done",
                "wizard-step--locked"
            );

            if (p === pasoActual) {
                el.classList.add("wizard-step--active");
            } else if (p < pasoActual) {
                el.classList.add("wizard-step--done");
            } else {
                el.classList.add("wizard-step--locked");
            }
        });

        // 3) Botones de navegación
        btnAtras.disabled = (pasoActual <= 1);

        // "Continuar" (o su equivalente) siempre visible, pero con
        // comportamiento y habilitación según el paso.
        btnSiguiente.hidden = false;

        if (pasoActual === 1) {
            btnSiguiente.textContent = "Continuar →";
            btnSiguiente.disabled = !State.puedeAvanzar();
        } else if (pasoActual === 2) {
            btnSiguiente.textContent = "Abrir carrito y generar PDF";
            btnSiguiente.disabled = State.getCarrito().length === 0;
        }

        // 4) Contexto (nombre cliente en paso 2)
        actualizarContextos();
    }

    // ------------------------------------------------------------
    // Contexto visible en paso 2
    // ------------------------------------------------------------
    function actualizarContextos() {
        const cliente = State.getCliente();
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
        init
    };

})();

// ------------------------------------------------------------
// Bootstrap
// ------------------------------------------------------------
document.addEventListener("DOMContentLoaded", () => {
    try {
        Main.init();
    } catch (err) {
        console.error("[main] Error en inicialización:", err);
        const app = document.querySelector(".app-main");
        if (app) {
            const errDiv = document.createElement("div");
            errDiv.className = "wizard-empty";
            errDiv.innerHTML = `
        <span class="wizard-empty__icon">⚠️</span>
        <span class="wizard-empty__title">Error al cargar la aplicación</span>
        <span class="wizard-empty__hint">Recarga la página. Si persiste, avisa al administrador.</span>
      `;
            app.prepend(errDiv);
        }
    }
});