# öken

ERP e inteligencia financiera para un negocio pequeño: punto de venta, pedidos y entregas, inventario, clientes, proveedores, marketing y balance. Aplicación web de una sola página para PC y teléfono.

- **PC:** todas las áreas del negocio.
- **Teléfono** (solo tienda general, `js/movil.js`): Resumen, Vender, Agenda, Inventario y Gasto. Se instala desde el navegador con «Añadir a pantalla de inicio».

## Estructura

| Carpeta o archivo | Contenido |
|---|---|
| `index.html` | La aplicación |
| `entrar.html` | Inicio de sesión |
| `js/` | Módulos de cada área |
| `manifest.webmanifest` | Instalación en el teléfono |
| `css/` | Estilos |
| `img/` | Logo, iconos de la app e imágenes de las facturas |
| `inteligencia/` | Motor de sugerencias |
| `nube/` | Cuenta, sesión y sincronización |
| `vendor/`, `fonts/` | Librerías y tipografías, con sus licencias |
| `pruebas/` | Pruebas de cálculos |
| `herramientas/` | Configuración para generar `css/tailwind.css` |

GitHub Pages sirve la rama `main` tal como está. Solo hay un archivo generado, `css/tailwind.css`: si se usa una clase nueva de Tailwind, hay que volver a generarlo.

```bash
npx tailwindcss@3.4.17 -c herramientas/tailwind.config.js -o css/tailwind.css --minify
```

## Pruebas

Desde la raíz del repositorio:

```bash
for t in pruebas/*.cjs; do node "$t" || break; done
```

## Reglas de cálculo

- Un pedido agendado cuenta como ingreso, costo y cobro solo cuando se marca **Entregada**, con la fecha de entrega.
- **Costos y gastos** es el costo de lo vendido más los gastos operativos y las pérdidas. **Egresos** es el dinero pagado, incluidas las compras de inventario.
- La mercancía dada de baja cuenta como gasto.
- La depreciación baja el valor del activo y no cuenta como gasto.
- Las comparaciones contra el mes anterior usan el día comparable (−28 días) cuando cae dentro de ese mes, y el día calendario cuando no.

Algunas reglas cambian en la plantilla de licorería.
