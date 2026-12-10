import { ComponentPropsWithoutRef, ComponentRef, forwardRef } from "react";
import { Button as ButtonPrimitive } from "@base-ui/react/button";
import type { VariantProps } from "class-variance-authority";

import { cn } from "../lib/utils";
import { buttonVariants } from "../lib/button-variants";
import { Spinner } from "./spinner";

type ButtonVariantProps = VariantProps<typeof buttonVariants>;

/** Sizes that render a square, label-less button. */
type IconButtonSize = "icon" | "icon-xs" | "icon-sm" | "icon-lg" | "icon-xl";

type ButtonBaseProps = ComponentPropsWithoutRef<typeof ButtonPrimitive> &
  Omit<ButtonVariantProps, "size"> & {
    /**
     * Shows a spinner over the (hidden) label and disables the button while an
     * action is in flight; the button keeps its width.
     */
    loading?: boolean;
  };

type TextButtonSize = Exclude<ButtonVariantProps["size"], IconButtonSize>;

type TextButtonProps = ButtonBaseProps & { size?: TextButtonSize };

/**
 * An icon-only button has no visible text, so a screen reader announces
 * nothing without an accessible name. The type makes the name mandatory
 * whenever one of the `icon*` sizes is chosen.
 */
type IconButtonProps = ButtonBaseProps & {
  size: IconButtonSize;
  "aria-label": string;
};

type ButtonProps = TextButtonProps | IconButtonProps;

const Button = forwardRef<ComponentRef<typeof ButtonPrimitive>, ButtonProps>(
  (
    {
      className,
      variant = "default",
      size = "default",
      loading = false,
      disabled,
      children,
      ...props
    },
    ref,
  ) => {
    const nativeButton =
      props.nativeButton ?? (props.render == null ? undefined : false);

    return (
      <ButtonPrimitive
        ref={ref}
        data-slot="button"
        className={cn(buttonVariants({ variant, size, className }))}
        // A loading button stays focusable (aria-disabled, not the native
        // attribute): a native `disabled` would drop keyboard focus to <body>
        // while the request runs. Only set while loading: an explicit
        // `undefined` would override the aria-disabled Base UI sets for
        // `disabled` + `focusableWhenDisabled`.
        {...(loading
          ? { "aria-disabled": true, focusableWhenDisabled: true }
          : {})}
        data-loading={loading ? "" : undefined}
        disabled={loading || disabled}
        {...props}
        nativeButton={nativeButton}
      >
        {children}
        {loading ? (
          <Spinner
            className="pointer-events-none absolute"
            data-slot="button-loading-indicator"
          />
        ) : null}
      </ButtonPrimitive>
    );
  },
);

Button.displayName = "Button";

export { Button };
export type { ButtonProps, TextButtonSize };
