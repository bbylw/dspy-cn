import { lazy, Suspense } from "react";
import { SearchDialog } from "./components/SearchDialog";
import { useRoute, useScrollManager } from "./lib/router";
import { LandingPage } from "./pages/LandingPage";
import { NotFound } from "./pages/NotFound";

const DocsPage = lazy(() =>
  import("./pages/DocsPage").then((module) => ({ default: module.DocsPage })),
);

export function App() {
  const route = useRoute();
  useScrollManager(route);

  const isDocs = route.path === "/docs" || route.path.startsWith("/docs/");
  const isHome = route.path === "/";

  return (
    <>
      <div className="scroll-progress" aria-hidden="true" />
      <a className="skip-link" href="#main">
        跳到正文
      </a>
      <SearchDialog />
      {isHome ? (
        <LandingPage />
      ) : isDocs ? (
        <Suspense
          fallback={
            <div className="route-loading" role="status" aria-live="polite">
              <span className="route-loading__mark italic-la">dspy</span>
              <span>正在展开章节…</span>
            </div>
          }
        >
          <DocsPage />
        </Suspense>
      ) : (
        <NotFound />
      )}
    </>
  );
}
