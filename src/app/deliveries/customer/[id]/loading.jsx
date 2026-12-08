import PageLoader from "@/app/components/ui/Loader";

// Shown while this screen's code loads (shaped like the screen).
export default function Loading() {
  return <PageLoader variant="detail" label="Loading customer orders" />;
}
