import { useSyncExternalStore } from "react";

export type Route = "search" | "cart" | "scan" | "about";

const ROUTES: Route[] = ["search", "cart", "scan", "about"];

function current(): Route {
  const name = window.location.hash.replace(/^#\/?/, "");
  return ROUTES.includes(name as Route) ? (name as Route) : "search";
}

function subscribe(listener: () => void): () => void {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
}

/** Hash routes (#/cart) work on GitHub Pages without any server settings. */
export function useRoute(): Route {
  return useSyncExternalStore(subscribe, current);
}

export function href(route: Route): string {
  return route === "search" ? "#/" : `#/${route}`;
}

let scrollTarget: string | null = null;

/** Moves to a screen; with ``section``, that screen then scrolls to the element with this id. */
export function go(route: Route, section?: string): void {
  scrollTarget = section ?? null;
  window.location.hash = href(route).slice(1);
}

/** The section the last ``go`` asked for, handed out once. */
export function takeScrollTarget(): string | null {
  const target = scrollTarget;
  scrollTarget = null;
  return target;
}
