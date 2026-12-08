import PageLoader from "@/app/components/ui/Loader";

// Home is the only screen that uses the dashboard placeholder.
export default function Loading() {
  return <PageLoader variant="dashboard" label="Loading" />;
}
