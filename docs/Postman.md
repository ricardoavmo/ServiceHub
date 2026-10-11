# Flujo Completo de Prueba en Postman - ServiceHub (Ciclo de Vida de Servicio)

Sigue estos pasos en orden secuencial para ejecutar el ciclo de vida completo de una solicitud en ServiceHub:

```
[0. Especialidades] ➔ [1. Crear Cliente] ➔ [2. Crear Técnico] ➔ [3. Crear Solicitud (SOLICITADA)] 
➔ [4. Asignar Técnico (ASIGNADA)] ➔ [5. Diagnóstico (EN_PROCESO)] ➔ [6. Completar (COMPLETADA)]
```

---

## Paso 0: Verificar Especialidades Precargadas
Al iniciar la aplicación, `DataInitializer` precarga automáticamente las especialidades base (`ID: 1` = `INFORMATICA`).

- **Método:** `GET`
- **URL:** `http://localhost:8080/api/especialidades`
- **Headers:** Ninguno
- **Body:** Ninguno
- **Respuesta esperada (200 OK):** Lista con `INFORMATICA`, `REDES`, `SOPORTE_SOFTWARE`, `HARDWARE`.

---

## Paso 1: Registrar un Cliente
Creamos el cliente que solicitará el servicio.

- **Método:** `POST`
- **URL:** `http://localhost:8080/api/clientes`
- **Headers:**
  - `Content-Type: application/json`
- **Body (raw JSON):**
```json
{
  "nombre": "Juan",
  "apellido": "Pérez",
  "dni": "12345678",
  "email": "juan.perez@test.com",
  "telefono": "999888777",
  "direccion": "Av. Lima 123",
  "distrito": "Lima"
}
```
- **Respuesta esperada (201 Created):** Cliente creado con `id: 1`.

---

## Paso 2: Registrar un Técnico
Registramos un técnico disponible en el mismo distrito (`Lima`) y con la especialidad requerida (`especialidadId: 1` -> `INFORMATICA`).

- **Método:** `POST`
- **URL:** `http://localhost:8080/api/tecnicos`
- **Headers:**
  - `Content-Type: application/json`
- **Body (raw JSON):**
```json
{
  "nombre": "Carlos",
  "apellido": "Tech",
  "dni": "87654321",
  "telefono": "999111222",
  "email": "carlos.tech@servicehub.com",
  "especialidadId": 1,
  "distrito": "Lima",
  "calificacion": 4.8,
  "estado": "DISPONIBLE"
}
```
- **Respuesta esperada (201 Created):** Técnico creado con `id: 1` y estado `DISPONIBLE`.

---

## Paso 3: Crear Solicitud de Servicio
El cliente (`clienteId: 1`) genera un ticket de soporte técnico (`especialidadRequeridaId: 1`).

- **Método:** `POST`
- **URL:** `http://localhost:8080/api/solicitudes`
- **Headers:**
  - `Content-Type: application/json`
- **Body (raw JSON):**
```json
{
  "titulo": "Reparación laptop no enciende",
  "descripcion": "Laptop Dell Inspiron no enciende, posible falla en la placa madre",
  "direccionServicio": "Av. Lima 123",
  "distrito": "Lima",
  "prioridad": "ALTA",
  "clienteId": 1,
  "especialidadRequeridaId": 1
}
```
- **Respuesta esperada (201 Created):**
  - `id: 1`
  - `estado: "SOLICITADA"`
  - `tecnicoAsignadoId: null`

---

## Paso 4: Asignar Técnico a la Solicitud
Transición de estado: **`SOLICITADA` ➔ `ASIGNADA`**.  
El técnico pasa automáticamente a estado **`OCUPADO`**.

Puedes elegir cualquiera de las 2 opciones:

### Opción 4.A: Asignación Automática (Recomendada)
Busca al mejor técnico disponible en el mismo distrito y especialidad con mayor calificación.
- **Método:** `POST`
- **URL:** `http://localhost:8080/api/solicitudes/1/asignar-auto`
- **Headers:** Ninguno
- **Body:** Ninguno

### Opción 4.B: Asignación Manual
- **Método:** `POST`
- **URL:** `http://localhost:8080/api/solicitudes/1/asignar`
- **Headers:**
  - `Content-Type: application/json`
- **Body (raw JSON):**
```json
{
  "tecnicoId": 1
}
```
- **Respuesta esperada (200 OK):**
  - `estado: "ASIGNADA"`
  - `tecnicoAsignadoId: 1`
  - `tecnicoNombre: "Carlos Tech"`

---

## Paso 5: Registrar Diagnóstico Técnico
Transición de estado: **`ASIGNADA` ➔ `EN_PROCESO`**.  
*(Nota: si intentas diagnosticar antes de asignar, devolverá 409 Conflict).*

- **Método:** `PUT`
- **URL:** `http://localhost:8080/api/solicitudes/1/diagnostico`
- **Headers:**
  - `Content-Type: application/json`
- **Body (raw JSON):**
```json
{
  "diagnostico": "Falla en los condensadores de la placa madre. Se requiere reemplazo de componentes y mantenimiento térmico."
}
```
- **Respuesta esperada (200 OK):**
  - `estado: "EN_PROCESO"`
  - `diagnostico: "Falla en los condensadores..."`

---

## Paso 6: Completar la Solicitud
Transición de estado: **`EN_PROCESO` ➔ `COMPLETADA`**.  
Al completarse, el sistema libera automáticamente al técnico asociado, cambiando su estado nuevamente a **`DISPONIBLE`**.  
*(Nota: si intentas completar una solicitud sin diagnóstico previo, devolverá 409 Conflict).*

- **Método:** `PUT`
- **URL:** `http://localhost:8080/api/solicitudes/1/completar`
- **Headers:** Ninguno
- **Body:** Ninguno
- **Respuesta esperada (200 OK):**
  - `estado: "COMPLETADA"`
  - `fechaCompletada`: timestamp actual no nulo.

---

## Paso 7: Comprobación Final (Verificar Liberación del Técnico)
Verifica que el técnico está libre para tomar nuevos servicios.

- **Método:** `GET`
- **URL:** `http://localhost:8080/api/tecnicos/disponibles`
- **Headers:** Ninguno
- **Body:** Ninguno
- **Respuesta esperada (200 OK):** El técnico con ID 1 vuelve a figurar en la lista de disponibles.
