import { 
  useGetConfig, 
  useUpdateConfig, 
  useCreateSignal 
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
  FormMessage 
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Settings, Save, Send } from "lucide-react";
import { useEffect } from "react";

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
    }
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
    updateConfig.mutate({
      data: values
    }, {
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
          variant: "destructive"
        });
      }
    });
  };

  const onPushToEa = () => {
    createSignal.mutate({
      data: { type: "UPDATE_CONFIG" }
    }, {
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
          variant: "destructive"
        });
      }
    });
  };

  if (isLoading) {
    return <div className="flex justify-center py-8 text-muted-foreground">Loading configuration...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">EA Configuration</h2>
          <p className="text-muted-foreground">Adjust expert advisor parameters and strategy settings.</p>
        </div>
        <div className="flex gap-3">
          <Button 
            variant="outline" 
            onClick={onPushToEa}
            className="border-primary text-primary hover:bg-primary/10"
            data-testid="button-push-config"
          >
            <Send className="w-4 h-4 mr-2" /> Send Config to EA
          </Button>
          <Button 
            onClick={form.handleSubmit(onSave)} 
            disabled={updateConfig.isPending}
            data-testid="button-save-config"
          >
            <Save className="w-4 h-4 mr-2" /> Save Config
          </Button>
        </div>
      </div>

      <Form {...form}>
        <form className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <Section title="Identity" icon={Settings}>
            <ConfigField control={form.control} name="magicNumber" label="Magic Number" type="number" />
          </Section>

          <Section title="Moving Average" icon={Settings}>
            <ConfigField control={form.control} name="maFastPeriod" label="MA Fast Period" type="number" />
            <ConfigField control={form.control} name="maSlowPeriod" label="MA Slow Period" type="number" />
          </Section>

          <Section title="RSI" icon={Settings}>
            <ConfigField control={form.control} name="rsiPeriod" label="RSI Period" type="number" />
            <ConfigField control={form.control} name="rsiOversold" label="RSI Oversold" type="number" />
            <ConfigField control={form.control} name="rsiOverbought" label="RSI Overbought" type="number" />
          </Section>

          <Section title="Bollinger Bands" icon={Settings}>
            <ConfigField control={form.control} name="bbPeriod" label="BB Period" type="number" />
            <ConfigField control={form.control} name="bbDeviation" label="BB Deviation" type="number" step="0.1" />
          </Section>

          <Section title="MACD" icon={Settings}>
            <ConfigField control={form.control} name="macdFast" label="MACD Fast" type="number" />
            <ConfigField control={form.control} name="macdSlow" label="MACD Slow" type="number" />
            <ConfigField control={form.control} name="macdSignal" label="MACD Signal" type="number" />
          </Section>

          <Section title="Risk" icon={Settings}>
            <ConfigField control={form.control} name="riskPercent" label="Risk %" type="number" step="0.1" />
            <ConfigField control={form.control} name="maxDailyDrawdown" label="Max Daily Drawdown %" type="number" step="0.1" />
            <ConfigField control={form.control} name="maxPositions" label="Max Positions" type="number" />
            <ConfigField control={form.control} name="minScore" label="Min Score (0-100)" type="number" />
          </Section>

          <Section title="Session" icon={Settings}>
            <ConfigField control={form.control} name="sessionStart" label="Session Start (HH:MM)" placeholder="00:00" />
            <ConfigField control={form.control} name="sessionEnd" label="Session End (HH:MM)" placeholder="23:59" />
          </Section>

          <Section title="Position Mgmt" icon={Settings}>
            <ConfigField control={form.control} name="breakevenPips" label="Breakeven Pips" type="number" />
            <ConfigField control={form.control} name="partialClosePips" label="Partial Close Pips" type="number" />
            <ConfigField control={form.control} name="trailingPips" label="Trailing Pips" type="number" />
            <ConfigField control={form.control} name="trailingStep" label="Trailing Step" type="number" />
          </Section>
        </form>
      </Form>
    </div>
  );
}

function Section({ title, icon: Icon, children }: { title: string, icon: any, children: React.ReactNode }) {
  return (
    <Card className="bg-card/50 border-border backdrop-blur-sm">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-semibold uppercase tracking-widest text-muted-foreground flex items-center gap-2">
          <Icon className="w-4 h-4" /> {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {children}
      </CardContent>
    </Card>
  );
}

function ConfigField({ control, name, label, type = "text", step, placeholder }: { 
  control: any,
  name: keyof ConfigFormValues, 
  label: string, 
  type?: string,
  step?: string,
  placeholder?: string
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
                const val = type === "number" ? (e.target.value === "" ? undefined : parseFloat(e.target.value)) : e.target.value;
                field.onChange(val);
              }}
              data-testid={`input-config-${name}`}
            />
          </FormControl>
          <FormMessage className="text-[10px]" />
        </FormItem>
      )}
    />
  );
}
