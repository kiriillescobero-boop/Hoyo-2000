# Comunidad v2 · cambios de servidor (escritos, NO aplicados)

El cliente (`juego/js/23b-comunidad-v2.js`) ya tiene dificultad real, «me gusta», destacados semanales, remezclas y
colecciones de 9 hoyos. Mientras `COMUNIDAD_V2_SERVIDOR = false`, **no llama a ningún punto nuevo**: los «me gusta»,
las colecciones y las estadísticas se guardan en la partida del jugador, la dificultad se estima con el robot y los
destacados se eligen en el cliente. Nada de lo de abajo está desplegado ni se ha tocado el Worker en vivo.

Para activarlo:

1. Aplicar los cambios de este documento en `servidor/src/index.js` (Durable Object `Community`).
2. Desplegar en un entorno de pruebas (`wrangler deploy --env staging`), probar con `?api=https://…staging…`.
3. Poner `COMUNIDAD_V2_SERVIDOR = true` en `juego/js/23b-comunidad-v2.js`, compilar y publicar.

El orden importa: un cliente con la bandera activa contra el servidor viejo solo recibe 404 en los puntos nuevos (se
ignoran en silencio), pero conviene desplegar antes el servidor.

## 1. Esquema (migración aditiva, sin borrar nada)

```sql
-- columnas nuevas en holes (los hoyos ya publicados quedan con 0 / NULL y siguen cargando igual)
ALTER TABLE holes ADD COLUMN likes INTEGER DEFAULT 0;
ALTER TABLE holes ADD COLUMN plays INTEGER DEFAULT 0;   -- partidas empezadas
ALTER TABLE holes ADD COLUMN fin INTEGER DEFAULT 0;     -- partidas terminadas (bola en el hoyo)
ALTER TABLE holes ADD COLUMN remix_of TEXT;             -- id del hoyo original, si es una remezcla
-- un voto por jugador y hoyo
CREATE TABLE IF NOT EXISTS hole_likes (hole TEXT, who TEXT, created INTEGER, PRIMARY KEY (hole, who));
-- una partida empezada/terminada por jugador, hoyo y día (evita inflar la tasa repitiendo)
CREATE TABLE IF NOT EXISTS hole_plays (hole TEXT, who TEXT, day INTEGER, fin INTEGER DEFAULT 0, strokes INTEGER, PRIMARY KEY (hole, who, day));
-- destacados calculados una vez por semana
CREATE TABLE IF NOT EXISTS featured (week INTEGER PRIMARY KEY, ids TEXT, created INTEGER);
-- colecciones compartidas (opcional: el cliente ya comparte por código H2C:… sin servidor)
CREATE TABLE IF NOT EXISTS collections (id TEXT PRIMARY KEY, who TEXT, name TEXT, holes TEXT, created INTEGER);
```

En el constructor del DO, igual que ya se hace con `career.prog`, cada `ALTER TABLE` va en su `try { } catch (e) { }`.

## 2. Puntos de la API

Todos bajo `/holes` (el Worker ya enruta `/holes/*` al DO). `who` es `{ session }` (cuenta) o `{ dev }` (id anónimo
del dispositivo, 10–14 caracteres `[a-z0-9]`). El servidor usa `session` → `pid` si existe; si no, `dev` + IP con hash.

| Método | Ruta | Cuerpo | Respuesta | Notas |
|---|---|---|---|---|
| GET | `/holes` | — | `{ holes: [{ id, title, author, par, theme, robot, created, likes, plays, fin, remixOf }], featured: [id, id, id] }` | `featured` = destacados de la semana actual |
| POST | `/holes` | como ahora + `remixOf` | `{ ok, id }` | guardar `remix_of` solo si el id existe |
| POST | `/holes/:id/like` | `{ who, on }` | `{ likes }` | `INSERT OR IGNORE` / `DELETE` en `hole_likes`, luego `likes = (SELECT COUNT(*) …)` |
| POST | `/holes/:id/play` | `{ who }` | `{ ok }` | `INSERT OR IGNORE` en `hole_plays`; si insertó, `plays = plays + 1` |
| POST | `/holes/:id/finish` | `{ who, strokes }` | `{ ok }` | `UPDATE hole_plays SET fin = 1, strokes = ? WHERE … AND fin = 0`; si cambió, `fin = fin + 1` |
| POST | `/holes/collections` | `{ who, name, holes: [≤9 ids] }` | `{ id }` | opcional |

