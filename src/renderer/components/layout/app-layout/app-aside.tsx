import { WelcomeAside } from "@/renderer/components/molecules/welcome-aside";
import { Card, CardContent } from "@/renderer/components/ui/card";
import { useAsideStore } from "@/renderer/stores/aside-store";

export const AppAside = () => {
  const activeTab = useAsideStore((s) => s.activeTab);

  return (
    <div className="flex-2/3">
      <Card className="h-full">
        <div className={activeTab === "welcome" ? "contents" : "hidden"}>
          <WelcomeAside />
        </div>
        <div className={activeTab === "files" ? "contents" : "hidden"}>
          <CardContent>
            <p className="text-muted-foreground text-xs">
              Files panel coming soon.
            </p>
          </CardContent>
        </div>
        <div className={activeTab === "git" ? "contents" : "hidden"}>
          <CardContent>
            <p className="text-muted-foreground text-xs">
              Git panel coming soon.
            </p>
          </CardContent>
        </div>
        <div className={activeTab === "terminal" ? "contents" : "hidden"}>
          <CardContent>
            <p className="text-muted-foreground text-xs">
              Terminal panel coming soon.
            </p>
          </CardContent>
        </div>
      </Card>
    </div>
  );
};
