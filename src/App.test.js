import { fireEvent, render, screen } from '@testing-library/react';
import App from './App';
import { ALGORITHMS } from './algorithms';

// jsdom has no WebGL, so the scene itself is replaced; everything around it is real.
jest.mock('./scene/Stage', () => ({
  Stage: class {
    controls = {};
    renderer = { getPixelRatio: () => 1 };
    show() {} setTheme() {} setAxes() {} setView() {} resize() {} resetCamera() {} draw() {} dispose() {}
  },
}));

beforeEach(() => {
  window.ResizeObserver = class { observe() {} disconnect() {} };
  window.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  window.matchMedia = () => ({ matches: true }); // reduced motion: nothing autoplays
});

test('home links to every algorithm', async () => {
  window.history.pushState({}, '', '/');
  render(<App />);
  await screen.findByRole('heading', { level: 1 });
  const links = screen.getAllByRole('link').map((l) => l.getAttribute('href'));
  ALGORITHMS.forEach((a) => expect(links).toContain(`/lab/${a.id}`));
});

test('lab steps forward and back, and settings change the run', async () => {
  window.history.pushState({}, '', '/lab/k-means');
  render(<App />);
  await screen.findByRole('heading', { level: 1, name: 'K-Means' });
  fireEvent.click(screen.getByRole('button', { name: 'Sonraki adım' }));
  expect(screen.getByRole('heading', { name: '4 merkez yerleşti' })).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Küme sayısı (K)'), { target: { value: '3' } });
  expect(await screen.findByRole('heading', { name: '3 merkez yerleşti' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Önceki adım' }));
  expect(screen.getByRole('heading', { name: 'Boyanmamış veri' })).toBeInTheDocument();
});

test.each([['/kmeans', 'K-Means'], ['/kmeans/iteration', 'K-Means'], ['/knn/result', 'k-NN']])('%s leads to the 3D lab', async (path, name) => {
  window.history.pushState({}, '', path);
  render(<App />);
  expect(await screen.findByRole('heading', { level: 1, name })).toBeInTheDocument();
});
