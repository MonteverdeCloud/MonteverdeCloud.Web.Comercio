/* ============================================================
   storage.js
   Wrapper de localStorage para:
     - Precios por cliente + producto
     - Nombre del facturador (último usado)
     - Último número de factura usado
   Todas las funciones devuelven valores seguros (nunca lanzan
   excepción al llamador) y manejan el caso de localStorage
   deshabilitado (modo incógnito, cuota llena, etc.).
   ============================================================ */

const Storage = (function () {

    // ------------------------------------------------------------
    // Claves de localStorage
    // ------------------------------------------------------------
    const KEYS = {
        PRECIOS: "evys_precios",          // { "C001|P005": 1500, ... }
        FACTURADOR: "evys_facturador",       // "Nombre"
        FACTURA_NRO: "evys_factura_nro"       // "001" (último usado, texto libre)
    };

    // ------------------------------------------------------------
    // Detección de disponibilidad de localStorage
    // ------------------------------------------------------------
    let disponible = false;
    try {
        const testKey = "__evys_test__";
        window.localStorage.setItem(testKey, "1");
        window.localStorage.removeItem(testKey);
        disponible = true;
    } catch (e) {
        disponible = false;
    }

    // ------------------------------------------------------------
    // Helpers internos
    // ------------------------------------------------------------
    function _getRaw(key) {
        if (!disponible) return null;
        try {
            return window.localStorage.getItem(key);
        } catch (e) {
            return null;
        }
    }

    function _setRaw(key, value) {
        if (!disponible) return false;
        try {
            window.localStorage.setItem(key, value);
            return true;
        } catch (e) {
            // Cuota llena u otro error: no interrumpir la app
            console.warn("[storage] No se pudo guardar:", key, e);
            return false;
        }
    }

    function _getJSON(key, fallback) {
        const raw = _getRaw(key);
        if (raw === null) return fallback;
        try {
            return JSON.parse(raw);
        } catch (e) {
            // Datos corruptos: devolvemos fallback sin romper
            console.warn("[storage] JSON corrupto en", key, "→ usando fallback");
            return fallback;
        }
    }

    function _setJSON(key, obj) {
        try {
            return _setRaw(key, JSON.stringify(obj));
        } catch (e) {
            return false;
        }
    }

    // ------------------------------------------------------------
    // PRECIOS por cliente + producto
    // Estructura: { "C001|P005": 1500, "C001|P010": 2500, ... }
    // ------------------------------------------------------------

    function _clavePrecio(idCliente, idProducto) {
        return idCliente + "|" + idProducto;
    }

    /**
     * Devuelve el precio guardado para (cliente, producto) o null si no existe.
     * @param {string} idCliente
     * @param {string} idProducto
     * @returns {number|null}
     */
    function getPrecio(idCliente, idProducto) {
        if (!idCliente || !idProducto) return null;
        const mapa = _getJSON(KEYS.PRECIOS, {});
        const clave = _clavePrecio(idCliente, idProducto);
        if (Object.prototype.hasOwnProperty.call(mapa, clave)) {
            const valor = Number(mapa[clave]);
            return Number.isFinite(valor) ? valor : null;
        }
        return null;
    }

    /**
     * Guarda el precio para (cliente, producto).
     * @param {string} idCliente
     * @param {string} idProducto
     * @param {number} precio
     * @returns {boolean}
     */
    function setPrecio(idCliente, idProducto, precio) {
        if (!idCliente || !idProducto) return false;
        const n = Number(precio);
        if (!Number.isFinite(n) || n < 0) return false;

        const mapa = _getJSON(KEYS.PRECIOS, {});
        mapa[_clavePrecio(idCliente, idProducto)] = n;
        return _setJSON(KEYS.PRECIOS, mapa);
    }

    /**
     * Devuelve una copia del mapa completo de precios (útil para debugging).
     */
    function getAllPrecios() {
        return _getJSON(KEYS.PRECIOS, {});
    }

    // ------------------------------------------------------------
    // FACTURADOR (último nombre usado)
    // ------------------------------------------------------------

    function getFacturador() {
        const raw = _getRaw(KEYS.FACTURADOR);
        return raw !== null ? raw : "";
    }

    function setFacturador(nombre) {
        return _setRaw(KEYS.FACTURADOR, String(nombre || "").trim());
    }

    // ------------------------------------------------------------
    // NÚMERO DE FACTURA (último usado, texto libre)
    // ------------------------------------------------------------

    function getFacturaNro() {
        const raw = _getRaw(KEYS.FACTURA_NRO);
        return raw !== null ? raw : "";
    }

    function setFacturaNro(nro) {
        return _setRaw(KEYS.FACTURA_NRO, String(nro || "").trim());
    }

    // ------------------------------------------------------------
    // Diagnóstico / utilidades
    // ------------------------------------------------------------

    function isDisponible() {
        return disponible;
    }

    /**
     * Borra TODAS las claves de la app (útil para testing o "reset").
     */
    function limpiarTodo() {
        if (!disponible) return false;
        try {
            Object.values(KEYS).forEach(k => window.localStorage.removeItem(k));
            return true;
        } catch (e) {
            return false;
        }
    }

    // ------------------------------------------------------------
    // API pública
    // ------------------------------------------------------------
    return {
        // precios
        getPrecio,
        setPrecio,
        getAllPrecios,
        // facturador
        getFacturador,
        setFacturador,
        // número de factura
        getFacturaNro,
        setFacturaNro,
        // utilidades
        isDisponible,
        limpiarTodo,
        // exponer claves para debugging
        KEYS
    };

})();