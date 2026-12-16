import { ComponentPropsWithoutRef, ComponentRef, forwardRef } from "react";
import { Button as ButtonPrimitive } from "@base-ui/react/button";
import type { VariantProps } from "class-variance-authority";

import { cn } from "../lib/utils";
import { buttonVariants } from "../lib/button-variants";
import { inferNativeButton } from "../lib/native-button";
import { Spinner } from "./spinner";

type ButtonVariantProps = VariantProps<typeof buttonVariants>;

type IconButtonSize = "icon" | "icon-xs" | "icon-sm" | "icon-lg" | "icon-xl";

type ButtonBaseProps = ComponentPropsWithoutRef<typeof ButtonPrimitive> &
  Omit<ButtonVariantProps, "size"> & {
    loading?: boolean;
  };

type TextButtonSize = Exclude<ButtonVariantProps["size"], IconButtonSize>;

type TextButtonProps = ButtonBaseProps & { size?: TextButtonSize };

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
    const nativeButton = inferNativeButton(props.render, props.nativeButton);

    return (
      <ButtonPrimitive
        ref={ref}
        data-slot="button"
        className={cn(buttonVariants({ variant, size, className }))}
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
