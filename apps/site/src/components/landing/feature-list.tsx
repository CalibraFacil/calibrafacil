import type { LucideIcon } from "lucide-react";

import { cn } from "@calibra-facil/ui/utils";

import { reveal } from "./section";

export type Feature = {
  key: string;
  icon: LucideIcon;
  title: string;
  text: string;
};

export function FeatureList({
  features,
  className,
}: {
  features: Feature[];
  className?: string;
}) {
  return (
    <ul
      className={cn(
        "grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3 lg:gap-x-12",
        className,
      )}
    >
      {features.map((feature, index) => (
        <li
          key={feature.key}
          data-item={feature.key}
          {...reveal(index % 3)}
          className="border-t border-line pt-5 pb-8 sm:pb-10"
        >
          <feature.icon aria-hidden className="size-5 text-tx-2" />
          <h3 className="mt-4 text-lg leading-[1.3] font-semibold tracking-[-0.014em] text-tx">
            {feature.title}
          </h3>
          <p className="mt-2 text-[0.9375rem] leading-[1.6] text-tx-2">
            {feature.text}
          </p>
        </li>
      ))}
    </ul>
  );
}
