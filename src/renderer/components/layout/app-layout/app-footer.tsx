import { Button } from "@/renderer/components/ui/button";
import { Card, CardContent } from "@/renderer/components/ui/card";

export const AppFooter = () => {
  return (
    <Card className="text-muted-foreground bg-transparent py-1">
      <CardContent className="relative flex items-center">
        {/* Placeholder for displaying the current workspace cwd. */}
        <div>&nbsp;</div>

        {/* Placeholder for displaying the global Claude Code CLI status. */}
        <div className="absolute top-1/2 left-1/2 z-10 -translate-1/2">
          <p>Ready</p>
        </div>

        {/* Placeholder for displaying the version, changelog, and utilities toggle */}
        <div className="ml-auto flex gap-2">
          <Button size="sm" variant="ghost" asChild>
            <a
              href="https://github.com/irvingdinh/effie"
              target="_blank"
              rel="noreferrer"
            >
              v0.0.1
            </a>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};
