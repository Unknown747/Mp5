import { 
  useGetPositions, 
  useCreateSignal,
  getGetPositionsQueryKey 
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { cn } from "@/lib/utils";
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { format } from "date-fns";
import { X, Briefcase } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export default function PositionsPage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { data: positions, isLoading } = useGetPositions({
    query: { 
      refetchInterval: 5000,
      queryKey: getGetPositionsQueryKey()
    }
  });

  const createSignal = useCreateSignal();

  useEffect(() => {
    const interval = setInterval(() => {
      queryClient.invalidateQueries({ queryKey: getGetPositionsQueryKey() });
    }, 5000);
    return () => clearInterval(interval);
  }, [queryClient]);

  const handleClose = (ticket: number) => {
    createSignal.mutate({
      data: { 
        type: "CLOSE_TICKET",
        ticket: ticket
      }
    }, {
      onSuccess: () => {
        toast({
          title: "Signal Sent",
          description: `Successfully sent close request for ticket #${ticket}.`,
        });
      },
      onError: () => {
        toast({
          title: "Error",
          description: "Failed to send close request.",
          variant: "destructive"
        });
      }
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-bold tracking-tight">Open Positions</h2>
        <p className="text-muted-foreground">Monitor and manage your active trades.</p>
      </div>

      <Card className="bg-card/50 border-border backdrop-blur-sm">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-lg font-semibold flex items-center gap-2">
            <Briefcase className="w-5 h-5 text-primary" /> Active Trades ({positions?.length ?? 0})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex justify-center py-8 text-muted-foreground">Loading positions...</div>
          ) : !positions || positions.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
              <Briefcase className="w-12 h-12 mb-4 opacity-20" />
              <p>No open positions found.</p>
            </div>
          ) : (
            <div className="rounded-md border border-border overflow-hidden">
              <Table>
                <TableHeader className="bg-muted/50">
                  <TableRow>
                    <TableHead className="font-bold">Ticket</TableHead>
                    <TableHead className="font-bold">Symbol</TableHead>
                    <TableHead className="font-bold">Type</TableHead>
                    <TableHead className="font-bold">Lots</TableHead>
                    <TableHead className="font-bold">Open Price</TableHead>
                    <TableHead className="font-bold">Current</TableHead>
                    <TableHead className="font-bold">Profit</TableHead>
                    <TableHead className="font-bold">Pips</TableHead>
                    <TableHead className="font-bold">SL / TP</TableHead>
                    <TableHead className="font-bold">Open Time</TableHead>
                    <TableHead className="text-right font-bold">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {positions.map((pos) => (
                    <TableRow key={pos.ticket} className="hover:bg-muted/30">
                      <TableCell className="font-mono text-xs">#{pos.ticket}</TableCell>
                      <TableCell className="font-bold">{pos.symbol}</TableCell>
                      <TableCell>
                        <Badge className={pos.type === "BUY" ? "bg-accent hover:bg-accent/80" : "bg-destructive hover:bg-destructive/80"}>
                          {pos.type}
                        </Badge>
                      </TableCell>
                      <TableCell>{pos.lots.toFixed(2)}</TableCell>
                      <TableCell>{pos.openPrice.toFixed(5)}</TableCell>
                      <TableCell>{pos.currentPrice.toFixed(5)}</TableCell>
                      <TableCell className={cn("font-bold", pos.profit >= 0 ? "text-accent" : "text-destructive")}>
                        {pos.profit >= 0 ? "+" : ""}{pos.profit.toFixed(2)}
                      </TableCell>
                      <TableCell>{pos.profitPips?.toFixed(1) || "0.0"}</TableCell>
                      <TableCell className="text-xs text-muted-foreground font-mono">
                        {pos.stopLoss?.toFixed(5) || "-"} / {pos.takeProfit?.toFixed(5) || "-"}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {format(new Date(pos.openTime), 'MMM d, HH:mm:ss')}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className="h-8 w-8 p-0 text-destructive hover:bg-destructive/10 hover:text-destructive"
                          onClick={() => handleClose(pos.ticket)}
                          data-testid={`button-close-pos-${pos.ticket}`}
                        >
                          <X className="h-4 w-4" />
                          <span className="sr-only">Close</span>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
