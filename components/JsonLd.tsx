"use client";

import { useMemo } from "react";
import type { Thing, WithContext } from "schema-dts";

export type JsonLdData = WithContext<Thing> | WithContext<Thing>[];

interface JsonLdProps {
  data: JsonLdData;
}

/**
 * Serializa JSON-LD escapando caracteres que podrían cerrar la etiqueta <script>
 * o provocar XSS al usar dangerouslySetInnerHTML.
 */
function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

export default function JsonLd({ data }: JsonLdProps) {
  const json = useMemo(() => serializeJsonLd(data), [data]);

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: json }}
    />
  );
}
