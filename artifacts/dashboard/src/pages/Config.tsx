import {
  useGetConfig,
  useUpdateConfig,
  useCreateSignal,
} from "@workspace/api-client-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Settings, Save, Send, Key, Copy, Check, ShieldCheck, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

const configSchema = z.object({
  magicNumber: z.number().int(),
  maFastPeriod: z.number().int().min(1).optional(),
  maSlowPeriod: z.number().int().min(1).optional(),
  rsiPeriod: z.number().int().min(1).optional(),
  rsiOversold: z.number().min(0).max(100).optional(),
  rsiOverbought: z.number().min(0).max(100).optional(),
  bbPeriod: z.number().int().min(1).optional(),
  bbDeviation: z.number().min(0.1).optional(),
  macdFast: z.number().int().min(1).optional(),
  macdSlow: z.number().int().min(1).optional(),
  macdSignal: z.number().int().min(1).optional(),
  riskPercent: z.number().min(0).max(100),
  maxDailyDrawdown: z.number().min(0).max(100),
  maxPositions: z.number().int().min(1).optional(),
  minScore: z.number().min(0).max(100),
  sessionStart: z.string().optional(),
  sessionEnd: z.string().optional(),
  breakevenPips: z.number().min(0).optional(),
  partialClosePips: z.number().min(0).optional(),
  trailingPips: z.number().min(0).optional(),
  trailingStep: z.number().min(0).optional(),
});

type ConfigFormValues = z.infer<typeof configSchema>;

function useApiKey() {
  return useQuery<{ apiKey: string; configured: boolean }>({
    queryKey: ["admin-api-key"],
    queryFn: async () => {
      const res = await fetch("/api/admin/api-key");
      if (!res.ok) throw new Error("Failed to fetch API key");
      return res.json() as Promise<{ apiKey: string; configured: boolean }>;
    },
  });
}

function ApiKeyCard() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data, isLoading } = useApiKey();
  const [copied, setCopied] = useState(false);
  const [show, setShow] = useState(false);

  const copy = async () => {
    if (!data?.apiKey) return;
    await navigator.clipboard.writeText(data.apiKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const regenerate = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/admin/api-key/regenerate", { method: "POST" });
      if (!res.ok) throw new Error("Failed to regenerate key");
      return res.json() as Promise<{ apiKey: string; warning?: string }>;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin-api-key"] });
      setShow(true);
      toast({
        title: "API Key Diperbarui",
        description:
          "Key baru aktif. Update InpApiKey di MT5 EA Anda, lalu update juga env var EA_API_KEY agar persisten setelah restart.",
      });
    },
    onError: () => {
      toast({ title: "Error", description: "Gagal regenerate API key.", variant: "destructive" });
    },
  });

  return (
    <Card className="border-primary/40 bg-primary/5 col-span-full">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-semibold uppercase tracking-widest text-primary flex items-center gap-2">
          <ShieldCheck className="w-4 h-4" /> EA API Key Authentication
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-xs text-muted-foreground">
          Copy key ini dan paste ke parameter{" "}
          <code className="text-primary bg-primary/10 px-1 rounded">InpApiKey</code> di MT5 EA Anda.
          Semua request push/ack dari EA harus menyertakan key ini.
        </p>
        {isLoading ? (
          <div className="h-9 bg-muted/40 animate-pulse rounded-md" />
        ) : (
          <div className="flex items-center gap-2">
            <div className="flex-1 flex items-center gap-2 bg-background border border-border rounded-md px-3 py-2 font-mono text-sm">
              <Key className="w-3.5 h-3.5 text-primary shrink-0" />
              <span className="flex-1 truncate select-all text-foreground/90">
                {show
                  ? (data?.apiKey ?? "—")
                  : data?.apiKey
                    ? "•".repeat(Math.min(data.apiKey.length, 32))
                    : "—"}
              </span>
              {data?.configured && (
                <Badge
                  variant="outline"
                  className="text-[10px] border-green-600/40 text-green-400 shrink-0"
                >
                  Active
                </Badge>
              )}
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setShow((v) => !v)}
              className="shrink-0 text-xs"
            >
              {show ? "Hide" : "Show"}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={copy}
              className="shrink-0 border-primary/40 text-primary hover:bg-primary/10"
              title="Copy key"
            >
              {copied ? <Check className="w-4 h-4 text-green-400" /> : <Copy className="w-4 h-4" />}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => regenerate.mutate()}
              disabled={regenerate.isPending}
              className="shrink-0 border-yellow-600/40 text-yellow-400 hover:bg-yellow-400/10"
              title="Generate key baru (key lama langsung tidak berlaku)"
            >
              <RefreshCw className={`w-4 h-4 ${regenerate.isPending ? "animate-spin" : ""}`} />
            </Button>
          </div>
        )}
        <div className="text-[11px] text-muted-foreground bg-muted/20 rounded-md px-3 py-2 border border-border/50 space-y-1">
          <p className="font-semibold text-foreground/70">Checklist Setup MT5:</p>
          <p>
            1. MT5 → Tools → Options → Expert Advisors → Allow WebRequest → tambah URL Replit Anda
          </p>
          <p>
            2. Set <code className="text-primary">InpServerURL</code> ke URL Replit di parameter EA
          </p>
          <p>
            3. Set <code className="text-primary">InpApiKey</code> ke key di atas
          </p>
          <p>
            4. Load <code className="text-primary">BestPerformanceEA_Bridge.mq5</code> ke chart mana
            saja
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

