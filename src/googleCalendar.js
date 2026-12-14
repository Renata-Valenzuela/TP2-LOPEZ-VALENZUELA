/**
 * Copia la agenda de Entregá a un calendario propio ("Entregá") en Google Calendar.
 * Usa Google Identity Services; no toca el acceso anónimo de Firebase.
 */
const API = 'https://www.googleapis.com/calendar/v3'
// Permiso mínimo: solo calendarios creados por esta app.
const SCOPE = 'https://www.googleapis.com/auth/calendar.app.created'
export const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID

/** Hay que llamarla directo desde un clic, para que el navegador no bloquee la ventana. */
export function pedirToken() {
  return new Promise((resolve, reject) => {
    if (!window.google?.accounts) return reject(new Error('Google todavía no cargó. Probá de nuevo.'))
    window.google.accounts.oauth2
      .initTokenClient({
        client_id: CLIENT_ID,
        scope: SCOPE,
        callback: (r) => (r.error ? reject(new Error('No se dio el permiso.')) : resolve(r.access_token)),
        error_callback: () => reject(new Error('Se cerró o bloqueó la ventana de Google.')),
      })
      .requestAccessToken()
  })
}

async function llamar(token, ruta, method = 'GET', body) {
  const r = await fetch(API + ruta, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  })
  if (!r.ok) throw Object.assign(new Error(`Google Calendar respondió ${r.status}.`), { status: r.status })
  return r.status === 204 ? null : r.json()
}

const fechaHora = (fecha, min) =>
  `${fecha}T${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}:00`

/** Eventos que todavía no terminaron (lo pasado queda como historial). */
async function eventosFuturos(token, base) {
  const ids = []
  let pagina = ''
  do {
    const q = new URLSearchParams({ timeMin: new Date().toISOString(), singleEvents: 'true', maxResults: '250' })
    if (pagina) q.set('pageToken', pagina)
    const r = await llamar(token, `${base}?${q}`)
    ids.push(...r.items.map((e) => e.id))
    pagina = r.nextPageToken
  } while (pagina)
  return ids
}

export async function sincronizar(token, uid, bloques, tareas) {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const clave = `entrega.gcal.${uid}`
  let id = localStorage.getItem(clave)
  let viejos = []

  if (id) {
    try {
      viejos = await eventosFuturos(token, `/calendars/${encodeURIComponent(id)}/events`)
    } catch (e) {
      // El calendario se borró o es de otra cuenta: se crea uno nuevo.
      if (![403, 404, 410].includes(e.status)) throw e
      id = null
    }
  }
  if (!id) {
    id = (await llamar(token, '/calendars', 'POST', { summary: 'Entregá', timeZone })).id
    localStorage.setItem(clave, id)
  }

  const base = `/calendars/${encodeURIComponent(id)}/events`
  // De a uno para no superar el límite de pedidos. Primero se crea y después se borra.
  for (const b of bloques) {
    const t = tareas[b.tareaId]
    if (!t) continue
    await llamar(token, base, 'POST', {
      summary: b.partes > 1 ? `${t.titulo} (${b.parte}/${b.partes})` : t.titulo,
      description: `${t.materia}. Fecha de entrega: ${t.fechaLimite}`,
      start: { dateTime: fechaHora(b.fecha, b.inicio), timeZone },
      end: { dateTime: fechaHora(b.fecha, b.fin), timeZone },
    })
  }
  for (const viejo of viejos) await llamar(token, `${base}/${viejo}`, 'DELETE')
}