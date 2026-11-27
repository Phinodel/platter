"use client";
import type { ComponentProps } from "react";

export function FilterForm(props: ComponentProps<"form">) {
  return (
    <form
      method="get"
      {...props}
      onChange={(e) => {
        if (!(e.target instanceof HTMLInputElement && e.target.name === "q")) e.currentTarget.requestSubmit();
      }}
    />
  );
}
