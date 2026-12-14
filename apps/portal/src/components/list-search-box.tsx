import { ListSearch } from "@calibra-facil/ui/list-frame";
import { useDebouncedSearch } from "@calibra-facil/ui/use-debounced-search";

export function ListSearchBox({
  committed,
  onCommit,
  placeholder,
  className,
}: {
  committed: string;
  onCommit: (value: string) => void;
  placeholder: string;
  className?: string;
}) {
  const box = useDebouncedSearch({ committed, onCommit });
  return (
    <ListSearch
      value={box.value}
      onValueChange={box.onChange}
      placeholder={placeholder}
      className={className}
    />
  );
}
