# Mr Ribs CRM - Plan inicial para SaaS

## Vision

Crear una plataforma SaaS para restaurantes que combine punto de venta, control de mesas, comandas, clientes, lealtad, inventario, empleados y reportes. El primer cliente piloto sera Mr Ribs, pero el producto debe nacer preparado para venderse a otros restaurantes.

## Producto inicial

Nombre de trabajo: Mr Ribs CRM

Version comercial futura: un nombre generico que no dependa de Mr Ribs, por ejemplo:

- RibOS
- MesaPro
- RestroCRM
- OrdenaPOS
- ComandaCRM

## Principio clave

Primero se construye para resolver perfectamente la operacion de Mr Ribs. Despues se convierte en producto SaaS para muchos restaurantes.

## MVP recomendado

La primera version debe enfocarse en operar un restaurante de principio a fin sin depender de funciones avanzadas.

### Modulos del MVP

1. Dashboard
   - Ventas del dia
   - Ordenes abiertas
   - Mesas ocupadas
   - Productos mas vendidos
   - Alertas basicas

2. Punto de venta
   - Crear pedidos
   - Seleccionar productos del menu
   - Agregar modificadores y notas
   - Aplicar descuentos
   - Cerrar venta con efectivo, tarjeta o transferencia

3. Mesas y tickets
   - Crear tickets por mesa
   - Cambiar estado de mesa
   - Dividir cuenta
   - Combinar tickets
   - Mover productos entre tickets

4. Cocina
   - Ver comandas entrantes
   - Marcar pedido en preparacion
   - Marcar pedido listo
   - Separar por estaciones: parrilla, bebidas, empaque

5. Clientes
   - Registrar cliente
   - Guardar telefono, cumpleanos y notas
   - Ver historial de consumo
   - Identificar clientes frecuentes

6. Caja
   - Abrir caja
   - Registrar entradas y salidas
   - Cerrar caja
   - Ver diferencia entre esperado y contado

7. Reportes basicos
   - Ventas por dia
   - Ventas por metodo de pago
   - Productos mas vendidos
   - Ventas por empleado

## Version 2

Despues del MVP se agregan funciones que aumentan el valor comercial.

1. Inventario
   - Stock por producto
   - Ingredientes
   - Recetas
   - Descuento automatico de inventario por venta
   - Alertas de stock bajo

2. Programa de lealtad
   - Puntos por compra
   - Recompensas
   - Promociones por cumpleanos
   - Clientes inactivos

3. Empleados
   - Roles y permisos
   - Entrada y salida
   - Horas trabajadas
   - Desempeno por empleado

4. Multi-sucursal
   - Varias sucursales por negocio
   - Reportes separados y consolidados
   - Inventario por sucursal

## Version SaaS

Para venderlo como SaaS, desde el inicio debe existir una estructura multi-negocio.

### Conceptos principales

- Cuenta SaaS: la empresa que paga
- Restaurante: el negocio dentro de la cuenta
- Sucursal: local fisico
- Usuario: persona que usa el sistema
- Rol: permisos del usuario
- Cliente: consumidor final del restaurante
- Producto: articulo del menu
- Pedido: venta o ticket
- Pago: forma de cobro

## Modelo de negocio

Planes sugeridos:

### Plan Starter

Para restaurantes pequenos.

- 1 sucursal
- 3 usuarios
- Punto de venta
- Mesas
- Cocina
- Reportes basicos

### Plan Pro

Para restaurantes con operacion mas completa.

- Hasta 3 sucursales
- Usuarios ilimitados
- Inventario
- Clientes y lealtad
- Caja avanzada
- Reportes avanzados

### Plan Enterprise

Para cadenas o franquicias.

- Sucursales ilimitadas
- Permisos avanzados
- Soporte prioritario
- Reportes consolidados
- Integraciones personalizadas

## Stack recomendado

### Frontend

- Next.js
- React
- TypeScript
- Tailwind CSS

### Backend

- Next.js API routes o NestJS
- PostgreSQL
- Prisma ORM

### Autenticacion

- Clerk, Auth.js o Supabase Auth

### Pagos SaaS

- Stripe

### Hosting

- Vercel para frontend y API
- Neon, Supabase o Railway para PostgreSQL

### Tiempo real

- WebSockets, Supabase Realtime o Pusher

Esto sera importante para comandas de cocina, pedidos abiertos y estado de mesas.

## Arquitectura inicial

La app debe estar separada por areas:

- Dashboard
- POS
- Mesas
- Cocina
- Clientes
- Inventario
- Empleados
- Caja
- Reportes
- Configuracion

## Reglas importantes para que sea SaaS

1. Cada dato debe pertenecer a un negocio o sucursal.
2. Un restaurante no debe poder ver informacion de otro restaurante.
3. Los permisos deben estar pensados desde el inicio.
4. Las funciones de cobro mensual deben estar separadas del sistema operativo del restaurante.
5. El producto debe funcionar para Mr Ribs, pero no debe tener datos quemados de Mr Ribs en el codigo.

## Ruta de construccion

### Etapa 1 - Diseno del producto

- Definir modulos
- Definir pantallas
- Definir roles
- Definir flujo de venta
- Definir datos principales

### Etapa 2 - Prototipo navegable

- Dashboard
- POS visual
- Mesas
- Cocina
- Clientes
- Caja

### Etapa 3 - MVP funcional

- Login
- Productos reales
- Pedidos reales
- Tickets
- Pagos
- Caja
- Cocina
- Reportes basicos

### Etapa 4 - Piloto en Mr Ribs

- Cargar menu real
- Probar con empleados
- Ajustar flujo de cocina
- Medir errores
- Mejorar velocidad de uso

### Etapa 5 - SaaS comercial

- Multi-restaurante
- Planes de pago
- Onboarding
- Suscripciones
- Sitio de venta
- Soporte

## Primeras pantallas a crear

1. Login
2. Dashboard
3. Punto de venta
4. Mesas
5. Cocina
6. Clientes
7. Caja
8. Menu/productos

## Decision recomendada

Crear primero un prototipo web funcional con datos de ejemplo de Mr Ribs. Ese prototipo servira para validar flujo, mostrarlo a socios o clientes, y despues conectarlo a base de datos real.

