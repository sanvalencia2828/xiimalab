# Panel financiero y de pools

Aplicación web sin dependencias ni servidor (HTML y JavaScript):

- **Mis gastos del mes:** casillas de pagado y copia de los gastos fijos al mes siguiente. Mirar un mes no lo guarda; se guarda al editar un gasto.
- **Seguimiento:** posición SOL/PUMP en Raydium, con aviso de ganancia, alertas de rango y registro diario. El precio se escribe como SOL por PUMP o PUMP por SOL, o se trae con "Actualizar precio" (API pública de Raydium; si falla, se escribe a mano). Calcula el valor y la composición con las cantidades de SOL y PUMP de la posición, el precio al anotarlas y el rango; si faltan, los aproxima con lo depositado. Los compara con haber guardado los tokens.
- **Valor en riesgo (VaR):** histórico y adaptativo, con precios de SOL y PUMP (CoinGecko, al 25/12/2026), TAO (CoinGecko, al 27/12/2026) y SPCX (cierres de Nasdaq en Yahoo Finance, del 12/06/2026 al 24/12/2026; poca historia, resultado poco fiable). El monto del pool sale del Seguimiento.
- **Escenarios de DCA** en SOL y PUMP.
- **Comparar protocolos:** Raydium (TAO/USDC) frente a Uniswap (ETH/TAO). El APR inicial de Raydium, los precios y los rangos sugeridos son del 26/12/2026. El APR de Uniswap lo escribe el usuario.
- **Tu posición:** punto de equilibrio, plan de control, variación del precio, gastos y ganancia neta.
- **Comparar pools de Raydium:** dos pools frente a frente (VS) y todos con tu capital.

## Uso

Abre `index.html` en el navegador (necesita `var.js` en la misma carpeta). Para servirlo localmente: `python3 -m http.server`.

Los datos se guardan en el `localStorage` de cada navegador; si borras los datos del sitio, se pierden. Las pestañas abiertas se actualizan entre sí, y aparece un aviso si no se pudo guardar. Los datos de los pools (25/12/2026) no se actualizan solos: se editan en pantalla.

No es asesoría de inversión.

Los montos que aparecen al abrir la página son ejemplos, no datos reales.
