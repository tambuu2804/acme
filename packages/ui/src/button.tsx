"use client";

import type { JSX, ReactNode } from "react";

interface ButtonProps {
  children: ReactNode;
  className?: string | undefined;
  appName: string;
}

export const Button = ({ children, className, appName }: ButtonProps): JSX.Element => {
  return (
    <button
      className={className}
      onClick={() => {
        alert(`Hello from your ${appName} app!`);
      }}
    >
      {children}
    </button>
  );
};
