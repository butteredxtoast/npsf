import React from "react";

interface BridgeLogoProps {
  className?: string;
}

export function BridgeLogo({ className = "w-full h-full" }: BridgeLogoProps) {
  return (
    <svg
      viewBox="0 0 120 96"
      className={className}
      aria-label="NPSF Legcember Bridge Logo"
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="
          M 22 14
          L 34 14
          C 38 30, 48 42, 60 42
          C 72 42, 82 30, 86 14
          L 98 14
          C 101 25, 108 33, 114 37
          L 114 68
          L 101 68
          L 101 82
          L 88 82
          L 88 68
          L 32 68
          L 32 82
          L 19 82
          L 19 68
          L 6 68
          L 6 37
          C 12 33, 19 25, 22 14
          Z
          M 10.5 43 L 10.5 60 L 14.5 60 L 14.5 43 Z
          M 21 37 L 21 60 L 25.5 60 L 25.5 37 Z
          M 33 37 L 33 60 L 37.5 60 L 37.5 37 Z
          M 45 45 L 45 60 L 49.5 60 L 49.5 45 Z
          M 57.75 49 L 57.75 60 L 62.25 60 L 62.25 49 Z
          M 70.5 45 L 70.5 60 L 75 60 L 75 45 Z
          M 82.5 37 L 82.5 60 L 87 60 L 87 37 Z
          M 94.5 37 L 94.5 60 L 99 60 L 99 37 Z
          M 105.5 43 L 105.5 60 L 109.5 60 L 109.5 43 Z
        "
      />
    </svg>
  );
}
