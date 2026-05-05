import { useGetHistory } from "@workspace/api-client-react";
import { useState } from "react";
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
import { History, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 20;

export default function HistoryPage() {
  const [page, setPage] = useState(0);
  
  const { data: history, isLoading } = useGetHistory({
    limit: PAGE_SIZE,
    offset: page * PAGE_SIZE
  });

  const totalPnL = history?.reduce((acc, trade) => acc + trade.profit, 0) || 0;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-bold tracking-tight">Trade History</h2>
        <p className="text-muted-foreground">Review your past performance and closed trades.</p>
      </div>

      <Card className="bg-card/50 border-border backdrop-blur-sm">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-lg font-semibold flex items-center gap-2">
            <History className="w-5 h-5 text-primary" /> Closed Trades
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex justify-center py-8 text-muted-foreground">Loading history...</div>
          ) : !history || history.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
              <History className="w-12 h-12 mb-4 opacity-20" />
              <p>No trade history found.</p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-md border border-border overflow-hidden">
                <Table>
                  <TableHeader className="bg-muted/50">
                    <TableRow>
                      <TableHead className="font-bold">Ticket</TableHead>
                      <TableHead className="font-bold">Symbol</TableHead>
                      <TableHead className="font-bold">Type</TableHead>
                      <TableHead className="font-bold">Lots</TableHead>
                      <TableHead className="font-bold">Open Price</TableHead>
                      <TableHead className="font-bold">Close Price</TableHead>
                      <TableHead className="font-bold">Profit</TableHead>
                      <TableHead className="font-bold">Pips</TableHead>
                      <TableHead className="font-bold">Open Time</TableHead>
                      <TableHead className="font-bold">Close Time</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {history.map((trade) => (
                      <TableRow key={trade.ticket} className="hover:bg-muted/30">
                        <TableCell className="font-mono text-xs">#{trade.ticket}</TableCell>
                        <TableCell className="font-bold">{trade.symbol}</TableCell>
                        <TableCell>
                          <Badge className={trade.type === "BUY" ? "bg-accent hover:bg-accent/80" : "bg-destructive hover:bg-destructive/80"}>
                            {trade.type}
                          </Badge>
                        </TableCell>
                        <TableCell>{trade.lots.toFixed(2)}</TableCell>
                        <TableCell>{trade.openPrice.toFixed(5)}</TableCell>
                        <TableCell>{trade.closePrice.toFixed(5)}</TableCell>
                        <TableCell className={cn("font-bold", trade.profit >= 0 ? "text-accent" : "text-destructive")}>
                          {trade.profit >= 0 ? "+" : ""}{trade.profit.toFixed(2)}
                        </TableCell>
                        <TableCell>{trade.pips?.toFixed(1) || "0.0"}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {format(new Date(trade.openTime), 'MMM d, HH:mm')}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {format(new Date(trade.closeTime), 'MMM d, HH:mm')}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              
              <div className="flex items-center justify-between mt-4">
                <div className="text-sm font-medium">
                  Total PnL (this page): <span className={cn(totalPnL >= 0 ? "text-accent" : "text-destructive")}>
                    {totalPnL >= 0 ? "+" : ""}{totalPnL.toFixed(2)}
                  </span>
                </div>
                <div className="flex gap-2">
                  <Button 
                    variant="outline" 
                    size="sm" 
                    onClick={() => setPage(Math.max(0, page - 1))}
                    disabled={page === 0}
                    data-testid="button-prev-page"
                  >
                    <ChevronLeft className="w-4 h-4 mr-1" /> Previous
                  </Button>
                  <Button 
                    variant="outline" 
                    size="sm" 
                    onClick={() => setPage(page + 1)}
                    disabled={history.length < PAGE_SIZE}
                    data-testid="button-next-page"
                  >
                    Next <ChevronRight className="w-4 h-4 ml-1" />
                  </Button>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
