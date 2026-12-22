import { testCounts, testsInFile, testsInSuite } from "@/lib/test-counts";

export function TestCount({ file }: { file: string }) {
  return <>{testsInFile(testCounts(), file)}</>;
}

export function SuiteTestCount({
  suite,
  grouping = ",",
}: {
  suite: string;
  grouping?: string;
}) {
  return (
    <>
      {String(testsInSuite(testCounts(), suite)).replace(
        /\B(?=(\d{3})+(?!\d))/g,
        grouping,
      )}
    </>
  );
}
