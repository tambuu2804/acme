"use client";

import type { JSX, ReactNode } from "react";

interface ButtonProps {
  readonly children: ReactNode;
  readonly className?: string | undefined;
  readonly onClick?: (() => void) | undefined;
}

export function Button({ children, className, onClick }: ButtonProps): JSX.Element {
  return (
    <button type="button" className={className} onClick={onClick}>
      {children}
    </button>
  );
}
