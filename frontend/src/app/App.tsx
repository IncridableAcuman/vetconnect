import { TopLoadingBar } from '@/shared/ui/loading';
import { AppProviders } from './providers/AppProviders';
import { AppRouter } from './router/AppRouter';

export function App() {
  return (
    <AppProviders>
      <TopLoadingBar />
      <AppRouter />
    </AppProviders>
  );
}
