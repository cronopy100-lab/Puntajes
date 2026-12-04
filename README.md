# Puntajes

Admin de puntajes para eventos de CRONOPY Paraguay en [Race Result](https://my.raceresult.com/438079/). Clasificación pública, escala fija, reglamento de pilotos nuevos, tarjetas MXGP, PDF y compartir.

Race Result es **solo lectura**: los puntos del campeonato viven en esta app (Postgres). El import usa la pestaña Resultados (`/results`), nunca Live.

## Acceso (roles)

La app pide login propio (cookie de sesión HttpOnly):

| Rol | Puede |
| --- | --- |
| **Administrador** | Importar fechas, editar puntajes/reglamento, fotos/logos, bloques y guardar diseños |
| **Usuario** | Consultar standings, reportes, gráficos, PNG/PDF y compartir (sin editar) |

### Credenciales iniciales (secretos)

No hay passwords en el repo. Declará estos secretos en Cursor (app secrets) y asignales valor:

- `AUTH_ADMIN_USERNAME` / `AUTH_ADMIN_PASSWORD` — cuenta administrador
- `AUTH_USER_USERNAME` / `AUTH_USER_PASSWORD` — cuenta solo consulta

Al arrancar, si esos secretos están definidos, la app crea o actualiza esos usuarios en Postgres.

Localmente (PGlite, sin `DATABASE_URL`):

```bash
AUTH_ADMIN_USERNAME=admin AUTH_ADMIN_PASSWORD='…' \
AUTH_USER_USERNAME=consulta AUTH_USER_PASSWORD='…' \
env -u DATABASE_URL npm run dev
```

## Visibilidad pública

`publish-app` no puede fijar la visibilidad. En el diálogo de publicación elegí **Public** (sin login de Cursor). Si la app ya está en Private/Team y el update es automático, cambiá a Public desde la configuración de la app en Cursor / dashboard.
