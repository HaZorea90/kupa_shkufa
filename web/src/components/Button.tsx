import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "primary" | "cta" | "secondary" | "quiet";
type Size = "lg" | "md";

const BASE =
  "inline-flex items-center justify-center gap-2 rounded-md font-bold select-none " +
  "transition-[filter,background-color] active:brightness-95 disabled:opacity-50";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-brand text-on-dark hover:brightness-110",
  cta: "bg-cta text-on-dark hover:brightness-110",
  secondary: "bg-surface-muted text-ink hover:bg-surface-cool",
  quiet: "bg-transparent text-brand underline underline-offset-4",
};

const SIZES: Record<Size, string> = {
  lg: "min-h-14 px-6 text-body",
  md: "min-h-12 px-4 text-body-sm",
};

interface Common {
  variant?: Variant;
  size?: Size;
  block?: boolean;
  children: ReactNode;
}

function classes({ variant = "primary", size = "lg", block }: Common, extra = ""): string {
  return [BASE, VARIANTS[variant], SIZES[size], block ? "w-full" : "", extra].join(" ");
}

export function Button(props: Common & ButtonHTMLAttributes<HTMLButtonElement>) {
  const { variant, size, block, className, children, ...rest } = props;
  return (
    <button type="button" className={classes({ variant, size, block, children }, className)} {...rest}>
      {children}
    </button>
  );
}

export function LinkButton(props: Common & AnchorHTMLAttributes<HTMLAnchorElement>) {
  const { variant, size, block, className, children, ...rest } = props;
  return (
    <a className={classes({ variant, size, block, children }, className)} {...rest}>
      {children}
    </a>
  );
}
