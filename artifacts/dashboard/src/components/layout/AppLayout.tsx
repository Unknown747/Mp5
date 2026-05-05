import { Link, useLocation } from "wouter";
import { 
  LayoutDashboard, 
  TableProperties, 
  History, 
  Radio, 
  Settings,
  Circle
} from "lucide-react";
import { 
  Sidebar, 
  SidebarContent, 
  SidebarHeader, 
  SidebarMenu, 
  SidebarMenuItem, 
  SidebarMenuButton,
  SidebarProvider
} from "@/components/ui/sidebar";
import { Badge } from "@/components/ui/badge";
import { 
  useGetEaStatus,
  getGetEaStatusQueryKey
} from "@workspace/api-client-react";
import { cn } from "@/lib/utils";

const navItems = [
  { icon: LayoutDashboard, label: "Dashboard", href: "/" },
  { icon: TableProperties, label: "Positions", href: "/positions" },
  { icon: History, label: "History", href: "/history" },
  { icon: Radio, label: "Signals", href: "/signals" },
  { icon: Settings, label: "Config", href: "/config" },
];

export function AppLayout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const { data: eaStatus } = useGetEaStatus({
    query: {
      refetchInterval: 5000,
      queryKey: getGetEaStatusQueryKey()
    }
  });

  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full bg-background text-foreground">
        <Sidebar className="border-r border-border bg-sidebar">
          <SidebarHeader className="p-4 border-b border-border">
            <div className="flex items-center justify-between mb-4">
              <h1 className="text-xl font-bold tracking-tight text-primary">MT5 Bridge</h1>
            </div>
            <div className="flex items-center gap-2 px-2 py-1 bg-muted/50 rounded-md">
              <Circle className={cn("w-2 h-2 fill-current", eaStatus?.online ? "text-accent" : "text-muted-foreground")} />
              <span className="text-xs font-medium uppercase tracking-wider">
                EA {eaStatus?.online ? "Online" : "Offline"}
              </span>
              {eaStatus?.online && (
                <Badge variant={eaStatus.isRunning ? "default" : "destructive"} className="ml-auto text-[10px] h-4 px-1">
                  {eaStatus.isRunning ? "RUNNING" : "STOPPED"}
                </Badge>
              )}
            </div>
          </SidebarHeader>
          <SidebarContent className="p-2">
            <SidebarMenu>
              {navItems.map((item) => {
                const isActive = location === item.href;
                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton asChild isActive={isActive} tooltip={item.label}>
                      <Link href={item.href} className="flex items-center gap-3 px-3 py-2 rounded-md transition-colors hover:bg-accent/10">
                        <item.icon className={cn("w-5 h-5", isActive ? "text-primary" : "text-muted-foreground")} />
                        <span className={cn("text-sm font-medium", isActive ? "text-foreground" : "text-muted-foreground")}>
                          {item.label}
                        </span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarContent>
        </Sidebar>
        <main className="flex-1 overflow-auto">
          <div className="container mx-auto p-6 max-w-7xl">
            {children}
          </div>
        </main>
      </div>
    </SidebarProvider>
  );
}
