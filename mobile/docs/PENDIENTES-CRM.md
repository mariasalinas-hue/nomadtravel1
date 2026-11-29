# Cambios pendientes en el CRM de escritorio (rama `main`)

Decisiones de la dueña del proyecto que **ya se aplicaron en Nomad App** y deben aplicarse también en el CRM
de escritorio para que ambos cuadren. Desde la rama de la app no se modifica `main`; estos cambios se hacen
en una sesión del CRM.

## 1. Quitar el cargo de YTC ($5 USD por pasajero) — decidido el 29 nov 2026
> "Ya no se usa, hay que quitar esa regla de poner 5 más al pagarlo con YTC Montecito."

Archivo: `src/components/soldtrips/ServiceForm.jsx`

| Línea (aprox.) | Hoy | Cambiar a |
|---|---|---|
| 447 | `const ytcFee = (formData.service_type === 'vuelo' && formData.flight_consolidator === 'ytc') ? (parseInt(formData.passengers) \|\| 0) * 5 : 0;` | `const ytcFee = 0; // regla de YTC eliminada` |
| 366–371 | al editar resta `metadata.ytc_fee` al precio mostrado | mostrar el precio guardado completo: `total_price: service.total_price \|\| service.price \|\| 0` (así los vuelos viejos que sí incluían el cargo no pierden ese monto al editarse) |
| 1868–1870 | aviso "💡 +$X fee YTC … se suma automáticamente al guardar" | eliminar el aviso |

Notas:
- El consolidador "YTC" para vuelos con Montecito se sigue guardando como dato (`metadata.flight_consolidator`); solo deja de afectar el precio.
- No se modifican servicios existentes en la base: los vuelos ya guardados con el cargo conservan su precio.
- Nomad App ya funciona así (`mobile/src/shared/logic/services.js` → `computeYtcFee` siempre 0).
- Verificación de la app: vuelo con Montecito, 3 pasajeros y $1,000 se guarda en $1,000, aun cambiando la agencia a Nomad y de regreso.
