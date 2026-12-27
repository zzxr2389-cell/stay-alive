import { createFileRoute } from "@tanstack/react-router";
import { StayAlive } from "@/components/StayAlive";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  return (
    <main className="h-full">
      <StayAlive />
    </main>
  );
}
