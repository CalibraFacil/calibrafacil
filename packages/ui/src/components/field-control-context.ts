import { createContext, useContext } from "react";

export const FieldControlIdContext = createContext<string | undefined>(
  undefined,
);

export function useFieldControlId(): string | undefined {
  return useContext(FieldControlIdContext);
}
