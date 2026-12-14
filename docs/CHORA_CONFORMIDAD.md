# Öken 22.1 · conformidad con la estructura Chora

Validación de Öken frente al documento «Estructura Empresarial para Diversificación de Ingresos:
Proyecto Chora», y correcciones aplicadas.

## Niveles

| Nivel Chora | En Öken | Estado |
| --- | --- | --- |
| 1. Empresa (Chora) | Grupo · Visión global y consolidado | Cumple |
| 2. Macro-categoría | Macronicho (en la búsqueda también responde a «macro-categoría») | Cumple |
| 3. Nicho | Nicho, dentro de su macronicho | Cumple |
| 4. Subnicho | **Subnicho** (antes «Especialización» en las vistas) | Corregido |
| 5. Producto | Producto previsto, ligado a empresa y subnicho del mismo nicho | Cumple, con necesidad y experiencia emocional (nuevo) |

Reglas de integridad: un subnicho debe pertenecer al nicho elegido, y un producto debe estar en un
subnicho del nicho de su empresa.

## Objetivos y beneficios

| Objetivo / beneficio | Dónde |
| --- | --- |
| Empresas autónomas e interconectadas | Una base de datos por empresa y un consolidado del grupo |
| Recursos compartidos (marketing, logística, tecnología) | Arquitectura › Relaciones entre empresas |
| Soporte estratégico y financiero | Analítica avanzada: consolidación con eliminaciones intragrupo, rentabilidad y cierres |
| Expansión controlada | Etapas Idea → Validación → Operativa, con evidencias (Validación) |
| Necesidades tangibles y emocionales | Experiencia (por empresa) y, ahora, cada producto |
| Diversificación de ingresos | Analítica › Mercado y posicionamiento (participación por mercado › nicho › subnicho › empresa) y **aviso de concentración** (nuevo) |

## Correcciones (Öken 22.1)

1. **Subnicho en toda la interfaz.** Vistas, organigrama, tablas y textos usan «Subnicho», como el
   documento y los formularios.
2. **Producto con propósito.** El producto previsto tiene «Necesidad que resuelve» y «Experiencia
   emocional que genera». Se muestran bajo el nombre del producto en Producto y en Validación.
   La etapa «En venta» (usada por los datos) se añade a las opciones del producto. Antes, los productos
   en esa etapa no se podían guardar al editarlos.
3. **Aviso de concentración de ingresos.** En Inicio, «Requiere atención» avisa cuando un mercado
   (macronicho) o una empresa supera el **50 %** de los ingresos del grupo en el período
   (`CHORA_CONCENTRATION` en `index.html`). Solo se activa con dos o más empresas con datos.
