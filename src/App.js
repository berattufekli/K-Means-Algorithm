import React, { Suspense, lazy } from 'react';
import { BrowserRouter as Router, Navigate, Route, Routes } from 'react-router-dom';

const Home = lazy(() => import('./Home'));
const Lab = lazy(() => import('./lab/Lab'));
const Legacy = lazy(() => import('./legacy/Legacy'));
const KMeans = lazy(() => import('./legacy/KMeans'));
const Iteration = lazy(() => import('./legacy/Iteration'));
const Knn = lazy(() => import('./legacy/Knn'));
const Result = lazy(() => import('./legacy/Result'));

export default function App() {
  return (
    <Router>
      <Suspense fallback={null}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/lab" element={<Navigate to="/lab/k-means" replace />} />
          <Route path="/lab/:id" element={<Lab />} />
          <Route element={<Legacy />}>
            <Route path="/kmeans" element={<KMeans />} />
            <Route path="/kmeans/iteration" element={<Iteration />} />
            <Route path="/knn" element={<Knn />} />
            <Route path="/knn/result" element={<Result />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </Router>
  );
}
