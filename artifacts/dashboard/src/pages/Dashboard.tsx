import { 
  useGetStatsSummary, 
  useGetEaStatus, 
  useGetEquityCurve, 
  useGetDailyPnl,
  useCreateSignal,
  getGetStatsSummaryQueryKey,
  getGetEaStatusQueryKey,
  getGetEquityCurveQueryKey,
  getGetDailyPnlQueryKey,
  getGetPositionsQueryKey
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { cn } from "@/lib/utils";
import { 
  Card, 
  CardContent, 
  CardHeader, 
  CardTitle 
} from "@/components/ui/card";
import { 
  TrendingUp, 
  TrendingDown, 
  Activity, 
  DollarSign, 
  Percent, 
  Briefcase,
  Play,
  Square,
  XCircle,
  Clock
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell
} from "recharts";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";

export default function DashboardPage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  const { data: stats } = useGetStatsSummary({
    query: { 
      refetchInterval: 5000,
      queryKey: getGetStatsSummaryQueryKey()
    }
  });
  
  const { data: eaStatus } = useGetEaStatus({
    query: { 
      refetchInterval: 5000,
      queryKey: getGetEaStatusQueryKey()
    }
  });
  
  const { data: equityCurve } = useGetEquityCurve(undefined, {
    query: { 
      refetchInterval: 5000,
      queryKey: getGetEquityCurveQueryKey()
    }
  });
  
  const { data: dailyPnl } = useGetDailyPnl({
    query: { 
      refetchInterval: 5000,
      queryKey: getGetDailyPnlQueryKey()
    }
  });

  const createSignal = useCreateSignal();

  useEffect(() => {
    const interval = setInterval(() => {
      queryClient.invalidateQueries({ queryKey: getGetStatsSummaryQueryKey() });
      queryClient.invalidateQueries({ queryKey: getGetEaStatusQueryKey() });
      queryClient.invalidateQueries({ queryKey: getGetEquityCurveQueryKey() });
      queryClient.invalidateQueries({ queryKey: getGetDailyPnlQueryKey() });
      queryClient.invalidateQueries({ queryKey: getGetPositionsQueryKey() });
    }, 5000);
    return () => clearInterval(interval);
  }, [queryClient]);

  const handleAction = (type: "START" | "STOP" | "CLOSE_ALL") => {
    createSignal.mutate({
      data: { type }
    }, {
      onSuccess: () => {
        toast({
          title: "Signal Sent",
          description: `Successfully sent ${type} signal to EA.`,
        });
      },
      onError: () => {
        toast({
          title: "Error",
          description: "Failed to send signal.",
          variant: "destructive"
        });
      }
    });
  };

  const formatCurrency = (val: number | undefined) => 
    new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(val ?? 0);

  const formatPercent = (val: number | undefined) => 
    `${(val ?? 0).toFixed(2)}%`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">Trading Dashboard</h2>
          <p className="text-muted-foreground">Monitor your MT5 account and EA status in real-time.</p>
        </div>
        <div className="flex items-center gap-3 bg-card border border-border p-4 rounded-xl shadow-lg">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-muted-foreground uppercase tracking-widest">EA Status</span>
              {eaStatus?.online ? (
                <Badge className={eaStatus.isRunning ? "bg-accent hover:bg-accent/80" : "bg-destructive hover:bg-destructive/80"}>
                  {eaStatus.isRunning ? "RUNNING" : "STOPPED"}
                </Badge>
              ) : (
                <Badge variant="outline" className="text-muted-foreground border-muted-foreground/30">OFFLINE</Badge>
              )}
            </div>
            {eaStatus?.lastHeartbeat && (
              <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                <Clock className="w-3 h-3" />
                <span>Last update: {format(new Date(eaStatus.lastHeartbeat), 'HH:mm:ss')}</span>
              </div>
            )}
          </div>
          <div className="h-10 w-px bg-border mx-2" />
          <div className="flex items-center gap-2">
            <Button 
              size="sm" 
              onClick={() => handleAction("START")} 
              disabled={!eaStatus?.online || eaStatus.isRunning}
              className="bg-accent hover:bg-accent/90 text-white"
              data-testid="button-start-ea"
            >
              <Play className="w-4 h-4 mr-1 fill-current" /> Start
            </Button>
            <Button 
              size="sm" 
              onClick={() => handleAction("STOP")} 
              disabled={!eaStatus?.online || !eaStatus.isRunning}
              variant="destructive"
              data-testid="button-stop-ea"
            >
              <Square className="w-4 h-4 mr-1 fill-current" /> Stop
            </Button>
            <Button 
              size="sm" 
              onClick={() => handleAction("CLOSE_ALL")} 
              disabled={!eaStatus?.online}
              variant="outline"
              className="border-destructive text-destructive hover:bg-destructive/10"
              data-testid="button-close-all"
            >
              <XCircle className="w-4 h-4 mr-1" /> Close All
            </Button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <StatCard title="Balance" value={formatCurrency(stats?.balance)} icon={DollarSign} />
        <StatCard title="Equity" value={formatCurrency(stats?.equity)} icon={Activity} />
        <StatCard 
          title="Daily PnL" 
          value={formatCurrency(stats?.dailyPnl)} 
          subValue={formatPercent(stats?.dailyPnlPct)}
          icon={stats?.dailyPnl && stats.dailyPnl >= 0 ? TrendingUp : TrendingDown}
          trend={stats?.dailyPnl && stats.dailyPnl >= 0 ? "up" : "down"}
        />
        <StatCard title="Win Rate" value={formatPercent(stats?.winRate)} icon={Percent} />
        <StatCard title="Drawdown" value={formatPercent(stats?.drawdownPct)} icon={TrendingDown} trend="down" />
        <StatCard title="Open Positions" value={stats?.openPositions?.toString() ?? "0"} icon={Briefcase} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="bg-card/50 border-border backdrop-blur-sm">
          <CardHeader>
            <CardTitle className="text-lg font-semibold flex items-center gap-2">
              <Activity className="w-5 h-5 text-primary" /> Equity Curve
            </CardTitle>
          </CardHeader>
          <CardContent className="h-[350px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={equityCurve || []}>
                <defs>
                  <linearGradient id="colorEquity" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis 
                  dataKey="timestamp" 
                  tickFormatter={(val) => format(new Date(val), 'HH:mm')}
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={12}
                />
                <YAxis 
                  stroke="hsl(var(--muted-foreground))" 
                  fontSize={12}
                  tickFormatter={(val) => `$${val}`}
                  domain={['auto', 'auto']}
                />
                <Tooltip 
                  contentStyle={{ backgroundColor: 'hsl(var(--card))', borderColor: 'hsl(var(--border))' }}
                  labelFormatter={(label) => format(new Date(label), 'MMM d, HH:mm')}
                />
                <Area 
                  type="monotone" 
                  dataKey="equity" 
                  stroke="hsl(var(--primary))" 
                  fillOpacity={1} 
                  fill="url(#colorEquity)" 
                  strokeWidth={2}
                />
                <Area 
                  type="monotone" 
                  dataKey="balance" 
                  stroke="hsl(var(--muted-foreground))" 
                  strokeDasharray="5 5"
                  fill="transparent"
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="bg-card/50 border-border backdrop-blur-sm">
          <CardHeader>
            <CardTitle className="text-lg font-semibold flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-accent" /> Daily PnL History
            </CardTitle>
          </CardHeader>
          <CardContent className="h-[350px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailyPnl || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis 
                  dataKey="date" 
                  tickFormatter={(val) => format(new Date(val), 'MM/dd')}
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={12}
                />
                <YAxis 
                  stroke="hsl(var(--muted-foreground))" 
                  fontSize={12}
                  tickFormatter={(val) => `$${val}`}
                />
                <Tooltip 
                  contentStyle={{ backgroundColor: 'hsl(var(--card))', borderColor: 'hsl(var(--border))' }}
                />
                <Bar dataKey="pnl">
                  {(dailyPnl || []).map((entry, index) => (
                    <Cell 
                      key={`cell-${index}`} 
                      fill={entry.pnl >= 0 ? "hsl(var(--accent))" : "hsl(var(--destructive))"} 
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function StatCard({ title, value, subValue, icon: Icon, trend }: { 
  title: string, 
  value?: string, 
  subValue?: string,
  icon: any, 
  trend?: "up" | "down" 
}) {
  return (
    <Card className="bg-card border-border overflow-hidden">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{title}</CardTitle>
        <Icon className={cn("h-4 w-4", trend === "up" ? "text-accent" : trend === "down" ? "text-destructive" : "text-muted-foreground")} />
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold">{value || "---"}</div>
        {subValue && (
          <p className={cn("text-xs mt-1", trend === "up" ? "text-accent" : "text-destructive")}>
            {trend === "up" ? "+" : ""}{subValue}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
