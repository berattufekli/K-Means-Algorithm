import React, { Suspense, lazy } from 'react';
import { BrowserRouter as Router, Navigate, Route, Routes } from 'react-router-dom';

const Home = lazy(() => import('./Home'));
const Lab = lazy(() => import('./lab/Lab'));

export default function App() {
  return (
    <Router>
      <Suspense fallback={null}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/lab" element={<Navigate to="/lab/k-means" replace />} />
          <Route path="/lab/:id" element={<Lab />} />
          {/* The old 2D calculators are closed; their addresses lead to the 3D versions. */}
          <Route path="/kmeans/*" element={<Navigate to="/lab/k-means" replace />} />
          <Route path="/knn/*" element={<Navigate to="/lab/k-nn" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </Router>
  );
}
