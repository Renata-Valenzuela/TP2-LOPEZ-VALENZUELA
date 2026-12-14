import { CalendarPlus } from 'lucide-react'
import { useState } from 'react'
import { CLIENT_ID, pedirToken, sincronizar } from '../googleCalendar'
import { Boton } from './ui'

export function BotonCalendar({ uid, bloques, tareas, avisar }) {
  const [enviando, setEnviando] = useState(false)
  if (!CLIENT_ID) return null

  async function enviar() {
    setEnviando(true)
    try {
      const token = await pedirToken()
      await sincronizar(token, uid, bloques, tareas)
      avisar('ok', 'Tu agenda ya está en Google Calendar.')
    } catch (e) {
      avisar('error', `No pudimos sincronizar. ${e.message}`)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Boton variante="secundario" icono={CalendarPlus} cargando={enviando} onClick={enviar} disabled={!uid}>
      Enviar a Google Calendar
    </Boton>
  )
}