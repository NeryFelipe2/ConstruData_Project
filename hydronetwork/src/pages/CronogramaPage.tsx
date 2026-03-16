// DEPRECATED — Redirects to CronogramaObras (unified schedule module)
import { Navigate } from 'react-router-dom';

export default function CronogramaPage() {
  return <Navigate to="/cronograma-obras" replace />;
}
