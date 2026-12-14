import { ConfigError } from "./define";

export function failFast<T>(
  start: () => T,
  exit: (code: number) => never = (code) => process.exit(code),
): T {
  try {
    return start();
  } catch (error) {
    if (error instanceof ConfigError) {
      console.error(error.message);
      return exit(1);
    }
    throw error;
  }
}

export async function failFastAsync<T>(
  start: () => Promise<T>,
  exit: (code: number) => never = (code) => process.exit(code),
): Promise<T> {
  try {
    return await start();
  } catch (error) {
    if (error instanceof ConfigError) {
      console.error(error.message);
      return exit(1);
    }
    throw error;
  }
}
