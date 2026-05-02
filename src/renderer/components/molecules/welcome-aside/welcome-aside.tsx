import { CardContent } from "@/renderer/components/ui/card";
import { ScrollArea } from "@/renderer/components/ui/scroll-area";
import { Separator } from "@/renderer/components/ui/separator";

import { CliPathForm } from "./cli-path-form";
import { EnvVarsEditor } from "./env-vars-editor";
import { HealthCheckCard } from "./health-check-card";

export const WelcomeAside = () => {
  return (
    <ScrollArea className="h-full">
      <CardContent className="space-y-4">
        <HealthCheckCard />
        <Separator />
        <CliPathForm />
        <Separator />
        <EnvVarsEditor />
      </CardContent>
    </ScrollArea>
  );
};
