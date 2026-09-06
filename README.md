# ServiceHub – Plataforma Web para Gestión de Servicios Técnicos a Domicilio
Una solución integral para la coordinación eficiente de servicios técnicos basados en especialidad y ubicación.

![Java](https://img.shields.io/badge/Java%2021-ED8B00?style=flat&logo=openjdk&logoColor=white)
![Spring Boot](https://img.shields.io/badge/Spring%20Boot%204-6DB33F?style=flat&logo=springboot&logoColor=white)
![Maven](https://img.shields.io/badge/Maven-C71A36?style=flat&logo=apachemaven&logoColor=white)
![H2 Database](https://img.shields.io/badge/H2%20Database-003545?style=flat&logoColor=white)
![JUnit 5](https://img.shields.io/badge/JUnit%205-25A162?style=flat&logo=junit5&logoColor=white)
![Mockito](https://img.shields.io/badge/Mockito-78A731?style=flat&logo=mockito&logoColor=white)
![Lombok](https://img.shields.io/badge/Lombok-BC252A?style=flat&logoColor=white)
![Postman](https://img.shields.io/badge/Postman-FF6C37?style=flat&logo=postman&logoColor=white)
![GitHub](https://img.shields.io/badge/GitHub-181717?style=flat&logo=github&logoColor=white)

## Descripción del Proyecto
Las empresas de servicios a domicilio suelen enfrentar problemas al coordinar manualmente la disponibilidad, especialidad y prioridad de sus técnicos para atender las solicitudes de los clientes. ServiceHub nace para automatizar este proceso. En esta primera fase del proyecto (Unidad 1 - Avance de Proyecto 1), se ha implementado el **backend a través de una API REST**, sentando las bases lógicas de registro y asignación.

## Alcance de esta fase (APF1)
- **SÍ INCLUYE:** Desarrollo de API REST con Spring Boot, persistencia en memoria (H2), pruebas unitarias aplicando TDD, y colección de pruebas en Postman.
- **NO INCLUYE (Intencional para futuras fases):** Frontend en Angular, seguridad con JWT, ni panel de dashboard visual.

## Funcionalidades implementadas
- Registro, listado, actualización y eliminación de clientes, técnicos y especialidades.
- Creación de solicitudes de servicio vinculando cliente y especialidad.
- Asignación automática de técnicos basándose en la especialidad requerida, el distrito coincidente y la mejor calificación.
- Asignación manual de un técnico a una solicitud.
- Actualización del diagnóstico de la solicitud.
- Cambio de estado de la solicitud (Solicitada, Asignada, En Proceso, Completada) o cancelación de la misma.
- Validaciones de entrada en la API para evitar datos incorrectos.

## Estructura del Proyecto

```text
📁 src/main/java/com/servicehub/
├── 📁 config      -> Configuraciones de inicialización de datos de prueba
├── 📁 controller  -> Controladores REST que exponen los endpoints
├── 📁 dto         -> Objetos de Transferencia de Datos para validaciones de entrada/salida
├── 📁 exception   -> Manejo global de excepciones (GlobalExceptionHandler)
├── 📁 model       -> Entidades JPA (Cliente, Tecnico, SolicitudServicio, Especialidad)
├── 📁 repository  -> Interfaces de acceso a base de datos (Spring Data JPA)
└── 📁 service     -> Lógica de negocio (asignación, reglas de estado, validaciones)

📁 src/test/java/com/servicehub/
└── 📁 service     -> Pruebas unitarias de la lógica de negocio (TDD)
```

## Modelo de Datos
El sistema se compone de 4 entidades principales:
- **Cliente**: Registra a la persona que requiere el servicio (DNI, email, dirección). Puede tener múltiples solicitudes.
- **Especialidad**: Define el rubro del servicio (ej. Gasfitería, Electricidad). Es requerida por la solicitud y poseída por el técnico.
- **Tecnico**: El profesional que atiende el servicio, cuenta con una especialidad, un estado (Disponible/Ocupado), un distrito y una calificación.
- **SolicitudServicio**: La petición generada por un cliente que requiere una especialidad en un distrito. Un técnico puede ser asignado a ella.

## Endpoints principales

| Método | URL | Descripción |
|--------|-----|-------------|
| `GET` | `/api/especialidades` | Listar especialidades |
| `POST` | `/api/especialidades` | Crear especialidad |
| `GET` | `/api/clientes` | Listar clientes |
| `POST` | `/api/clientes` | Registrar cliente |
| `GET` | `/api/tecnicos` | Listar técnicos |
| `POST` | `/api/tecnicos` | Registrar técnico |
| `GET` | `/api/solicitudes` | Listar solicitudes |
| `POST` | `/api/solicitudes` | Crear solicitud |
| `POST` | `/api/solicitudes/{id}/asignar-auto` | Asignación automática inteligente |
| `PUT` | `/api/solicitudes/{id}/diagnostico` | Registrar diagnóstico (En Proceso) |
| `PUT` | `/api/solicitudes/{id}/completar` | Completar solicitud |

*(Para el detalle de los cuerpos de petición y respuestas, revisar la colección de Postman incluida).*

## Cómo ejecutar el proyecto

1. Compilar y empaquetar:
   ```bash
   ./mvnw clean install
   ```
2. Iniciar el servidor Spring Boot:
   ```bash
   ./mvnw spring-boot:run
   ```
3. La base de datos H2 está disponible en `http://localhost:8080/h2-console` (JDBC URL: `jdbc:h2:mem:servicehub_db`, user: `sa`).
4. Para probar los endpoints, importa el archivo `ServiceHub.postman_collection.json` en Postman.

## Cómo correr las pruebas
El proyecto ha sido desarrollado bajo un enfoque **TDD** (Test-Driven Development), creando las pruebas unitarias para la lógica de negocio antes de implementarla y usando Mockito para aislar los servicios.
Para ejecutar todas las pruebas:
```bash
./mvnw test
```

## Herramientas usadas en el desarrollo
- **Postman**: Para realizar pruebas de integración manual a los endpoints expuestos.
- **GitHub**: Para control de versiones del repositorio local y remoto.
