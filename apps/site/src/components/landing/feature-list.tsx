import { cn } from "@calibra-facil/ui/utils";

import { reveal } from "./section";

export type Feature = {
  key: string;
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
        "grid gap-x-8 gap-y-10 sm:grid-cols-2 sm:gap-y-12 lg:grid-cols-4 lg:gap-x-0",
        className,
      )}
    >
      {features.map((feature, index) => (
        <li
          key={feature.key}
          data-item={feature.key}
          {...reveal(index % 4)}
          className="border-l border-line pl-5 lg:px-8"
        >
          <h3 className="text-[0.9375rem] leading-[1.5] font-medium text-tx">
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
