import { Card, CardContent } from "@/renderer/components/ui/card";

export const WorkspacePage = () => {
  return (
    <Card className="h-full">
      <CardContent className="text-muted-foreground flex h-full items-center justify-center text-center text-xs">
        <p>Pick a thread or create a new one.</p>
      </CardContent>
    </Card>
  );
};
