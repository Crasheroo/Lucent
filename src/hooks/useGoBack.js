import { useNavigate } from 'react-router-dom'

// Wraca tam, skąd użytkownik przyszedł. Bez historii (np. po odświeżeniu) otwiera `fallback`.
export function useGoBack(fallback = '/more') {
  const navigate = useNavigate()
  return () => (window.history.state?.idx > 0 ? navigate(-1) : navigate(fallback, { replace: true }))
}
