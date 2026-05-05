import { 
  useListSignals, 
  useCreateSignal,
  getListSignalsQueryKey 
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { format } from "date-fns";
import { Radio, Send } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { 
  Form, 
  FormControl, 
  FormField, 
  FormItem, 
  FormLabel, 
  FormMessage 
} from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";

const signalSchema = z.object({
  type: z.enum(["BUY", "SELL"]),
  symbol: z.string().min(1, "Symbol is required"),
  lots: z.number().min(0.01, "Min 0.01 lots"),
  stopLoss: z.number().optional(),
  takeProfit: z.number().optional(),
  note: z.string().optional(),
});

type SignalFormValues = z.infer<typeof signalSchema>;

export default function SignalsPage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  const { data: signals, isLoading } = useListSignals(undefined, {
    query: { 
      refetchInterval: 3000,
      queryKey: getListSignalsQueryKey()
    }
  });

  const createSignal = useCreateSignal();

  const form = useForm<SignalFormValues>({
    resolver: zodResolver(signalSchema),
    defaultValues: {
      type: "BUY",
      symbol: "EURUSD",
      lots: 0.1,
      note: "Manual signal",
    }
  });

  useEffect(() => {
    const interval = setInterval(() => {
      queryClient.invalidateQueries({ queryKey: getListSignalsQueryKey() });
    }, 3000);
    return () => clearInterval(interval);
  }, [queryClient]);

  const onSubmit = (values: SignalFormValues) => {
    createSignal.mutate({
      data: {
        type: values.type,
        symbol: values.symbol,
        lots: values.lots,
        stopLoss: values.stopLoss,
        takeProfit: values.takeProfit,
        note: values.note
      }
    }, {
      onSuccess: () => {
        toast({
          title: "Signal Sent",
          description: `Successfully sent ${values.type} order for ${values.symbol}.`,
        });
        form.reset({
          ...values,
          note: "Manual signal"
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

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-bold tracking-tight">Signal Management</h2>
        <p className="text-muted-foreground">Send manual orders and monitor signal queue.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-1 bg-card/50 border-border backdrop-blur-sm h-fit">
          <CardHeader>
            <CardTitle className="text-lg font-semibold flex items-center gap-2">
              <Send className="w-5 h-5 text-primary" /> Manual Order
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <FormField
                  control={form.control}
                  name="type"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Order Type</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select type" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="BUY" className="text-accent">BUY</SelectItem>
                          <SelectItem value="SELL" className="text-destructive">SELL</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="symbol"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Symbol</FormLabel>
                      <FormControl>
                        <Input placeholder="EURUSD" {...field} data-testid="input-symbol" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="lots"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Lots</FormLabel>
                      <FormControl>
                        <Input 
                          type="number" 
                          step="0.01" 
                          placeholder="0.10" 
                          {...field} 
                          onChange={(e) => field.onChange(parseFloat(e.target.value))}
                          data-testid="input-lots"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="stopLoss"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Stop Loss</FormLabel>
                        <FormControl>
                          <Input 
                            type="number" 
                            step="0.00001" 
                            placeholder="Optional" 
                            {...field} 
                            onChange={(e) => field.onChange(e.target.value ? parseFloat(e.target.value) : undefined)}
                            data-testid="input-stop-loss"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="takeProfit"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Take Profit</FormLabel>
                        <FormControl>
                          <Input 
                            type="number" 
                            step="0.00001" 
                            placeholder="Optional" 
                            {...field} 
                            onChange={(e) => field.onChange(e.target.value ? parseFloat(e.target.value) : undefined)}
                            data-testid="input-take-profit"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                <FormField
                  control={form.control}
                  name="note"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Note</FormLabel>
                      <FormControl>
                        <Input placeholder="Internal note" {...field} data-testid="input-note" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <Button 
                  type="submit" 
                  className="w-full bg-primary hover:bg-primary/90" 
                  disabled={createSignal.isPending}
                  data-testid="button-send-signal"
                >
                  {createSignal.isPending ? "Sending..." : "Send Signal"}
                </Button>
              </form>
            </Form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2 bg-card/50 border-border backdrop-blur-sm">
          <CardHeader>
            <CardTitle className="text-lg font-semibold flex items-center gap-2">
              <Radio className="w-5 h-5 text-primary" /> Signal Queue
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="flex justify-center py-8 text-muted-foreground">Loading signals...</div>
            ) : !signals || signals.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                <Radio className="w-12 h-12 mb-4 opacity-20" />
                <p>No signals in queue.</p>
              </div>
            ) : (
              <div className="rounded-md border border-border overflow-hidden">
                <Table>
                  <TableHeader className="bg-muted/50">
                    <TableRow>
                      <TableHead className="font-bold">ID</TableHead>
                      <TableHead className="font-bold">Type</TableHead>
                      <TableHead className="font-bold">Symbol</TableHead>
                      <TableHead className="font-bold">Lots</TableHead>
                      <TableHead className="font-bold">Status</TableHead>
                      <TableHead className="font-bold">Created At</TableHead>
                      <TableHead className="font-bold">Note</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {signals.map((signal) => (
                      <TableRow key={signal.id} className="hover:bg-muted/30">
                        <TableCell className="font-mono text-xs">{signal.id.substring(0, 8)}</TableCell>
                        <TableCell className="font-bold">{signal.type}</TableCell>
                        <TableCell>{signal.symbol || "-"}</TableCell>
                        <TableCell>{signal.lots?.toFixed(2) || "-"}</TableCell>
                        <TableCell>
                          <Badge variant={
                            signal.status === "acknowledged" ? "default" : 
                            signal.status === "pending" ? "secondary" : "destructive"
                          } className={cn(
                            signal.status === "acknowledged" && "bg-accent hover:bg-accent/80",
                            signal.status === "pending" && "bg-yellow-500 hover:bg-yellow-600 text-black",
                          )}>
                            {signal.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {format(new Date(signal.createdAt), 'MMM d, HH:mm:ss')}
                        </TableCell>
                        <TableCell className="max-w-[150px] truncate text-xs text-muted-foreground">
                          {signal.note || "-"}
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
    </div>
  );
}
