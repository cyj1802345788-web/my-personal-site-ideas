import { Navigate, Route, Routes } from 'react-router-dom'
import { CalendarPage } from './pages/CalendarPage'
import { TaskPage } from './pages/TaskPage'
import { CalculationTechniquesPage } from './features/calculation-techniques/CalculationTechniquesPage'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<CalendarPage />} />
      <Route path="/task/:date" element={<TaskPage />} />
      <Route path="/calculation-techniques" element={<CalculationTechniquesPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
