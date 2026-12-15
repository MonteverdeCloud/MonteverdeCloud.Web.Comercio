/* ============================================================
   state.js
   Estado en memoria de la aplicación:
     - Paso actual del wizard (1-2)
     - Cliente seleccionado
     - Carrito de ítems
     - Metadatos de la factura (nro, fecha, facturador, método)
   Los precios SÍ se persisten (en storage.js). El carrito NO.
   Este archivo no toca el DOM ni localStorage directamente.
   ============================================================ */

const State = (function () {

    // ------------------------------------------------------------
    // Estructura interna
    // ------------------------------------------------------------
    const _state = {
        paso: 1,                 // 1..2
        cliente: null,           // objeto cliente o null
        carrito: [],             // [{ idProducto, descripcion, precio, cantidad }]
        factura: {
            nro: "",               // texto libre
            fecha: "",             // "YYYY-MM-DD"
            facturador: "",        // nombre
            metodoPago: "Crédito"  // "Crédito" | "Contado"
        }
    };

    // ------------------------------------------------------------
    // Suscriptores
    // ------------------------------------------------------------
    const _listeners = new Set();

    function _notify() {
        _listeners.forEach(fn => {
            try { fn(); } catch (e) { console.error("[state] listener error:", e); }
        });
    }

    function subscribe(fn) {
        if (typeof fn === "function") _listeners.add(fn);
        return () => _listeners.delete(fn);
    }

    // ------------------------------------------------------------
    // Helpers internos
    // ------------------------------------------------------------
    function _findCliente(id) {
        return CLIENTES.find(c => c.id === id) || null;
    }

    function _findProducto(id) {
        return PRODUCTOS.find(p => p.id === id) || null;
    }

    function _round2(n) {
        return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
    }

    // ------------------------------------------------------------
    // Paso del wizard
    // ------------------------------------------------------------
    function getPaso() {
        return _state.paso;
    }

    function setPaso(n) {
        const p = Number(n);
        if (!Number.isInteger(p) || p < 1 || p > 2) return;
        if (p === _state.paso) return;
        _state.paso = p;
        _notify();
    }

    // ------------------------------------------------------------
    // Cliente
    // ------------------------------------------------------------
    function getCliente() {
        return _state.cliente;
    }

    /**
     * Selecciona (o cambia) el cliente.
     * Si cambia y había ítems en el carrito, el carrito se VACÍA
     * (los precios son por cliente+producto).
     */
    function setCliente(idCliente) {
        const c = _findCliente(idCliente);
        if (!c) {
            return { ok: false, cambioCliente: false, carritoLimpiado: false };
        }

        const clienteAnterior = _state.cliente;
        const cambioCliente = !clienteAnterior || clienteAnterior.id !== c.id;

        let carritoLimpiado = false;

        if (cambioCliente && _state.carrito.length > 0) {
            _state.carrito = [];
            carritoLimpiado = true;
        }

        _state.cliente = c;
        _notify();

        return { ok: true, cambioCliente, carritoLimpiado };
    }

    function clearCliente() {
        _state.cliente = null;
        _notify();
    }

    // ------------------------------------------------------------
    // Carrito
    // ------------------------------------------------------------
    function addItem(idProducto, precio, cantidad) {
        const producto = _findProducto(idProducto);
        if (!producto) return { ok: false, motivo: "Producto no encontrado" };

        const p = Number(precio);
        const q = Number(cantidad);

        if (!Number.isFinite(p) || p <= 0) {
            return { ok: false, motivo: "El precio debe ser mayor a cero" };
        }
        if (!Number.isInteger(q) || q <= 0) {
            return { ok: false, motivo: "La cantidad debe ser un entero mayor a cero" };
        }

        const existente = _state.carrito.find(it => it.idProducto === idProducto);

        if (existente) {
            if (_round2(existente.precio) === _round2(p)) {
                existente.cantidad += q;
            } else {
                return {
                    ok: false,
                    motivo: "Ya existe este producto con otro precio. Edítalo en el carrito."
                };
            }
        } else {
            _state.carrito.push({
                idProducto: producto.id,
                descripcion: producto.descripcion,
                precio: _round2(p),
                cantidad: q
            });
        }

        _notify();
        return { ok: true };
    }

    function updateItem(idProducto, { precio, cantidad }) {
        const it = _state.carrito.find(x => x.idProducto === idProducto);
        if (!it) return false;

        if (precio !== undefined) {
            const p = Number(precio);
            if (!Number.isFinite(p) || p <= 0) return false;
            it.precio = _round2(p);
        }

        if (cantidad !== undefined) {
            const q = Number(cantidad);
            if (!Number.isInteger(q) || q <= 0) return false;
            it.cantidad = q;
        }

        _notify();
        return true;
    }

    function removeItem(idProducto) {
        const idx = _state.carrito.findIndex(x => x.idProducto === idProducto);
        if (idx === -1) return false;
        _state.carrito.splice(idx, 1);
        _notify();
        return true;
    }

    function getCarrito() {
        return _state.carrito;
    }

    function clearCarrito() {
        _state.carrito = [];
        _notify();
    }

    function getTotalUnidades() {
        return _state.carrito.reduce((acc, it) => acc + it.cantidad, 0);
    }

    function getTotalLineas() {
        return _state.carrito.length;
    }

    function getTotal() {
        return _round2(
            _state.carrito.reduce((acc, it) => acc + (it.precio * it.cantidad), 0)
        );
    }

    // ------------------------------------------------------------
    // Metadatos de factura
    // ------------------------------------------------------------
    function getFactura() {
        return _state.factura;
    }

    function setFacturaNro(nro) {
        _state.factura.nro = String(nro || "").trim();
        _notify();
    }

    function setFacturaFecha(fecha) {
        _state.factura.fecha = String(fecha || "").trim();
        _notify();
    }

    function setFacturaFacturador(nombre) {
        _state.factura.facturador = String(nombre || "").trim();
        _notify();
    }

    function setFacturaMetodoPago(metodo) {
        const permitidos = ["Crédito", "Contado"];
        if (!permitidos.includes(metodo)) return false;
        _state.factura.metodoPago = metodo;
        _notify();
        return true;
    }

    function hidratarFacturaDesdeStorage() {
        _state.factura.nro = Storage.getFacturaNro() || "";
        _state.factura.facturador = Storage.getFacturador() || "";
        _state.factura.fecha = _hoyISO();
        _state.factura.metodoPago = "Crédito";
        _notify();
    }

    function _hoyISO() {
        const d = new Date();
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, "0");
        const dd = String(d.getDate()).padStart(2, "0");
        return `${y}-${m}-${dd}`;
    }

    // ------------------------------------------------------------
    // Validaciones
    // ------------------------------------------------------------
    /**
     * ¿Puede avanzar del paso actual al siguiente?
     *  - Paso 1 → 2: requiere cliente seleccionado.
     *  - Paso 2: último paso (el flujo continúa abriendo el carrito).
     */
    function puedeAvanzar() {
        switch (_state.paso) {
            case 1:
                return !!_state.cliente;
            case 2:
                return false;
            default:
                return false;
        }
    }

    // ------------------------------------------------------------
    // Snapshot para el PDF / preview
    // ------------------------------------------------------------
    function getSnapshot() {
        return {
            emisor: EMISOR,
            cliente: _state.cliente,
            carrito: _state.carrito.map(it => ({ ...it })),
            factura: { ..._state.factura },
            total: getTotal(),
            totalUnidades: getTotalUnidades()
        };
    }

    // ------------------------------------------------------------
    // API pública
    // ------------------------------------------------------------
    return {
        subscribe,
        // paso
        getPaso,
        setPaso,
        // cliente
        getCliente,
        setCliente,
        clearCliente,
        // carrito
        addItem,
        updateItem,
        removeItem,
        getCarrito,
        clearCarrito,
        getTotalUnidades,
        getTotalLineas,
        getTotal,
        // factura
        getFactura,
        setFacturaNro,
        setFacturaFecha,
        setFacturaFacturador,
        setFacturaMetodoPago,
        hidratarFacturaDesdeStorage,
        // validaciones
        puedeAvanzar,
        // snapshot
        getSnapshot,
        // utilidad fecha
        hoyISO: _hoyISO
    };

})();