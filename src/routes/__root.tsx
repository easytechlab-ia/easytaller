import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
} from "@tanstack/react-router";

import { AuthProvider } from "../lib/auth/AuthContext";
import { ControlPanel } from "../components/ControlPanel";
import { Toaster } from "../components/ui/sonner";
import { IS_DEMO } from "../lib/mode";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Página no encontrada</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          La página que buscas no existe o se ha movido.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Ir al inicio
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          No se ha podido cargar la página
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Algo ha fallado. Prueba a recargar o vuelve al inicio.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Reintentar
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Ir al inicio
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  // Charset, viewport, favicon and fonts live in index.html; per-route
  // titles/meta are applied by <HeadContent /> in RootComponent.
  head: () => ({
    meta: IS_DEMO
      ? [
          { title: "Taller Turbo · Demo de EasyTech" },
          {
            name: "description",
            content:
              "App a medida para un taller mecánico de ejemplo: web, citas online y gestión del taller desde el móvil. Hecha por EasyTech.",
          },
        ]
      : [
          { title: "EasyTaller — Demo de EasyTech" },
          {
            name: "description",
            content:
              "EasyTaller: web, citas online y gestión del taller desde el móvil. Una demo de EasyTech.",
          },
        ],
  }),
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      <HeadContent />
      <AuthProvider>
        {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
        <Outlet />
        <ControlPanel />
        <Toaster />
      </AuthProvider>
    </QueryClientProvider>
  );
}
