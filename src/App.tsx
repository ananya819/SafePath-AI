import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Layout from './components/Layout';
import Home from './pages/Home';
import MapView from './pages/Map';
import Report from './pages/Report';
import RoutePlanner from './pages/RoutePlanner';
import DriverSafety from './pages/DriverSafety';
import RepairVerification from './pages/RepairVerification';
import Dashboard from './pages/Dashboard';
import Profile from './pages/Profile';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="map" element={<MapView />} />
          <Route path="report" element={<Report />} />
          <Route path="route" element={<RoutePlanner />} />
          <Route path="driver-safety" element={<DriverSafety />} />
          <Route path="repair" element={<RepairVerification />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="profile" element={<Profile />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
