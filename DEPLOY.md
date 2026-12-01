# Guía de Despliegue v1 — ServiceHub

Esta guía explica paso a paso cómo desplegar la primera versión de **ServiceHub** en producción usando servicios gratuitos:

- **Base de datos:** Aiven (MySQL 8)
- **Almacenamiento de archivos:** Backblaze B2 Cloud Storage (API S3, 10 GB gratis sin tarjeta)
- **Backend:** Render (Docker, Spring Boot 4 / Java 21)
- **Frontend:** Vercel (SPA estática Angular 21 desplegada desde tu **fork**)

> Al iniciar en producción (`SPRING_PROFILES_ACTIVE=prod` y `APP_SEED_DEMO_CATALOG=false`), la base de datos se inicializará **sin ningún cliente ni técnico precargado**: solo cargará los catálogos base (distritos, especialidades, configuración de plataforma) y **una única cuenta `ADMIN`**.

---

## Paso 1: Crear la base de datos MySQL 8 en Aiven

1. Crea una cuenta en [aiven.io](https://aiven.io) y crea un servicio **MySQL** en el plan **Free**.
2. Cuando el servicio esté en estado `Running`, entra a la pestaña **Overview** y copia:
   - **Host** (ej. `mysql-xxxx.aivencloud.com`)
   - **Port** (ej. `12345`)
   - **Database Name** (por defecto `defaultdb`)
   - **User** (por defecto `avnadmin`)
   - **Password**
3. Arma tu URL JDBC para Spring Boot (Aiven exige SSL con `sslMode=REQUIRED`):
   ```text
   jdbc:mysql://<HOST>:<PORT>/defaultdb?sslMode=REQUIRED&serverTimezone=UTC&allowPublicKeyRetrieval=true
   ```
   *(Nota: usa `sslMode=REQUIRED`, no `ssl-mode=REQUIRED`).*

---

## Paso 2: Crear el almacenamiento de archivos en Backblaze B2

1. Crea una cuenta gratuita en [backblaze.com/cloud-storage](https://www.backblaze.com/cloud-storage) (no requiere tarjeta para los 10 GB gratis).
2. Ve a **Buckets → Create a Bucket**:
   - **Bucket Name:** ej. `servicehub-files-v1` (debe ser único globalmente).
   - **Files in Bucket are:** selecciona **Public** si deseas que avatares/portafolio (`public/`) carguen directo por URL pública *(los archivos sensibles en `private/` usan nombres aleatorios UUID y el backend entrega URLs prefirmadas temporales de 5–15 min)*.
   - Al crearlo, anota el **Endpoint** que muestra el bucket (ej. `s3.us-east-005.backblazeb2.com`). Tu región es la parte central (ej. `us-east-005`).
3. Ve a **Application Keys → Add a New Application Key**:
   - **Name:** `servicehub-render`
   - **Allow access to Bucket(s):** selecciona tu bucket.
   - **Type of Access:** `Read and Write`
   - Guarda los dos valores que aparecen una sola vez:
     - `keyID` → será tu **`S3_ACCESS_KEY`**
     - `applicationKey` → será tu **`S3_SECRET_KEY`**
4. *(Opcional para avatares/portafolio públicos)* Si tu bucket es público, en el detalle del bucket copia la **Friendly URL** base (`https://f005.backblazeb2.com/file/<tu-bucket>`) para usarla en `S3_PUBLIC_BASE_URL`.

---

## Paso 3: Desplegar el Backend en Render (Docker)

1. Crea una cuenta en [render.com](https://render.com) y elige **New + → Web Service**.
2. Conecta tu repositorio (o tu fork en GitHub) y configura:
   - **Name:** `servicehub-backend`
   - **Region:** la más cercana (ej. `Oregon` o `Ohio`)
   - **Branch:** `main`
   - **Root Directory:** `backend`
   - **Language / Runtime:** `Docker` *(detectará automáticamente `backend/Dockerfile`)*
   - **Instance Type:** `Free`
   - **Health Check Path:** `/actuator/health`
3. Genera dos claves seguras de 32 bytes en tu terminal (PowerShell o Git Bash) para `JWT_SECRET` y `BANK_ACCOUNT_ENCRYPTION_KEY`:
   ```powershell
   # En PowerShell (ejecútalo 2 veces para obtener 2 claves distintas):
   [Convert]::ToBase64String((1..32 | ForEach-Object { Get-Random -Minimum 0 -Maximum 256 }))
   ```
   *(O en Git Bash / Linux: `openssl rand -base64 32`).*
4. En **Environment Variables** de Render, agrega exactamente estas variables:

| Variable | Valor | Notas |
| --- | --- | --- |
| `SPRING_PROFILES_ACTIVE` | `prod` | Activa modo producción y validaciones de seguridad |
| `DB_URL` | `jdbc:mysql://<HOST>:<PORT>/defaultdb?sslMode=REQUIRED&serverTimezone=UTC&allowPublicKeyRetrieval=true` | URL JDBC de Aiven (Paso 1) |
| `DB_USERNAME` | `avnadmin` | Usuario de Aiven |
| `DB_PASSWORD` | `<tu-password-aiven>` | Contraseña de Aiven |
| `JWT_SECRET` | `<clave-base64-32-bytes-1>` | Mínimo 256 bits, sin prefijos `DEV_` |
| `BANK_ACCOUNT_ENCRYPTION_KEY` | `<clave-base64-32-bytes-2>` | Clave distinta para cifrado AES-GCM |
| `ADMIN_BOOTSTRAP_USERNAME` | `admin.servicehub` | Usuario único de administrador inicial |
| `ADMIN_BOOTSTRAP_PASSWORD` | `<clave-segura-admin-min-8-chars>` | Cámbiala a una contraseña fuerte propia |
| `APP_SEED_DEMO_CATALOG` | `false` | Garantiza **0 clientes y 0 técnicos** precargados |
| `MAIL_ENABLED` | `false` | SMTP desactivado para v1 |
| `VERIFICATION_SANDBOX_EXPOSE_CODE` | `false` | Obligatorio en `prod` |
| `STORAGE_PROVIDER` | `s3` | Usa Backblaze B2 (no disco efímero) |
| `S3_ENDPOINT` | `https://s3.<region>.backblazeb2.com` | Ej. `https://s3.us-east-005.backblazeb2.com` |
| `S3_REGION` | `<region>` | Ej. `us-east-005` |
| `S3_BUCKET` | `<nombre-de-tu-bucket>` | Nombre exacto del bucket B2 |
| `S3_ACCESS_KEY` | `<keyID>` | Application Key ID de B2 |
| `S3_SECRET_KEY` | `<applicationKey>` | Application Key secreta de B2 |
| `S3_PUBLIC_BASE_URL` | `https://f005.backblazeb2.com/file/<tu-bucket>` | Opcional; URL pública de B2 para avatares/portafolio |
| `CORS_ALLOWED_ORIGINS` | `https://<tu-proyecto>.vercel.app` | Actualízalo al finalizar el Paso 4 |
| `FRONTEND_URL` | `https://<tu-proyecto>.vercel.app` | Actualízalo al finalizar el Paso 4 |

5. Haz clic en **Create Web Service** y espera a que termine el build Docker y arranque Spring Boot.
6. Copia la URL pública que te asigne Render (ej. `https://servicehub-backend.onrender.com`) y verifica que `https://<tu-backend>.onrender.com/actuator/health` responda `{"status":"UP"}`.

> **Nota sobre Render Free:** El contenedor se duerme tras 15 minutos sin tráfico; la primera petición después de dormir tarda ~30–50 segundos en despertar.

---

## Paso 4: Desplegar el Frontend en Vercel (desde tu Fork, SPA estática)

Como eres colaborador del repositorio original, despliega desde un **fork** en tu propia cuenta de GitHub:

1. En GitHub, entra al repositorio original y haz clic en **Fork** hacia tu cuenta personal.
   - Cada vez que haya cambios nuevos en el repo original, usa el botón **Sync fork → Update branch** en GitHub para actualizar tu fork y disparar un nuevo despliegue en Vercel.
2. Entra a [vercel.com](https://vercel.com) → **Add New → Project** e importa **tu fork**.
3. Configura el proyecto:
   - **Root Directory:** `frontend` *(muy importante)*
   - **Framework Preset:** `Other` o `Angular` *(Vercel leerá automáticamente `frontend/vercel.json`, que ejecuta `npm run build:vercel` y publica `dist/app/browser` como SPA estática con rewrites a `/index.html`)*.
4. En **Environment Variables** de Vercel, agrega:

| Variable | Valor |
| --- | --- |
| `API_URL` | `https://<tu-backend>.onrender.com/api` |
| `WS_URL` | `wss://<tu-backend>.onrender.com/ws` |

   *(El script `frontend/scripts/set-env.mjs` inyecta estas URLs en `environment.prod.ts` automáticamente durante el build sin modificar Git).*
5. Haz clic en **Deploy** y copia tu URL final de Vercel (ej. `https://servicehub-web.vercel.app`).

---

## Paso 5: Vincular CORS en Render y Verificar

1. Vuelve a **Render → tu Web Service → Environment** y actualiza estas dos variables con tu dominio exacto de Vercel (sin barra `/` al final):
   - `CORS_ALLOWED_ORIGINS=https://<tu-proyecto>.vercel.app`
   - `FRONTEND_URL=https://<tu-proyecto>.vercel.app`
2. Guarda los cambios (Render reiniciará el backend automáticamente).

### Checklist de verificación final
- [ ] `https://<tu-backend>.onrender.com/actuator/health` devuelve `{"status":"UP"}`.
- [ ] En `https://<tu-proyecto>.vercel.app/acceso` **no aparecen** botones de acceso demo.
- [ ] Puedes iniciar sesión con tu cuenta `ADMIN` (`ADMIN_BOOTSTRAP_USERNAME` / `ADMIN_BOOTSTRAP_PASSWORD`).
- [ ] En `/admin/usuarios` no existe ningún cliente ni técnico precargado (solo tu cuenta admin en la BD).
- [ ] En `/cliente` o `/acceso` puedes registrar un cliente real, iniciar sesión y navegar sin errores CORS en consola.
- [ ] Al subir una foto (avatar o documento), el archivo se almacena en tu bucket de Backblaze B2.
