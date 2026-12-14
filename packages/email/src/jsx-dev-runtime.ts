import { Fragment, jsx, jsxs } from "react/jsx-runtime";

type JsxArgs = Parameters<typeof jsx>;

export { Fragment };

export function jsxDEV(
  type: JsxArgs[0],
  props: JsxArgs[1],
  key: JsxArgs[2],
  isStaticChildren: boolean,
): ReturnType<typeof jsx> {
  return isStaticChildren ? jsxs(type, props, key) : jsx(type, props, key);
}

export default { Fragment, jsxDEV };
