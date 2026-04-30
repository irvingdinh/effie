import { Card, CardContent } from "@/renderer/components/ui/card";

export const AppAside = () => {
  return (
    <div className="flex-2/3">
      <Card className="h-full">
        <CardContent>
          <p>This is the Aside</p>
        </CardContent>
      </Card>
    </div>
  );
};
