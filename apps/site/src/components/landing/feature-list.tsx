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
        "grid gap-x-16 border-b border-line lg:grid-cols-2 lg:px-8",
        className,
      )}
    >
      {features.map((feature, index) => (
        <li
          key={feature.key}
          data-item={feature.key}
          {...reveal(index % 2)}
          className="border-t border-line py-6"
        >
          <h3 className="text-[0.9375rem] leading-[1.6] font-medium text-tx">
            {feature.title}
          </h3>
          <p className="mt-1.5 max-w-[34rem] text-[0.9375rem] leading-[1.6] text-tx-2">
            {feature.text}
          </p>
        </li>
      ))}
    </ul>
  );
}