export default function ConfigPage() {
  const { toast } = useToast();
  const { data: config, isLoading } = useGetConfig();
  const updateConfig = useUpdateConfig();
  const createSignal = useCreateSignal();

  const form = useForm<ConfigFormValues>({
    resolver: zodResolver(configSchema),
    defaultValues: {
      magicNumber: 0,
      riskPercent: 1,
      maxDailyDrawdown: 5,
      minScore: 70,
    },
  });

  useEffect(() => {
    if (config) {
      form.reset({
        magicNumber: config.magicNumber,
        maFastPeriod: config.maFastPeriod,
        maSlowPeriod: config.maSlowPeriod,
        rsiPeriod: config.rsiPeriod,
        rsiOversold: config.rsiOversold,
        rsiOverbought: config.rsiOverbought,
        bbPeriod: config.bbPeriod,
        bbDeviation: config.bbDeviation,
        macdFast: config.macdFast,
        macdSlow: config.macdSlow,
        macdSignal: config.macdSignal,
        riskPercent: config.riskPercent,
        maxDailyDrawdown: config.maxDailyDrawdown,
        maxPositions: config.maxPositions,
        minScore: config.minScore,
        sessionStart: config.sessionStart || undefined,
        sessionEnd: config.sessionEnd || undefined,
        breakevenPips: config.breakevenPips,
        partialClosePips: config.partialClosePips,
        trailingPips: config.trailingPips,
        trailingStep: config.trailingStep,
      });
    }
  }, [config, form]);

  const onSave = (values: ConfigFormValues) => {
    updateConfig.mutate(
      { data: values },
      {
        onSuccess: () => {
          toast({
            title: "Config Saved",
            description: "EA configuration has been saved successfully.",
          });
        },
        onError: () => {
          toast({
            title: "Error",
            description: "Failed to save configuration.",
            variant: "destructive",
          });
        },
      },
    );
  };

  const onPushToEa = () => {
    createSignal.mutate(
      { data: { type: "UPDATE_CONFIG" } },
      {
        onSuccess: () => {
          toast({
            title: "Push Sent",
            description: "Update Config signal sent to EA.",
          });
        },
        onError: () => {
          toast({
            title: "Error",
            description: "Failed to push config to EA.",
            variant: "destructive",
          });
        },
      },
    );
  };

  if (isLoading) {
    return (
      <div className="flex justify-center py-8 text-muted-foreground">
        Loading configuration...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">EA Configuration</h2>
          <p className="text-muted-foreground">
            Adjust expert advisor parameters and strategy settings.
          </p>
        </div>
        <div className="flex gap-3">
          <Button
            variant="outline"
            onClick={onPushToEa}
            className="border-primary text-primary hover:bg-primary/10"
          >
            <Send className="w-4 h-4 mr-2" /> Send Config to EA
          </Button>
          <Button
            onClick={form.handleSubmit(onSave)}
            disabled={updateConfig.isPending}
          >
            <Save className="w-4 h-4 mr-2" /> Save Config
          </Button>
        </div>
      </div>

      <Form {...form}>
        <form className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {/* API Key card spans full width */}
          <ApiKeyCard />

          <Section title="Identity" icon={Settings}>
            <ConfigField
              control={form.control}
              name="magicNumber"
              label="Magic Number"
              type="number"
            />
          </Section>

          <Section title="Moving Average" icon={Settings}>
            <ConfigField
              control={form.control}
              name="maFastPeriod"
              label="MA Fast Period"
              type="number"
            />
            <ConfigField
              control={form.control}
              name="maSlowPeriod"
              label="MA Slow Period"
              type="number"
            />
          </Section>

          <Section title="RSI" icon={Settings}>
            <ConfigField
              control={form.control}
              name="rsiPeriod"
              label="RSI Period"
              type="number"
            />
            <ConfigField
              control={form.control}
              name="rsiOversold"
              label="RSI Oversold"
              type="number"
            />
            <ConfigField
              control={form.control}
              name="rsiOverbought"
              label="RSI Overbought"
              type="number"
            />
          </Section>

          <Section title="Bollinger Bands" icon={Settings}>
            <ConfigField
              control={form.control}
              name="bbPeriod"
              label="BB Period"
              type="number"
            />
            <ConfigField
              control={form.control}
              name="bbDeviation"
              label="BB Deviation"
              type="number"
              step="0.1"
            />
          </Section>

          <Section title="MACD" icon={Settings}>
            <ConfigField
              control={form.control}
              name="macdFast"
              label="MACD Fast"
              type="number"
            />
            <ConfigField
              control={form.control}
              name="macdSlow"
              label="MACD Slow"
              type="number"
            />
            <ConfigField
              control={form.control}
              name="macdSignal"
              label="MACD Signal"
              type="number"
            />
          </Section>

          <Section title="Risk" icon={Settings}>
            <ConfigField
              control={form.control}
              name="riskPercent"
              label="Risk %"
              type="number"
              step="0.1"
            />
            <ConfigField
              control={form.control}
              name="maxDailyDrawdown"
              label="Max Daily Drawdown %"
              type="number"
              step="0.1"
            />
            <ConfigField
              control={form.control}
              name="maxPositions"
              label="Max Positions"
              type="number"
            />
            <ConfigField
              control={form.control}
              name="minScore"
              label="Min Score (0-100)"
              type="number"
            />
          </Section>

          <Section title="Session" icon={Settings}>
            <ConfigField
              control={form.control}
              name="sessionStart"
              label="Session Start (HH:MM)"
              placeholder="00:00"
            />
            <ConfigField
              control={form.control}
              name="sessionEnd"
              label="Session End (HH:MM)"
              placeholder="23:59"
            />
          </Section>

          <Section title="Position Mgmt" icon={Settings}>
            <ConfigField
              control={form.control}
              name="breakevenPips"
              label="Breakeven Pips"
              type="number"
            />
            <ConfigField
              control={form.control}
              name="partialClosePips"
              label="Partial Close Pips"
              type="number"
            />
            <ConfigField
              control={form.control}
              name="trailingPips"
              label="Trailing Pips"
              type="number"
            />
            <ConfigField
              control={form.control}
              name="trailingStep"
              label="Trailing Step"
              type="number"
            />
          </Section>
        </form>
      </Form>
    </div>
  );
}

function Section({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: React.ElementType;
  children: React.ReactNode;
}) {
  return (
    <Card className="bg-card/50 border-border backdrop-blur-sm">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-semibold uppercase tracking-widest text-muted-foreground flex items-center gap-2">
          <Icon className="w-4 h-4" /> {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">{children}</CardContent>
    </Card>
  );
}

function ConfigField({
  control,
  name,
  label,
  type = "text",
  step,
  placeholder,
}: {
  control: Parameters<typeof FormField>[0]["control"];
  name: keyof ConfigFormValues;
  label: string;
  type?: string;
  step?: string;
  placeholder?: string;
}) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className="space-y-1">
          <FormLabel className="text-xs">{label}</FormLabel>
          <FormControl>
            <Input
              type={type}
              step={step}
              placeholder={placeholder}
              className="h-8 text-sm"
              {...field}
              value={field.value ?? ""}
              onChange={(e) => {
                const val =
                  type === "number"
                    ? e.target.value === ""
                      ? undefined
                      : parseFloat(e.target.value)
                    : e.target.value;
                field.onChange(val);
              }}
            />
          </FormControl>
          <FormMessage className="text-[10px]" />
        </FormItem>
      )}
    />
  );
}