El cliente calcula la dificultad con `fin / plays` cuando `plays >= 10` (Fácil ≥ 80 %, Media ≥ 55 %, Difícil ≥ 30 %,
Muy difícil < 30 %); con menos partidas usa el margen entre par y robot.

## 3. Destacados semanales

Al primer `GET /holes` de cada semana (`week = Math.floor(Date.now() / 604800000)`), si no hay fila en `featured`:

```js
const desde = Date.now() - 14 * 864e5;
const ids = this.sql.exec(`SELECT id FROM holes WHERE created > ? ORDER BY likes * 3 + fin - (plays - fin) DESC, created DESC LIMIT 3`, desde).toArray().map(r => r.id);
this.sql.exec('INSERT OR REPLACE INTO featured (week, ids, created) VALUES (?, ?, ?)', week, JSON.stringify(ids), Date.now());
```

Si hay menos de 3 hoyos recientes, el cliente completa la lista con su propia elección por semilla semanal.

## 4. Código de ejemplo para el DO `Community` (dentro de `fetch`)

```js
const m = url.pathname.match(/^\/hole\/([^/]+)\/(like|play|finish)$/);
if (m && req.method === 'POST') {
  const id = decodeURIComponent(m[1]), op = m[2];
  let b; try { b = await req.json(); } catch (e) { return new Response('Datos no válidos', { status: 400, headers: CORS }); }
  const who = quien(b.who, req.headers.get('x-ip'));            // pid de la sesión, o hash(dev + ip)
  if (!who || !this.sql.exec('SELECT 1 FROM holes WHERE id = ?', id).toArray().length) return new Response('?', { status: 404, headers: CORS });
  const day = Math.floor(Date.now() / 864e5);
  if (op === 'like') {
    if (b.on) this.sql.exec('INSERT OR IGNORE INTO hole_likes (hole, who, created) VALUES (?, ?, ?)', id, who, Date.now());
    else this.sql.exec('DELETE FROM hole_likes WHERE hole = ? AND who = ?', id, who);
    const n = this.sql.exec('SELECT COUNT(*) AS n FROM hole_likes WHERE hole = ?', id).one().n;
    this.sql.exec('UPDATE holes SET likes = ? WHERE id = ?', n, id);
    return json({ likes: n });
  }
  if (op === 'play') {
    const r = this.sql.exec('INSERT OR IGNORE INTO hole_plays (hole, who, day) VALUES (?, ?, ?)', id, who, day);
    if (r.rowsWritten) this.sql.exec('UPDATE holes SET plays = plays + 1 WHERE id = ?', id);
    return json({ ok: true });
  }
  const st = Math.max(1, Math.min(99, Math.round(+b.strokes || 0)));
  const r = this.sql.exec('UPDATE hole_plays SET fin = 1, strokes = ? WHERE hole = ? AND who = ? AND day = ? AND fin = 0', st, id, who, day);
  if (r.rowsWritten) this.sql.exec('UPDATE holes SET fin = fin + 1 WHERE id = ?', id);
  return json({ ok: true });
}
```

En el Worker, la ruta `/holes/:id/(like|play|finish)` con POST se reenvía al DO como `https://c/hole/:id/op` con el
cuerpo y la cabecera `x-ip` (igual que el alta de hoyos). `/list` añade `likes, plays, fin, remix_of AS remixOf` al
`SELECT` y el campo `featured`.

## 5. Abusos

- Límite por IP: 200 votos y 500 partidas al día (misma técnica que el límite de 30 hoyos enviados).
- Un voto por jugador y hoyo (clave primaria); una partida contada por jugador, hoyo y día.
- `finish` solo cuenta si hubo `play` ese día: no se puede subir la tasa sin jugar.
- El autor no puede votar sus propios hoyos si tiene cuenta (comparar `pid`).
